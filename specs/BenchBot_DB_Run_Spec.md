You got it — here’s a concrete, copy-pasteable “next steps” implementation to:

1. call `merge_upload()` after staging,  
2. trigger forecast runs for the affected window,  
3. compute accuracy later, and  
4. persist an immutable report snapshot (PDF/XLSX \+ DTO).

I’ve written this to work with your Clerk auth, Node runtime APIs, Postgres, and your existing `generate-pdf-report.ts` \+ Excel builder.

---

# **1\) API: commit an upload → merge → forecast → report**

**File (Pages Router):** `pages/api/ingest/commit.ts`

import type { NextApiRequest, NextApiResponse } from 'next';  
import { requireRole } from '@/lib/auth';  
import { ingestForecastReport } from '@/src/server/ingest-orchestrator';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {  
  if (req.method \!== 'POST') return res.status(405).end();  
  const { orgId, userId } \= await requireRole(\['ANALYST','ADMIN','OWNER'\]);  
  const { uploadId } \= req.body || {};  
  if (\!uploadId) return res.status(400).json({ error: 'Missing uploadId' });

  try {  
    const result \= await ingestForecastReport({ orgId, uploadId, userId });  
    return res.status(200).json(result);  
  } catch (e: any) {  
    console.error('\[ingest/commit\]', e);  
    return res.status(500).json({ error: e?.message || 'Ingestion error' });  
  }  
}

---

# **2\) Orchestrator: merge → forecast runs → report snapshot**

**File:** `src/server/ingest-orchestrator.ts`

import { PrismaClient } from '@prisma/client';  
import { buildForecastRunsForWindow } from '@/src/server/forecast/build-runs';  
import { buildReportDTO } from '@/src/server/report/build-report-dto';  
import { generatePdfAndUpload } from '@/src/server/report/generate-pdf';  
import { generateXlsxAndUpload } from '@/src/server/report/generate-xlsx';

const prisma \= new PrismaClient();

