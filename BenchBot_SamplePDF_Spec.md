# **Sample Report Parity Spec — Mock Data & PDF Clone**

**Owner:** Tyler Sparks  
 **Date:** 2025-10-11  
 **Status:** Draft for Codex Implementation  
 **Goal:** Provide a "sample report" (both **web preview** and **downloadable PDF**) that looks **identical** to a real client report, but is fully populated with **deterministic mock data**. Useful for demos, QA, screenshots, and offline testing.

---

## **1\) Requirements Summary**

* **Visual parity:** The Sample Report must look **exactly** like the production PDF report (same typography, colors, sections, tables, charts, and pagination rules).  
* **Deterministic fixtures:** A fixed seed produces the same data (values, charts, dates) on every run.  
* **No PII / synthetic data:** All content is generated or hard-coded; no real uploads.  
* **Same code paths:** Use the **shared DTO v2** (and the same layout engine) that powers the real report.  
* **One-click generation:** Provide an API route to fetch JSON, PDF, and Excel from the same mock input.

---

## **2\) Artifacts to Ship**

1. **API route:** `/api/sample-report` → returns `ClientReportV2` JSON (mock).  
2. **API route:** `/api/sample-report.pdf` → returns PDF using the production PDF builder.  
3. **API route:** `/api/sample-report.xlsx` → returns Excel using the production XLSX builder.  
4. **Mock module:** `@/mocks/sampleReport.ts` with seeded data builders.  
5. **Storybook story (optional):** `Report.stories.tsx` that renders the web report with mock DTO.

---

## **3\) Data Model & DTO (Single Source of Truth)**

Use the same **ClientReportV2** used by live reports (see PDF/Web parity spec). The Sample Report populates **all** fields that real reports can include:

* **Meta:** client name/slug, report\_id, dates, timezone, period label.  
* **KPIs:** Spend, Impressions, Clicks, Leads, Conversions, CTR, CVR, CPC, CPL, CPM with current/previous and deltas \+ trend.  
* **Insights & Warnings:** key insights, data quality warnings, anomaly notes.  
* **Recommendations with Confidence:** title, actions, success metric, confidence score/level, factors, evidence.  
* **Forecasts:** dates × p10/p50/p90, backtest metrics, change-points, anomalies; split into blocks for PDF.  
* **Methodology notes** and **Confidence summary** per metric.

**Constraint:** The PDF and Web must render from **exactly** the same DTO payload (no branching logic inside renderers for sample vs real).

---

## **4\) Mock Data Generation (Deterministic)**

### **4.1 Seeding**

* Use a fixed numeric seed (`1337`) with a lightweight PRNG (e.g., mulberry32) to produce repeatable values.  
* All random draws must go through `rng()` so that results never drift.

// rng.ts (deterministic PRNG)  
export function mulberry32(seed \= 1337\) {  
  return function rng() {  
    let t \= (seed \+= 0x6D2B79F5);  
    t \= Math.imul(t ^ (t \>\>\> 15), t | 1);  
    t ^= t \+ Math.imul(t ^ (t \>\>\> 7), t | 61);  
    return ((t ^ (t \>\>\> 14)) \>\>\> 0\) / 4294967296;  
  };  
}

### **4.2 Fixtures (example ranges)**

* **Spend:** $2,500–$4,200 (current week), previous within ±15%.  
* **Impressions:** 100k–150k; **Clicks:** 3k–4k; **Leads:** 180–260; **Conversions:** 150–220.  
* **Rates:** CTR \~2.6–3.2%, CVR \~4.8–6.2%, CPL $11–$15, CPC $0.70–$0.95, CPM $22–$28.  
* **Trends:** choose up/down/flat per metric consistently (e.g., Spend↑, Leads↑, CPC↑, CPL↓).  
* **Forecast horizon:** 28 days; generate p10/p50/p90 around a smoothed baseline with gentle drift.  
* **Backtest:** sMAPE 0.12–0.18; coverage 0.86–0.92; a couple of anomalies and a change-point.

### **4.3 Example builder (excerpt)**

// mocks/sampleReport.ts  
import { mulberry32 } from './rng';  
import type { ClientReportV2 } from '@/types';

