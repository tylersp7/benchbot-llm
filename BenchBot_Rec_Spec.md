Each spec includes the goal, exact changes, and drop-in snippets. Feel free to hand this straight to Codex.

---

# **High Priority (Immediate Impact)**

## **0\) (Security) Add Supabase SSL cert on Vercel (MITM hardening)**

**Goal:** Ensure Postgres connections are TLS-verified (not just `sslmode=require`) by pinning the CA.

**Changes**

* Store Supabase CA cert as a Vercel env var.  
* Force Node Postgres/Prisma to verify server cert.

**Steps**

1. Get the CA:  
   * Supabase global root CA (PEM). Save its contents (starts with `-----BEGIN CERTIFICATE-----`).  
2. Add a Vercel env var:  
   * `SUPABASE_CA_PEM` (Value \= full PEM string).  
3. Configure your DB client:

**node-postgres (pg)**

// db/pool.ts  
import { Pool } from 'pg';

export const pool \= new Pool({  
  connectionString: process.env.DATABASE\_URL, // Supabase pooled conn string  
  max: Number(process.env.PG\_POOL\_MAX ?? 7),  
  idleTimeoutMillis: 10\_000,  
  ssl: {  
    rejectUnauthorized: true,  
    ca: process.env.SUPABASE\_CA\_PEM, // pinned CA  
  },  
});

**Prisma**

\# .env  
DATABASE\_URL="postgresql://...\&sslmode=require"  \# keep require  
SUPABASE\_CA\_PEM="-----BEGIN CERTIFICATE-----\\n..."

// prisma/ssl.ts  
import { PrismaClient } from '@prisma/client';  
import { Client } from '@prisma/client/runtime/library';

// @ts-ignore: access underlying driver  
(Client as any).prototype\['ssl'\] \= {  
  rejectUnauthorized: true,  
  ca: process.env.SUPABASE\_CA\_PEM,  
};

export const prisma \= new PrismaClient({}); // Prisma will pass ssl to driver

(If the above shim isn’t desired in your repo, use `pg` for serverless APIs that need custom SSL.)

**Verification**

* Deploy, then run a test query. If CA mismatch → connection fails (expected hardening).

---

## **1\) ✅ Combine 3 separate queries into a single CTE (≈50% latency cut)**

**Goal:** Reduce round-trips and repeated scans when building report DTOs.

**Before (3 queries)**

* Sum KPIs, then fetch top drivers, then compute CVR metrics.

**After (1 query with CTEs)**

WITH base AS (  
  SELECT day, spend, impressions, clicks, leads, conversions  
  FROM facts\_daily  
  WHERE org\_id \= $1 AND day BETWEEN $2::date AND $3::date  
),  
kpis AS (  
  SELECT  
    SUM(spend) AS spend,  
    SUM(impressions) AS impressions,  
    SUM(clicks) AS clicks,  
    SUM(leads) AS leads,  
    SUM(conversions) AS conversions  
  FROM base  
),  
drivers AS (  
  SELECT dc.campaign\_name, SUM(fd.spend) AS spend, SUM(fd.clicks) AS clicks  
  FROM facts\_daily fd  
  JOIN dim\_campaigns dc ON dc.id \= fd.campaign\_id  
  WHERE fd.org\_id \= $1 AND fd.day BETWEEN $2::date AND $3::date  
  GROUP BY dc.campaign\_name  
  ORDER BY spend DESC  
  LIMIT 10  
),  
rates AS (  
  SELECT  
    CASE WHEN SUM(clicks) \>= 1 THEN SUM(conversions)::float / NULLIF(SUM(clicks),0) ELSE 0 END AS cvr,  
    CASE WHEN SUM(leads)   \>= 1 THEN SUM(spend)::float       / NULLIF(SUM(leads),0)   ELSE 0 END AS cpl  
  FROM base  
)  
SELECT row\_to\_json(kpis)   AS kpis,  
       json\_agg(drivers)   AS top\_drivers,  
       row\_to\_json(rates)  AS rates  
FROM kpis, rates, drivers;