export async function ingestForecastReport({  
  orgId, uploadId, userId,  
}: { orgId: string; uploadId: string; userId: string }) {  
  // 1\) merge  
  const \[merge\] \= await prisma.$queryRawUnsafe\<  
    { inserted\_count: number; updated\_count: number; period\_start: Date|null; period\_end: Date|null }\[\]  
  \>(\`SELECT \* FROM merge\_upload($1::text, $2::uuid)\`, orgId, uploadId);

  const inserted \= merge?.inserted\_count ?? 0;  
  const updated  \= merge?.updated\_count ?? 0;  
  const periodStart \= merge?.period\_start ? new Date(merge.period\_start) : null;  
  const periodEnd   \= merge?.period\_end ? new Date(merge.period\_end) : null;

  if (\!periodStart || \!periodEnd) {  
    return { status: 'no\_changes', inserted, updated };  
  }

  // 2\) forecast runs for affected window (example: 7-day horizon; adjust as needed)  
  const runIds \= await buildForecastRunsForWindow({  
    orgId,  
    userId,  
    // look back \~180 days ending at periodEnd  
    lookbackStart: addDays(periodStart, \-180),  
    lookbackEnd: periodEnd,  
    // forecast next 7 days  
    targetStart: addDays(periodEnd, 1),  
    targetEnd:   addDays(periodEnd, 7),  
    metrics: \['leads','conversions','spend','cvr','cpl'\],  
    horizons: \[7\],  
    modelVersion: 'v1.3',  
  });

  // 3\) build DTO (includes reliability, external signals, confidence)  
  const dto \= await buildReportDTO({  
    orgId,  
    periodStart,  
    periodEnd,  
    forecastRunIds: runIds,  
  });

  // 4\) generate files & persist snapshot  
  const \[pdf\_path, xlsx\_path\] \= await Promise.all(\[  
    generatePdfAndUpload({ orgId, dto }),  
    generateXlsxAndUpload({ orgId, dto }),  
  \]);

  const report \= await prisma.report.create({  
    data: {  
      org\_id: orgId,  
      created\_by: userId,  
      period\_start: periodStart,  
      period\_end: periodEnd,  
      dto,  
      pdf\_path,  
      xlsx\_path,  
      base\_confidence: dto?.meta?.baseConfidence ?? null,  
      adjusted\_confidence: dto?.meta?.adjustedConfidence ?? null,  
      client\_slug: dto?.client?.slug ?? null,  
    },  
    select: { id: true, created\_at: true },  
  });

  return {  
    status: 'ok',  
    inserted, updated,  
    periodStart, periodEnd,  
    forecastRunIds: runIds,  
    reportId: report.id,  
    createdAt: report.created\_at,  
  };  
}

function addDays(d: Date, n: number) {  
  const x \= new Date(d); x.setUTCDate(x.getUTCDate() \+ n); return x;  
}

---

# **3\) Forecast: build runs and points from your facts**

This uses your daily facts to create **forecast\_runs** and **forecast\_series\_points**. It calls a pluggable forecaster (use your existing `forecasting.ts` or the model you prefer) that returns P10/P50/P90 by day.

**File:** `src/server/forecast/build-runs.ts`

import { PrismaClient } from '@prisma/client';  
import { computeForecast } from '@/src/server/forecast/forecaster'; // you wire this  
import { sumFactsByDay } from '@/src/server/forecast/facts-query';

const prisma \= new PrismaClient();

export async function buildForecastRunsForWindow(args: {  
  orgId: string;  
  userId: string;  
  lookbackStart: Date;  
  lookbackEnd: Date;  
  targetStart: Date;  
  targetEnd: Date;  
  metrics: Array\<'leads'|'conversions'|'spend'|'cvr'|'cpl'\>;  
  horizons: number\[\]; // e.g., \[7\]  
  modelVersion: string;  
}) {  
  const runIds: string\[\] \= \[\];

  for (const metric of args.metrics) {  
    // 1\) pull lookback series  
    const hist \= await sumFactsByDay({ orgId: args.orgId, metric, start: args.lookbackStart, end: args.lookbackEnd });

    // 2\) compute forecast (returns map day-\> {p10,p50,p90})  
    const fc \= await computeForecast({  
      series: hist,          // \[{day: 'YYYY-MM-DD', value: number}\]  
      targetStart: args.targetStart,  
      targetEnd: args.targetEnd,  
      metric,  
    });

    // 3\) create run  
    const run \= await prisma.forecastRun.create({  
      data: {  
        org\_id: args.orgId,  
        metric,  
        horizon\_days: Math.ceil((+args.targetEnd \- \+args.targetStart) / 86400000\) \+ 1,  
        issued\_at: new Date(),  
        target\_start: args.targetStart,  
        target\_end: args.targetEnd,  
        lookback\_start: args.lookbackStart,  
        lookback\_end: args.lookbackEnd,  
        model\_version: args.modelVersion,  
        params: { method: fc.method, params: fc.params || {} },  
        created\_by: args.userId,  
      },  
      select: { id: true },  
    });

    runIds.push(run.id);

    // 4\) insert points  
    const rows \= Object.entries(fc.points).map((\[isoDay, q\]) \=\> ({  
      run\_id: run.id,  
      day: new Date(isoDay),  
      p10: q.p10, p50: q.p50, p90: q.p90,  
    }));  
    if (rows.length) {  
      // bulk via raw insert for speed  
      const valuesSql \= rows  
        .map((\_, i) \=\> \`($1, $${i\*4+2}, $${i\*4+3}, $${i\*4+4}, $${i\*4+5})\`).join(',');  
      const params: any\[\] \= \[run.id\];  
      rows.forEach(r \=\> { params.push(r.day, r.p10, r.p50, r.p90); });  
      await prisma.$executeRawUnsafe(  
        \`INSERT INTO forecast\_series\_points (run\_id, day, p10, p50, p90) VALUES ${valuesSql}  
         ON CONFLICT (run\_id, day) DO UPDATE SET p10=EXCLUDED.p10, p50=EXCLUDED.p50, p90=EXCLUDED.p90\`,  
        ...params  
      );  
    }  
  }

  return runIds;  
}

**Facts query helper:** sums per day for a metric (derives CVR/CPL safely).

**File:** `src/server/forecast/facts-query.ts`

import { PrismaClient } from '@prisma/client';  
const prisma \= new PrismaClient();

export async function sumFactsByDay({  
  orgId, metric, start, end,  
}: { orgId: string; metric: 'leads'|'conversions'|'spend'|'cvr'|'cpl'; start: Date; end: Date }) {  
  // query aggregated daily facts  
  const rows \= await prisma.$queryRawUnsafe\<{ day: string; spend: number; leads: number; conversions: number }\[\]\>(  
    \`  
    SELECT  
      day::date AS day,  
      SUM(spend)::float8 AS spend,  
      SUM(leads)::float8 AS leads,  
      SUM(conversions)::float8 AS conversions  
    FROM facts\_daily  
    WHERE org\_id \= $1  
      AND day BETWEEN $2::date AND $3::date  
    GROUP BY day  
    ORDER BY day ASC  
    \`,  
    orgId, start, end  
  );

  // derive the requested metric  
  return rows.map(r \=\> {  
    let value \= 0;  
    if (metric \=== 'leads') value \= r.leads ?? 0;  
    else if (metric \=== 'conversions') value \= r.conversions ?? 0;  
    else if (metric \=== 'spend') value \= r.spend ?? 0;  
    else if (metric \=== 'cvr') value \= (r.conversions ?? 0\) \> 0 && (r.leads ?? 0\) \>= 5  
      ? (r.conversions || 0\) / Math.max(1, (r.leads || 0))  
      : 0;  
    else if (metric \=== 'cpl') value \= (r.leads ?? 0\) \> 0 ? (r.spend || 0\) / Math.max(1, (r.leads || 0)) : 0;  
    return { day: r.day, value };  
  });  
}

**Forecaster adapter (plug your model here):**  
 Uses your `forecasting.ts` logic or a simple ETS/exponential smoothing placeholder.

**File:** `src/server/forecast/forecaster.ts`

type SeriesPoint \= { day: string; value: number };  
type ForecastOut \= {  
  method: string;  
  params?: Record\<string, unknown\>;  
  points: Record\<string, { p10: number; p50: number; p90: number }\>;  
};

export async function computeForecast(args: {  
  series: SeriesPoint\[\];  
  targetStart: Date;  
  targetEnd: Date;  
  metric: string;  
}): Promise\<ForecastOut\> {  
  // TODO: replace with your existing forecasting.ts (Prophet/ETS/etc.)  
  // Simple placeholder: carry last value \+/− bands.  
  const last \= args.series.length ? args.series\[args.series.length \- 1\].value : 0;  
  const days \= Math.ceil((+args.targetEnd \- \+args.targetStart) / 86400000\) \+ 1;  
  const points: ForecastOut\['points'\] \= {};  
  for (let i \= 0; i \< days; i++) {  
    const d \= new Date(args.targetStart);  
    d.setUTCDate(d.getUTCDate() \+ i);  
    const iso \= d.toISOString().slice(0, 10);  
    const mid \= last;  
    points\[iso\] \= { p10: Math.max(0, mid \* 0.8), p50: mid, p90: mid \* 1.2 };  
  }  
  return { method: 'last\_value\_bands', points };  
}

---

# **4\) Accuracy cron: compute error once actuals exist**

**File (App Router API):** `app/api/cron/forecast-accuracy/route.ts`

import { NextResponse } from 'next/server';  
import { PrismaClient } from '@prisma/client';

export const runtime \= 'nodejs';  
export const dynamic \= 'force-dynamic';

const prisma \= new PrismaClient();

export async function POST() {  
  // Find runs whose target window is entirely in the past and not scored yet  
  const runs \= await prisma.$queryRawUnsafe\<{ id: string; org\_id: string; metric: string; target\_start: Date; target\_end: Date }\[\]\>(  
    \`  
    SELECT fr.id, fr.org\_id, fr.metric, fr.target\_start, fr.target\_end  
    FROM forecast\_runs fr  
    LEFT JOIN forecast\_accuracy\_samples fa ON fa.run\_id \= fr.id  
    WHERE fa.run\_id IS NULL  
      AND fr.target\_end \< (CURRENT\_DATE \- INTERVAL '1 day')  
    LIMIT 50  
    \`  
  );

  const results \= \[\];  
  for (const r of runs) {  
    // join actuals  
    const actuals \= await prisma.$queryRawUnsafe\<{ day: string; actual: number }\[\]\>(  
      \`  
      SELECT day::date AS day, SUM(CASE  
        WHEN $3 \= 'leads' THEN leads  
        WHEN $3 \= 'conversions' THEN conversions  
        WHEN $3 \= 'spend' THEN spend  
        ELSE 0  
      END)::float8 AS actual  
      FROM facts\_daily  
      WHERE org\_id \= $1 AND day BETWEEN $2::date AND $4::date  
      GROUP BY day  
      ORDER BY day  
      \`,  
      r.org\_id, r.target\_start, r.metric, r.target\_end  
    );

    const points \= await prisma.$queryRawUnsafe\<{ day: string; p10: number|null; p50: number|null; p90: number|null }\[\]\>(  
      \`SELECT day::date AS day, p10::float8, p50::float8, p90::float8  
       FROM forecast\_series\_points WHERE run\_id \= $1 ORDER BY day\`, r.id  
    );

    // compute simple sMAPE & coverage  
    let smapeSum \= 0, n \= 0, covered \= 0;  
    for (const p of points) {  
      const a \= actuals.find(x \=\> x.day \=== p.day)?.actual ?? null;  
      const f \= p.p50 ?? null;  
      if (a \== null || f \== null) continue;  
      const denom \= Math.max(1e-6, (Math.abs(a) \+ Math.abs(f)) / 2);  
      smapeSum \+= Math.abs(a \- f) / denom;  
      n \+= 1;  
      if (p.p10 \!= null && p.p90 \!= null && a \>= p.p10 && a \<= p.p90) covered \+= 1;  
    }  
    const smape \= n ? smapeSum / n : null;  
    const coverage \= n ? covered / n : null;

    const fa \= await prisma.forecastAccuracy.create({  
      data: {  
        org\_id: r.org\_id,  
        run\_id: r.id,  
        metric: r.metric,  
        horizon\_days: Math.ceil((+r.target\_end \- \+r.target\_start) / 86400000\) \+ 1,  
        issued\_at: new Date(), // or copy from run  
        target\_start: r.target\_start,  
        target\_end: r.target\_end,  
        status: 'complete',  
        smape: smape as any,  
        interval\_coverage: coverage as any,  
        actual\_days: n,  
        computed\_at: new Date(),  
      },  
      select: { id: true },  
    });

    results.push({ runId: r.id, accuracyId: fa.id, smape, coverage });  
  }

  return NextResponse.json({ scored: results.length, results });  
}

Hook this to a **Vercel cron** (daily). It updates `forecast_accuracy_samples`, which your confidence adjuster (Spec \#2) consumes.

---

# **5\) Report DTO \+ file generation hooks**

**DTO builder** (pulls facts, merges external signals, applies readiness/reliability/confidence — you already have most pieces; here’s a minimal shell):

**File:** `src/server/report/build-report-dto.ts`

import { PrismaClient } from '@prisma/client';  
import { buildExternalContextPack } from '@/external/buildContextPack'; // from Spec \#6  
import { computeConfidence } from '@/src/server/report/confidence';   // your Spec \#2 impl

const prisma \= new PrismaClient();

export async function buildReportDTO({  
  orgId, periodStart, periodEnd, forecastRunIds,  
}: { orgId: string; periodStart: Date; periodEnd: Date; forecastRunIds: string\[\] }) {  
  // Aggregate period metrics (simple example)  
  const \[kpis\] \= await prisma.$queryRawUnsafe\<any\[\]\>(  
    \`  
    SELECT  
      SUM(spend)::float8 AS spend,  
      SUM(impressions)::float8 AS impressions,  
      SUM(clicks)::float8 AS clicks,  
      SUM(leads)::float8 AS leads,  
      SUM(conversions)::float8 AS conversions  
    FROM facts\_daily  
    WHERE org\_id \= $1 AND day BETWEEN $2::date AND $3::date  
    \`,  
    orgId, periodStart, periodEnd  
  );

  // Pull forecasts (p50 sums for the next period if you want to render schedule)  
  const points \= forecastRunIds.length  
    ? await prisma.$queryRawUnsafe\<any\[\]\>(  
        \`SELECT fr.metric, fsp.day::date as day, fsp.p10::float8, fsp.p50::float8, fsp.p90::float8  
         FROM forecast\_series\_points fsp  
         JOIN forecast\_runs fr ON fr.id \= fsp.run\_id  
         WHERE fr.id \= ANY($1::uuid\[\])  
         ORDER BY fr.metric, fsp.day\`,  
        forecastRunIds  
      )  
    : \[\];

  // External signals (optional)  
  const external \= await buildExternalContextPack({  
    weekEnd: periodEnd.toISOString().slice(0,10),  
    geo: 'US',  
    brandTerms: \[\],       // fill from client profile if you have it  
    categoryTerms: \[\],    // fill from client profile if you have it  
    category: 'unspecified',  
  });

  // Confidence (Spec \#2)  
  const { base, adjusted, reasons } \= await computeConfidence({  
    kpis, external, accuracy: null /\* lookup recent accuracy here if needed \*/,  
  });

  return {  
    meta: {  
      periodStart: periodStart.toISOString().slice(0,10),  
      periodEnd: periodEnd.toISOString().slice(0,10),  
      baseConfidence: base,  
      adjustedConfidence: adjusted,  
      reasons,  
    },  
    kpis,  
    forecasts: points,     // or bucket into sections  
    external,  
    client: { slug: null, name: null }, // fill from org settings  
  };  
}

**PDF/XLSX generation wrappers** (call your existing generators and upload to storage; example with Vercel Blob):

**File:** `src/server/report/generate-pdf.ts`

import { put } from '@vercel/blob';  
import { generatePdfReport } from '@/server/generate-pdf-report'; // your server function

export async function generatePdfAndUpload({ orgId, dto }: { orgId: string; dto: any }) {  
  const buffer \= await generatePdfReport(dto);  
  const filename \= \`${orgId}/reports/${dto.meta.periodEnd}\_report.pdf\`;  
  const blob \= await put(filename, new Blob(\[buffer\], { type: 'application/pdf' }), { access: 'private' });  
  return blob.url; // store this in reports.pdf\_path  
}

**File:** `src/server/report/generate-xlsx.ts`

import { put } from '@vercel/blob';  
import { buildWorkbookBuffer } from '@/server/excel/builder'; // your XLSX builder (multi-tab)

export async function generateXlsxAndUpload({ orgId, dto }: { orgId: string; dto: any }) {  
  const buffer \= await buildWorkbookBuffer(dto);  
  const filename \= \`${orgId}/reports/${dto.meta.periodEnd}\_report.xlsx\`;  
  const blob \= await put(filename, new Blob(\[buffer\], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), { access: 'private' });  
  return blob.url; // store in reports.xlsx\_path  
}

---

## **What to verify**

* Call `POST /api/ingest/commit` with `{ uploadId }` after staging → response includes `{ reportId }`.  
* New row in `reports` contains `dto`, `pdf_path`, `xlsx_path`.  
* Visiting your existing “Download PDF/XLSX” uses `reports.pdf_path`/`xlsx_path`.  
* Cron endpoint `/api/cron/forecast-accuracy` scores completed runs (wire to Vercel cron).

If you want me to tailor any of these to your exact repo structure (e.g., App Router only, or different folder paths), paste your current tree and I’ll align the imports and filenames.