export function buildSampleReport(seed \= 1337): ClientReportV2 {  
  const rng \= mulberry32(seed);  
  const pick \= (min:number,max:number)=\> Math.round((min \+ (max \- min) \* rng()) \* 100\) / 100;

  const now \= new Date('2025-10-11T12:00:00Z');  
  const weekEnd \= now.toISOString().slice(0,10);  
  const weekStart \= new Date(now.getTime() \- 7\*864e5).toISOString().slice(0,10);

  // KPI current/previous (illustrative; fill all ten metrics similarly)  
  const spendPrev \= pick(2600, 3300);  
  const spendCurr \= Math.round(spendPrev \* pick(1.05, 1.15) \* 100)/100;  
  const leadsPrev \= pick(190, 230);  
  const leadsCurr \= Math.round(leadsPrev \* pick(1.10, 1.22));

  // Confidence example  
  const confLeads \= { score: 84, level: 'High', factors: { volume: 0.90, stability: 0.76, recency: 0.68, anomalies: 0.00, backtest\_quality: 0.83, forecast\_agreement: 0.79 }, evidence: { streak: '3 weeks \+18%', interval: 'P50 aligned; coverage 0.88', cvr: '±5%' } };

  // Forecasts: generate 28 rows of q10/q50/q90 around a baseline  
  // ... (omitted for brevity — follow your Forecasting Blocks spec)

  return {  
    report\_id: 'rpt\_sample\_1337',  
    clientName: 'Acme Inc. (Sample)',  
    clientSlug: 'acme-inc-sample',  
    generated\_at: now.toISOString(),  
    timezone: 'America/Denver',  
    periodLabel: 'Last 7 days',  
    previousWeekStart: weekStart,  
    currentWeekEnd: weekEnd,

    // Populate KPI records and deltas in the shape your components expect  
    kpis: \[ /\* Spend, Impressions, Clicks, Leads, Conversions, CTR, CVR, CPC, CPL, CPM \*/ \],

    // Insights, warnings, recommendations with confidence  
    key\_insights: \[ 'Spend efficiency improved due to refined targeting.', 'CTR steady; conversions rising \+12%.' \],  
    data\_warnings: \[ { code: 'LOW\_SAMPLE', message: 'Some ad sets \< 50 clicks; CVR uses Bayesian smoothing' } \],  
    recommendations: \[ { title: 'Increase Campaign A budget \+10%', actions: \[ 'Raise daily cap by $150', 'Maintain bids', 'Monitor CPL daily' \], success\_metric: 'Keep CPL ≤ $14 over 14 days', horizon: 'immediate', confidence: confLeads } \],

    // Forecasting blocks (Overview, Drivers, Table, Monitoring)  
    forecasts: \[ /\* per your Forecasting Insight Blocks \*/ \],

    // Methodology & confidence map (as per spec)  
    methodology: \[ /\* CVR, CTR, CPL, Forecast \*/ \],  
    confidence: { Leads: confLeads },

    pdf\_meta: { brandColor: \[79,70,229\], footerTagline: 'BenchBot Performance Report' }  
  } as any;  
}

---

## **5\) Rendering & Parity Rules**

* **PDF builder**: use the **same** `generate-pdf-report.ts` engine (jsPDF \+ `pdfLayout.ts`) and **Forecasting Splitter** rules from the PDF parity spec.  
* **Web components**: `PDFGenerator.tsx`, `ForecastingInsights.tsx`, `ClientCharts.tsx` should render from the same DTO; **no if/else for sample mode**.  
* **Charts**: For the sample PDF, embed base64 chart images from the same chart code (e.g., render headlessly with `node-canvas` or reuse pre-baked assets to keep deterministic output).

**Acceptance:** When you switch between *Sample Report* and a *real report* with similar values, the visual differences should be negligible (only the client name/IDs differ).

---

## **6\) API Endpoints**

### **6.1 JSON**

`GET /api/sample-report` → returns `ClientReportV2` from `buildSampleReport()`.

### **6.2 PDF**

`GET /api/sample-report.pdf` → calls the **same** PDF builder used for real reports, passing the mock DTO.

### **6.3 Excel**

`GET /api/sample-report.xlsx` → calls the **same** Excel builder used for real reports, passing the mock DTO.

**Auth:** Keep these endpoints public (for demo) or gated behind a token/feature flag depending on environment.

---

## **7\) Visual Parity Checklist (Sample vs Real)**