**Server:** keep one `queryRaw` call, destructure `kpis`, `top_drivers`, `rates`.

---

## **2\) ✅ Lower connection pool size to 5–7 (Vercel Serverless)**

**Goal:** Prevent exhausting Supabase slots & cold-start thrash.

**pg**

export const pool \= new Pool({  
  connectionString: process.env.DATABASE\_URL,  
  max: Number(process.env.PG\_POOL\_MAX ?? 7),  
  min: 0,  
  idleTimeoutMillis: 10\_000,  
  ssl: { rejectUnauthorized: true, ca: process.env.SUPABASE\_CA\_PEM },  
});

**Prisma**

\# .env  
PRISMA\_CLIENT\_ENGINE\_TYPE="binary"  
DATABASE\_CONNECTION\_LIMIT=7

// prisma/client.ts  
export const prisma \= new PrismaClient({  
  datasources: { db: { url: process.env.DATABASE\_URL } },  
});

---

## **3\) ✅ Add retry logic for transient DB errors**

**Goal:** Smooth over brief network hiccups / failovers.

// lib/dbRetry.ts  
import pRetry from 'p-retry';  
export async function withDbRetry\<T\>(fn: () \=\> Promise\<T\>) {  
  return pRetry(fn, {  
    retries: 3,  
    minTimeout: 150,  
    maxTimeout: 800,  
    onFailedAttempt: e \=\> {  
      console.warn('\[db-retry\]', e.attemptNumber, e.retriesLeft, e.message);  
    },  
  });  
}