* **Header**: brand band (Indigo-600), client name, date, and footer format match.  
* **KPI table**: metric order/labels, green/red arrows, zebra rows, and number formats identical.  
* **Key Insights**: blue info callout with same iconography and spacing.  
* **Recommendations**: confidence badge, actions list, and "Why" evidence present.  
* **Forecasting Insights**: four sub-blocks (Overview, Drivers, Table, Monitoring) present and paginated identically.  
* **Confidence Summary**: factors table and scores match layout.  
* **Analyst Notes & Methodology**: same typography and spacing.  
* **No weird symbols**: Unicode-safe fonts, same as production.

---

## **8\) Deterministic Charts**

**Option A (Preferred):** Render charts at runtime in the browser sample page, capture as base64 via `toDataURL`, and pass to PDF builder for embedding.  
 **Option B:** Pre-generate chart PNGs from a small script (using the same data and a headless canvas), commit them under `/public/sample-charts/`, and embed them by path.

**Sizing:** Keep chart dimensions consistent with production PDF (e.g., 170×60mm) so pagination stays stable.

---

## **9\) QA Scenarios**

* Regenerate with same seed → output is byte-for-byte identical (except timestamps).  
* Remove forecasts → PDF still renders (empty state text appears).  
* Force extreme values (e.g., delta \~0%) → arrows show → and muted gray.  
* Force "Low" confidence on a KPI → yellow highlight on Excel sheet; PDF shows Low badge.

---

## **10\) Rollout Steps**

1. Implement `mulberry32` and `buildSampleReport(seed)` with the DTO v2 structure.  
2. Wire `/api/sample-report(.pdf|.xlsx)` routes to use builders already used by production.  
3. Create a **Sample Report** button on the reports page to open the demo without uploading data.  
4. Verify visual parity with current production PDF using the Layout Mockups.  
5. Add snapshot tests for PDF and a golden XLSX to ensure stability over time.

---

## **11\) Notes for Codex**

* Reuse shared **formatters** (currency, percent, date) so sample Exact equals live visuals.  
* Keep sample date window aligned with "Last 7 days" relative to a fixed reference date (e.g., `2025-10-11`) to avoid drifting screenshots across weeks.  
* If PDF embeds fonts, ensure the same font set is used by both sample and production builds.

Done\! I created a full **“Sample Report Parity Spec — Mock Data & PDF Clone”** covering:

* deterministic mock data builders (seeded),  
* API endpoints for **JSON / PDF / XLSX**,  
* strict parity with the real **ClientReportV2** and PDF layout rules,  
* chart handling (base64 or pre-baked assets),  
* acceptance checklists and rollout steps.

Want me to also generate a small **mock DTO JSON** file you can drop in to sanity-check the PDF/XLSX builders right away?

Awesome — here’s a compact, drop-in **fixture loader \+ demo routes** so you can run a one-click sample in dev or on Vercel. I wrote this to be non-intrusive and to reuse your existing builders.

---

# **1\) Put the JSON in your repo**

Add the file we just generated to your codebase (recommended path):

/mocks/sample\_report\_v2.json

(Keep it versioned so screenshots and PDFs stay stable.)

---

# **2\) Fixture loader (TS)**

// src/mocks/loadSampleReport.ts  
import fs from 'fs';  
import path from 'path';

// If you have a shared type, import it:  
// import type { ClientReportV2 } from '@/types';

export type ClientReportV2 \= any; // replace with your real type

export function loadSampleReport(): ClientReportV2 {  
  // Works in local dev and on Vercel (read-only), since it’s bundled with code.  
  // If using next.config output: 'standalone', path.resolve still works.  
  const filePath \= path.resolve(process.cwd(), 'mocks', 'sample\_report\_v2.json');  
  const raw \= fs.readFileSync(filePath, 'utf8');  
  const json \= JSON.parse(raw);

  // Optional: quick shape guard or normalization hook  
  // normalizeReportV2(json);

  return json;  
}

If you prefer ESM import (tree-shakable, no fs), you can `import sample from '@/mocks/sample_report_v2.json' assert { type: 'json' }` with `resolveJsonModule: true` in tsconfig—either approach is fine.

---

# **3\) Demo API routes (Pages Router)**

### **a) JSON — `/api/sample-report`**

// pages/api/sample-report.ts  
import type { NextApiRequest, NextApiResponse } from 'next';  
import { loadSampleReport } from '@/mocks/loadSampleReport';

export default function handler(req: NextApiRequest, res: NextApiResponse) {  
  const report \= loadSampleReport();  
  res.status(200).json(report);  
}

### **b) PDF — `/api/sample-report.pdf`**

// pages/api/sample-report.pdf.ts  
import type { NextApiRequest, NextApiResponse } from 'next';  
import { loadSampleReport } from '@/mocks/loadSampleReport';  
// import { buildPdf } from '@/server/pdf-builder'; // your existing pdf generator  
// If your current file exports a buffer builder, import it here.

export default async function handler(req: NextApiRequest, res: NextApiResponse) {  
  try {  
    const report \= loadSampleReport();  
    // const pdfBuffer \= await buildPdf(report); // \<-- call your existing builder  
    // TEMP until wired: const pdfBuffer \= Buffer.from('PDF', 'utf8');  
    const pdfBuffer \= await (global as any).buildPdf(report); // replace with your actual import

    const filename \= \`${report.clientSlug}\_${report.currentWeekEnd}\_BenchBot\_Report.pdf\`;  
    res.setHeader('Content-Type', 'application/pdf');  
    res.setHeader('Content-Disposition', \`attachment; filename="${filename}"\`);  
    res.send(pdfBuffer);  
  } catch (e: any) {  
    console.error(e);  
    res.status(500).json({ success: false, error: e?.message || 'Failed to build sample PDF' });  
  }  
}

### **c) Excel — `/api/sample-report.xlsx`**

// pages/api/sample-report.xlsx.ts  
import type { NextApiRequest, NextApiResponse } from 'next';  
import { loadSampleReport } from '@/mocks/loadSampleReport';  
import { buildXlsx } from '@/server/xlsx-builder'; // the ExcelJS builder we wrote

export default async function handler(req: NextApiRequest, res: NextApiResponse) {  
  try {  
    const report \= loadSampleReport();  
    const buf \= await buildXlsx(report);  
    const filename \= \`${report.clientSlug}\_${report.currentWeekEnd}\_BenchBot\_Report.xlsx\`;

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');  
    res.setHeader('Content-Disposition', \`attachment; filename="${filename}"\`);  
    res.send(buf);  
  } catch (e: any) {  
    console.error(e);  
    res.status(500).json({ success: false, error: e?.message || 'Failed to build sample XLSX' });  
  }  
}

Using the **App Router** instead? I can give you `route.ts` versions, but the above is perfect if your existing APIs live in `pages/api`.

---

# **4\) Optional: sample web page**

A simple page to preview the sample report UI using the exact same React components you use for real reports.

// pages/sample-report.tsx  
import useSWR from 'swr';  
import React from 'react';

const fetcher \= (url: string) \=\> fetch(url).then(r \=\> r.json());

export default function SampleReportPage() {  
  const { data, error, isLoading } \= useSWR('/api/sample-report', fetcher);

  if (isLoading) return \<div className="p-6"\>Loading…\</div\>;  
  if (error) return \<div className="p-6 text-red-600"\>Failed to load sample report\</div\>;

  // Replace with your real components, e.g.:  
  // return \<ReportPage report={data} /\>;  
  return (  
    \<div className="p-6 space-y-4"\>  
      \<h1 className="text-2xl font-semibold"\>Sample Report\</h1\>  
      \<pre className="text-xs bg-gray-50 p-4 rounded"\>{JSON.stringify(data, null, 2)}\</pre\>  
      \<div className="flex gap-3"\>  
        \<a className="px-3 py-2 bg-indigo-600 text-white rounded" href="/api/sample-report.pdf"\>Download PDF\</a\>  
        \<a className="px-3 py-2 bg-indigo-600 text-white rounded" href="/api/sample-report.xlsx"\>Download Excel\</a\>  
      \</div\>  
    \</div\>  
  );  
}

Swap the JSON `<pre>` with your actual report components (e.g., the same ones the website report uses) for a *pixel-identical* demo.

---

# **5\) Notes & gotchas**

* **Builders:** Point the imports to your actual PDF/XLSX builder functions (I left placeholders where I wasn’t certain of file names).  
* **Fonts:** If your PDF builder relies on embedded fonts (Noto Sans), ensure the font registry is available in the serverless context (bundle the font files in the repo).  
* **Determinism:** The sample JSON we made is fixed, so screenshots and downloads won’t drift over time.  
* **Auth:** Leave these sample routes public for sales demos, or gate with a flag/header per environment.

If you want, tell me your exact filenames/exports for the PDF builder (e.g., `generate-pdf-report.ts` default export?), and I’ll adjust the import lines to match your repo precisely.