// usage  
const data \= await withDbRetry(() \=\>  
  prisma.$queryRawUnsafe\<any\[\]\>(\`SELECT ...\`, ...)  
);

Retry only **idempotent** reads; avoid wrapping multi-row writes unless you control transactions carefully.

---

## **4\) ✅ Monitor snapshot save failures**

**Goal:** Never silently lose PDFs/XLSX. Log in `job_ledger` \+ alert.

try {  
  const \[pdf, xlsx\] \= await Promise.all(\[  
    generatePdfAndUpload({ orgId, dto }),  
    generateXlsxAndUpload({ orgId, dto }),  
  \]);  
  // success breadcrumb  
  await prisma.jobLedger.create({ data:{  
    org\_id: orgId, kind: 'report', ref\_id: \`report:${reportId}\`, status: 'success',  
    payload: { pdf, xlsx }  
  }});  
} catch (e:any) {  
  await prisma.jobLedger.create({ data:{  
    org\_id: orgId, kind: 'report', ref\_id: \`report:${reportId}\`, status: 'error',  
    error\_message: String(e?.message ?? e)  
  }});  
  throw e;  
}

Add a Vercel Alert (Log Drain or 3rd-party) on `job_ledger.status = 'error' AND kind='report'`.

---

# **Medium Priority (Performance Optimization)**

## **5\) Add database query caching (5-minute TTL)**

**Goal:** Offload hot read paths (report DTO, external signals) to a small cache.

**Interface**

// lib/cache.ts  
type CacheLike \= {  
  get: (k:string)=\>Promise\<string|null\>;  
  set: (k:string,v:string,ttl:number)=\>Promise\<void\>;  
};  
export const cache: CacheLike \= /\* choose one: Vercel KV, Upstash, or in-memory LRU \*/;

**Wrapper**

import crypto from 'crypto';  
export async function cachedJson\<T\>(keySeed: string, ttlSec=300, fn: ()=\>Promise\<T\>): Promise\<T\> {  
  const key \= 'benchbot:' \+ crypto.createHash('sha1').update(keySeed).digest('hex');  
  const hit \= await cache.get(key);  
  if (hit) return JSON.parse(hit);  
  const val \= await fn();  
  await cache.set(key, JSON.stringify(val), ttlSec);  
  return val;  
}

// usage in DTO builder  
const dto \= await cachedJson(  
  \`dto:${orgId}:${periodStart}:${periodEnd}\`,  
  300,  
  () \=\> buildDtoCold(orgId, periodStart, periodEnd)  
);

**Invalidation hook** (see item 10\) when new ingestion overlaps the cached window.

---

## **6\) Batch external run linking**

**Goal:** Replace N inserts with one batched insert.

// Link many external runs to one report  
await prisma.$executeRawUnsafe(  
  \`INSERT INTO report\_signal\_links (report\_id, run\_id)  
   SELECT $1::uuid, x FROM UNNEST($2::uuid\[\]) AS t(x)  
   ON CONFLICT DO NOTHING\`,  
  reportId, runIds /\* string\[\] \*/  
);

---

## **7\) Add pool monitoring & health checks**

**Goal:** Detect stuck pools / failing connections.

**Simple health route**

// pages/api/health/db.ts  
import type { NextApiRequest, NextApiResponse } from 'next';  
import { pool } from '@/db/pool';  
export default async function handler(\_:NextApiRequest,res:NextApiResponse){  
  try {  
    const { rows } \= await pool.query('SELECT 1 as ok');  
    res.status(200).json({ ok: rows\[0\]?.ok \=== 1 });  
  } catch (e:any) {  
    res.status(500).json({ ok: false, error: e.message });  
  }  
}

**Periodic self-check**

* Vercel Cron → GET `/api/health/db` every 5–10 minutes; alert if non-200.

---

# **Low Priority (Future Enhancement)**

## **8\) Move snapshot saving to a background queue**

**Goal:** Return UI faster; PDF/XLSX generate async.

**Pattern**

* `/api/reports/create` enqueues a job (Vercel Queues, Inngest, or Supabase Functions).  
* Worker pulls job → builds files → updates `reports.pdf_path/xlsx_path` and `job_ledger`.

**Enqueue**

await prisma.jobLedger.create({ data:{  
  org\_id: orgId, kind: 'report', ref\_id: \`report:${reportId}\`,  
  status: 'queued', payload: { periodStart, periodEnd }  
}});

**Worker pseudocode**

// poll job\_ledger where status='queued' AND kind='report'  
const job \= await takeJob();  
await prisma.jobLedger.update({ where:{id:job.id}, data:{status:'running'}});  
try {  
  const \[pdf, xlsx\] \= await buildAndUpload(reportId);  
  await prisma.report.update({ where:{id:reportId}, data:{ pdf\_path: pdf, xlsx\_path: xlsx }});  
  await prisma.jobLedger.update({ where:{id:job.id}, data:{status:'success'}});  
} catch(e:any) {  
  await prisma.jobLedger.update({ where:{id:job.id}, data:{status:'error', error\_message:String(e.message)}})  
}

---

## **9\) Add comprehensive query result validation**

**Goal:** Catch schema regressions / nulls early; return helpful UI messages.

**Utility**

// lib/validate.ts  
export function ensureNumber(n: any, label: string): number {  
  if (n \== null || Number.isNaN(Number(n))) throw new Error(\`${label} missing or invalid\`);  
  return Number(n);  
}  
export function guardReportDTO(dto:any){  
  ensureNumber(dto?.kpis?.spend, 'kpis.spend');  
  ensureNumber(dto?.kpis?.clicks,'kpis.clicks');  
  // … add the critical fields you render  
}

**Usage**

const dto \= await buildReportDTO(...);  
guardReportDTO(dto); // throws fast if broken → logged in job\_ledger

---

## **10\) Implement cache invalidation strategy**

**Goal:** Keep 5-min cache fresh after ingest covering the same window.

**On ingest commit (after merge)**

// Invalidate DTO cache windows that overlap \[periodStart, periodEnd\]  
await invalidateKeys(\[  
  \`dto:${orgId}:${periodStart}:${periodEnd}\`,  
  // optionally broader keys like current week/month  
\]);

async function invalidateKeys(keys: string\[\]) {  
  for (const k of keys) await cache.set(k, '', 1); // set short TTL  
}

**MatView refresh (from earlier)**

* Call `refresh_kpi_matviews_concurrently()` post-ingest so subsequent cached DTO builds are fast.

---

* 

If you want, I can fold these into a single PR patch list (files to edit/add) tailored to your repo’s paths (`/frontend/pages/api/*`, `/src/server/*`, etc.).

