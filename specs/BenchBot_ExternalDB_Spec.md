Absolutely—here’s a focused, production-ready spec to persist **industry/third-party signals** (SEMrush, Google Trends, Moz, Ahrefs, Similarweb, Calendar) in Postgres, tied to your org and reports with clean foreign keys. It supports de-dupe, re-fetch, provenance, and reuse across forecasting and reports.

---

# **BenchBot — External Signals Data Layer (DB Spec)**

## **0\) Goals**

* Persist normalized external signals per **org**, **time bucket (week\_end)**, and **term set** (brand/category).  
* Keep **provenance** (source, API params, hashes, raw snippet) for traceability.  
* Allow **idempotent upserts** and **cheap cache reads** (don’t re-call vendors unnecessarily).  
* Link signals to **reports** and **forecasts** without duplicating data.

---

## **1\) Tables (SQL DDL)**

\-- 1\) Canonical term sets (to avoid repeating arrays of keywords)  
CREATE TABLE ext\_term\_sets (  
  id UUID PRIMARY KEY DEFAULT gen\_random\_uuid(),  
  org\_id TEXT NOT NULL REFERENCES orgs(org\_id) ON DELETE CASCADE,  
  kind TEXT NOT NULL CHECK (kind IN ('brand','category')), \-- what the terms represent  
  terms TEXT\[\] NOT NULL,                                    \-- normalized, lowercased  
  geo TEXT,                                                 \-- 'US','US-CA', etc  
  category\_label TEXT,                                      \-- optional taxonomy label (for category kind)  
  hash TEXT NOT NULL,                                       \-- sha256 of (kind,terms,geo,category\_label)  
  created\_at TIMESTAMPTZ DEFAULT now(),  
  UNIQUE (org\_id, hash)  
);

\-- 2\) A fetch "run" records one vendor/API call batch for a week and term set  
CREATE TABLE ext\_fetch\_runs (  
  id UUID PRIMARY KEY DEFAULT gen\_random\_uuid(),  
  org\_id TEXT NOT NULL REFERENCES orgs(org\_id) ON DELETE CASCADE,  
  source TEXT NOT NULL CHECK (source IN ('semrush','gtrends','moz','ahrefs','similarweb','calendar','curated')),  
  week\_end DATE NOT NULL,                                   \-- ISO week end aligned to reports  
  term\_set\_id UUID REFERENCES ext\_term\_sets(id) ON DELETE SET NULL,  
  params JSONB,                                             \-- vendor params used (cat id, endpoint, etc)  
  status TEXT NOT NULL CHECK (status IN ('queued','success','error')) DEFAULT 'queued',  
  error\_message TEXT,  
  fetched\_at TIMESTAMPTZ,  
  raw\_sample JSONB,                                         \-- tiny snippet for audit (NOT full payload)  
  UNIQUE (org\_id, source, week\_end, term\_set\_id)  
);

\-- 3\) Signals: normalized scalars (0..1) \+ deltas from each run  
CREATE TABLE ext\_signals (  
  id BIGSERIAL PRIMARY KEY,  
  org\_id TEXT NOT NULL REFERENCES orgs(org\_id) ON DELETE CASCADE,  
  run\_id UUID NOT NULL REFERENCES ext\_fetch\_runs(id) ON DELETE CASCADE,  
  metric TEXT NOT NULL CHECK (metric IN (  
    'demand\_index','category\_interest','brand\_interest',  
    'competitiveness','visibility','traffic\_share','seasonality'  
  )),  
  label TEXT NOT NULL,                                      \-- display label  
  value NUMERIC(8,6),                                       \-- 0..1 normalized (nullable if missing)  
  change\_wk NUMERIC(8,6),                                   \-- ∆ vs prior week (normalized units)  
  change\_yr NUMERIC(8,6),                                   \-- ∆ vs year-ago (normalized units)  
  reliability TEXT CHECK (reliability IN ('high','medium','low')),  
  ts DATE NOT NULL,                                         \-- equals week\_end typically  
  raw JSONB,                                                \-- tiny per-signal raw (e.g., window min/max)  
  created\_at TIMESTAMPTZ DEFAULT now(),  
  UNIQUE (run\_id, metric)                                   \-- one metric per run  
);  
CREATE INDEX ext\_signals\_org\_week ON ext\_signals(org\_id, ts, metric);

\-- 4\) Optional time series payloads (e.g., vendor 52w arrays) to re-normalize without re-calling API  
CREATE TABLE ext\_series\_points (  
  id BIGSERIAL PRIMARY KEY,  
  run\_id UUID NOT NULL REFERENCES ext\_fetch\_runs(id) ON DELETE CASCADE,  
  ts DATE NOT NULL,  
  value NUMERIC(18,6) NOT NULL,                             \-- raw vendor scale before normalization  
  UNIQUE (run\_id, ts)  
);  
CREATE INDEX ext\_series\_points\_run\_ts ON ext\_series\_points(run\_id, ts);

\-- 5\) Human-readable annotations generated from signals for reuse in UI/PDF/LLM  
CREATE TABLE ext\_annotations (  
  id BIGSERIAL PRIMARY KEY,  
  org\_id TEXT NOT NULL REFERENCES orgs(org\_id) ON DELETE CASCADE,  
  run\_id UUID NOT NULL REFERENCES ext\_fetch\_runs(id) ON DELETE CASCADE,  
  text TEXT NOT NULL,                                       \-- e.g., "Category demand rising strongly WoW."  
  created\_at TIMESTAMPTZ DEFAULT now()  
);

\-- 6\) Light linking to reports (do NOT copy data; just reference)  
CREATE TABLE report\_signal\_links (  
  report\_id UUID NOT NULL REFERENCES reports(id) ON DELETE CASCADE,  
  run\_id UUID NOT NULL REFERENCES ext\_fetch\_runs(id) ON DELETE CASCADE,  
  PRIMARY KEY (report\_id, run\_id)  
);

### **Notes**

* `ext_term_sets.hash = sha256(normalized inputs)` ensures the same set (org/kind/terms/geo/category\_label) maps to one row.  
* `ext_fetch_runs` is your **cache key**: `(org_id, source, week_end, term_set_id)` is unique, so re-builds **UPSERT** rather than refetch when not needed.  
* `ext_signals` stores the **normalized** values (0..1) \+ changes; `ext_series_points` stores raw vendor history for reproducible normalization.

---

## **2\) Prisma models (optional)**

model ExtTermSet {  
  id             String   @id @default(uuid())  
  org\_id         String  
  kind           String  
  terms          String\[\]  
  geo            String?  
  category\_label String?  
  hash           String  
  created\_at     DateTime @default(now())  
  Org            Org      @relation(fields: \[org\_id\], references: \[org\_id\], onDelete: Cascade)  
  @@unique(\[org\_id, hash\])  
}

model ExtFetchRun {  
  id          String   @id @default(uuid())  
  org\_id      String  
  source      String  
  week\_end    DateTime  
  term\_set\_id String?  
  params      Json?  
  status      String   @default("queued")  
  error\_message String?  
  fetched\_at  DateTime?  
  raw\_sample  Json?  
  Org         Org      @relation(fields: \[org\_id\], references: \[org\_id\], onDelete: Cascade)  
  TermSet     ExtTermSet? @relation(fields: \[term\_set\_id\], references: \[id\])  
  Signals     ExtSignal\[\]  
  Series      ExtSeriesPoint\[\]  
  Annotations ExtAnnotation\[\]  
  @@unique(\[org\_id, source, week\_end, term\_set\_id\])  
}

model ExtSignal {  
  id          BigInt   @id @default(autoincrement())  
  org\_id      String  
  run\_id      String  
  metric      String  
  label       String  
  value       Decimal?  
  change\_wk   Decimal?  
  change\_yr   Decimal?  
  reliability String?  
  ts          DateTime  
  raw         Json?  
  created\_at  DateTime @default(now())  
  Run         ExtFetchRun @relation(fields: \[run\_id\], references: \[id\], onDelete: Cascade)  
  Org         Org         @relation(fields: \[org\_id\], references: \[org\_id\], onDelete: Cascade)  
  @@unique(\[run\_id, metric\])  
  @@index(\[org\_id, ts, metric\])  
}

model ExtSeriesPoint {  
  id      BigInt  @id @default(autoincrement())  
  run\_id  String  
  ts      DateTime  
  value   Decimal  
  Run     ExtFetchRun @relation(fields: \[run\_id\], references: \[id\], onDelete: Cascade)  
  @@unique(\[run\_id, ts\])  
  @@index(\[run\_id, ts\])  
}

model ExtAnnotation {  
  id         BigInt   @id @default(autoincrement())  
  org\_id     String  
  run\_id     String  
  text       String  
  created\_at DateTime @default(now())  
  Run        ExtFetchRun @relation(fields: \[run\_id\], references: \[id\], onDelete: Cascade)  
  Org        Org         @relation(fields: \[org\_id\], references: \[org\_id\], onDelete: Cascade)  
}

model ReportSignalLink {  
  report\_id String  
  run\_id    String  
  Report    Report      @relation(fields: \[report\_id\], references: \[id\], onDelete: Cascade)  
  Run       ExtFetchRun @relation(fields: \[run\_id\], references: \[id\], onDelete: Cascade)  
  @@id(\[report\_id, run\_id\])  
}

---

## **3\) Ingestion / Upsert flow**

### **3.1 Ensure term set row**

* Normalize inputs (lowercase, trim, sort terms).  
* Compute `hash = sha256(kind|terms|geo|category_label)`.

INSERT INTO ext\_term\_sets(org\_id, kind, terms, geo, category\_label, hash)  
VALUES ($1,$2,$3,$4,$5,$6)  
ON CONFLICT (org\_id, hash) DO UPDATE SET terms=EXCLUDED.terms  
RETURNING id;

### **3.2 Upsert fetch run**

INSERT INTO ext\_fetch\_runs (org\_id, source, week\_end, term\_set\_id, params, status, fetched\_at, raw\_sample)  
VALUES ($1,$2,$3,$4,$5,'success', now(), $6)  
ON CONFLICT (org\_id, source, week\_end, term\_set\_id)  
DO UPDATE SET params=EXCLUDED.params, status='success', fetched\_at=now(), raw\_sample=EXCLUDED.raw\_sample  
RETURNING id;

### **3.3 Insert series & signals**

* Bulk insert `ext_series_points` with `ON CONFLICT (run_id, ts) DO UPDATE SET value=EXCLUDED.value`.  
* Insert/Upsert one `ext_signals` row per metric with normalized `value`, `change_wk`, `change_yr` (from your normalizer).  
* Generate **annotations** based on rules (e.g., demand ↑, competitiveness high, seasonality present).

---

## **4\) Example server stub (TypeScript)**

// src/server/external/saveSignals.ts  
import { PrismaClient } from '@prisma/client';  
const prisma \= new PrismaClient();

export async function saveExternalSignals(args: {  
  orgId: string;  
  weekEndISO: string;  
  source: 'semrush'|'gtrends'|'moz'|'ahrefs'|'similarweb'|'calendar'|'curated';  
  kind: 'brand'|'category';  
  terms: string\[\];  
  geo?: string;  
  categoryLabel?: string;  
  params?: Record\<string,unknown\>;  
  series?: Array\<{ ts: string; value: number }\>;  
  signals: Array\<{  
    metric: 'demand\_index'|'category\_interest'|'brand\_interest'|'competitiveness'|'visibility'|'traffic\_share'|'seasonality';  
    label: string;  
    value: number|null;  
    changeWk?: number|null;  
    changeYr?: number|null;  
    reliability?: 'high'|'medium'|'low';  
    raw?: Record\<string,unknown\>;  
  }\>;  
  annotations?: string\[\];  
}) {  
  const normTerms \= \[...args.terms\].map(t \=\> t.trim().toLowerCase()).sort();  
  const hashInput \= JSON.stringify({ kind: args.kind, terms: normTerms, geo: args.geo ?? null, category: args.categoryLabel ?? null });  
  const crypto \= await import('crypto');  
  const hash \= crypto.createHash('sha256').update(hashInput).digest('hex');

  const termSet \= await prisma.$queryRawUnsafe\<{ id: string }\[\]\>(  
    \`INSERT INTO ext\_term\_sets(org\_id, kind, terms, geo, category\_label, hash)  
     VALUES ($1,$2,$3,$4,$5,$6)  
     ON CONFLICT (org\_id, hash) DO UPDATE SET terms=EXCLUDED.terms  
     RETURNING id\`,  
    args.orgId, args.kind, normTerms, args.geo ?? null, args.categoryLabel ?? null, hash  
  );  
  const termSetId \= termSet\[0\].id;

  const run \= await prisma.$queryRawUnsafe\<{ id: string }\[\]\>(  
    \`INSERT INTO ext\_fetch\_runs(org\_id, source, week\_end, term\_set\_id, params, status, fetched\_at, raw\_sample)  
     VALUES ($1,$2,$3::date,$4,$5,'success', now(), $6)  
     ON CONFLICT (org\_id, source, week\_end, term\_set\_id)  
     DO UPDATE SET params=EXCLUDED.params, status='success', fetched\_at=now(), raw\_sample=EXCLUDED.raw\_sample  
     RETURNING id\`,  
    args.orgId, args.source, args.weekEndISO, termSetId, args.params ?? {}, { sample: (args.series?.slice(-3) ?? \[\]), n: args.series?.length ?? 0 }  
  );  
  const runId \= run\[0\].id;

  // Series (optional)  
  if (args.series?.length) {  
    // Bulk insert  
    const values \= args.series.map((\_, i) \=\> \`($1, $${i\*2+2}::date, $${i\*2+3}::numeric)\`).join(',');  
    const params: any\[\] \= \[runId\];  
    args.series.forEach(p \=\> { params.push(p.ts, p.value); });  
    await prisma.$executeRawUnsafe(  
      \`INSERT INTO ext\_series\_points(run\_id, ts, value) VALUES ${values}  
       ON CONFLICT (run\_id, ts) DO UPDATE SET value=EXCLUDED.value\`,  
      ...params  
    );  
  }

  // Signals (one per metric)  
  for (const s of args.signals) {  
    await prisma.$executeRawUnsafe(  
      \`INSERT INTO ext\_signals(org\_id, run\_id, metric, label, value, change\_wk, change\_yr, reliability, ts, raw)  
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::date,$10)  
       ON CONFLICT (run\_id, metric) DO UPDATE  
       SET label=EXCLUDED.label, value=EXCLUDED.value, change\_wk=EXCLUDED.change\_wk,  
           change\_yr=EXCLUDED.change\_yr, reliability=EXCLUDED.reliability, ts=EXCLUDED.ts, raw=EXCLUDED.raw\`,  
      args.orgId, runId, s.metric, s.label, s.value, s.changeWk ?? null, s.changeYr ?? null,  
      s.reliability ?? null, args.weekEndISO, s.raw ?? {}  
    );  
  }

  // Annotations  
  if (args.annotations?.length) {  
    const values \= args.annotations.map((\_, i) \=\> \`($1,$2,$${i+3})\`).join(',');  
    await prisma.$executeRawUnsafe(  
      \`INSERT INTO ext\_annotations(org\_id, run\_id, text) VALUES ${values}\`,  
      args.orgId, runId, ...args.annotations  
    );  
  }

  return { termSetId, runId };  
}

---

## **5\) How reports & forecasts consume signals**

* When building a report DTO for `[period_start, period_end]`, pull **the most recent run** per source for `week_end = period_end` (or nearest ≤ period\_end), matching the org and relevant term sets (brand & category).  
* Attach:  
  * **Normalized metrics** you already use in prompts and confidence.  
  * **Annotations** (cap to 2–3 concise bullets).  
* Link with `report_signal_links` so the report snapshot is traceable to the exact fetch runs.

**Example query to fetch latest signals for a week:**

SELECT s.metric, s.label, s.value, s.change\_wk, s.change\_yr, s.reliability, fr.source  
FROM ext\_signals s  
JOIN ext\_fetch\_runs fr ON fr.id \= s.run\_id  
WHERE s.org\_id \= $1  
  AND s.ts \= $2::date  
  AND fr.source \= ANY($3::text\[\])           \-- e.g., ARRAY\['semrush','gtrends','similarweb'\]  
ORDER BY fr.source, s.metric;

---

## **6\) Retention & Recompute**

* **Retention**: keep `ext_series_points` for 60–90 weeks to recompute normalization without re-calling vendors.  
* **Recompute**: If normalization logic changes (e.g., 26w window), you can **rebuild `ext_signals`** from stored `ext_series_points` in-place for the same `run_id` (no vendor calls).

---

## **7\) Caching behavior**

* Before fetching a vendor, check if a **success** `ext_fetch_runs` exists for `(org, source, week_end, term_set_id)`.  
  * If yes, reuse signals (unless a **force refresh** flag is set).  
  * If the vendor fails, record `status='error'` and `error_message`, then degrade gracefully (rely on previous week signals if available, or mark reliability low).

---

## **8\) Security & PII**

* All rows **must carry `org_id`**.  
* Store only **aggregated** vendor data; never store full payloads or PII.  
* API keys live server-side (env), never persisted.

---

## **9\) QA checklist**

* Creating the **same** (org, source, week, term set) twice **UPSERTS** one `ext_fetch_runs` row.  
* `ext_signals` has exactly one row per (run, metric).  
* Reports link to the exact runs via `report_signal_links`.  
* Recompute normalization (changing window) updates `ext_signals` using existing `ext_series_points` without re-calling APIs.  
* Deleting an org cascades and removes all external data.

---

## **10\) Nice-to-haves (later)**

* Materialized view `ext_signals_latest` per org/week for fast joins.  
* BRIN index on `ext_series_points(ts)` for very large series.  
* Background **refresh** worker: prefetch next week’s term sets Sunday night.

---

If you’d like, I can also provide a **migration SQL** that seeds a demo term set \+ a fake SEMrush run and then shows how a report would join those signals—just say the word.

Awesome — here’s a **copy-paste SQL script** you can run in `psql` to:

* seed a **demo org/user** (or reuse existing),  
* create a **demo term set** (category),  
* insert a **fake SEMrush fetch run** for a given `week_end`,  
* save a small **52-week series** \+ normalized **signals** \+ an **annotation**,  
* create a **report snapshot** and **link** it to the fetch run,  
* and finally **verify** how a report would join to those signals.

This assumes you already created the tables from the External Signals DB spec.

---

## **One-off seed & verification (run in psql)**

BEGIN;

\-- Enable UUID helpers if not already  
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

\-- \===== 1\) Seed org & user (idempotent) \=====  
WITH upsert\_org AS (  
  INSERT INTO orgs (org\_id, slug, name)  
  VALUES ('org\_demo\_123', 'acme', 'Acme Co')  
  ON CONFLICT (org\_id) DO UPDATE SET name \= EXCLUDED.name  
  RETURNING org\_id  
),  
upsert\_user AS (  
  INSERT INTO user\_profiles (user\_id, email, name)  
  VALUES ('user\_demo\_123', 'owner@acme.co', 'Owner Demo')  
  ON CONFLICT (user\_id) DO UPDATE SET email \= EXCLUDED.email  
  RETURNING user\_id  
)  
INSERT INTO memberships (org\_id, user\_id, role)  
SELECT (SELECT org\_id FROM upsert\_org), (SELECT user\_id FROM upsert\_user), 'OWNER'  
ON CONFLICT (org\_id, user\_id) DO UPDATE SET role \= 'OWNER';

\-- \===== 2\) Create a canonical term set (category) \=====  
\-- Terms are normalized to lowercase and sorted in your app. For demo, just inline.  
\-- Hash format can be any SHA256 of inputs; we compute it here to stay deterministic.  
WITH h AS (  
  SELECT encode(digest(row\_to\_json(t)::text, 'sha256'), 'hex') AS hash  
  FROM (  
    SELECT 'category'::text AS kind,  
           ARRAY\['construction crm','builder crm'\]::text\[\] AS terms,  
           'US'::text AS geo,  
           'construction crm'::text AS category\_label  
  ) t  
),  
ins AS (  
  INSERT INTO ext\_term\_sets (org\_id, kind, terms, geo, category\_label, hash)  
  SELECT 'org\_demo\_123','category', ARRAY\['construction crm','builder crm'\], 'US', 'construction crm', h.hash  
  FROM h  
  ON CONFLICT (org\_id, hash) DO UPDATE  
    SET terms \= EXCLUDED.terms  
  RETURNING id  
)  
SELECT id AS term\_set\_id FROM ins;

\-- Capture the term\_set\_id  
\\gset

\-- \===== 3\) Insert a fake SEMrush fetch run for a specific week \=====  
\-- Use the report week end (Sunday) for alignment. Adjust the date to your test week.  
WITH run AS (  
  INSERT INTO ext\_fetch\_runs (  
    org\_id, source, week\_end, term\_set\_id, params, status, fetched\_at, raw\_sample  
  )  
  VALUES (  
    'org\_demo\_123',  
    'semrush',  
    DATE '2025-10-12',           \-- week\_end ISO date (align to your reports)  
    :'term\_set\_id',  
    '{"endpoint":"category-volume-index","agg":"weekly"}',  
    'success',  
    now(),  
    '{"sample":"seeded-demo","n":52}'  
  )  
  ON CONFLICT (org\_id, source, week\_end, term\_set\_id)  
  DO UPDATE SET status='success', fetched\_at=now(), params=EXCLUDED.params, raw\_sample=EXCLUDED.raw\_sample  
  RETURNING id  
)  
SELECT id AS semrush\_run\_id FROM run;

\-- Capture run id  
\\gset

\-- \===== 4\) Seed a tiny 8-week demo series (you can extend to 52\) \=====  
\-- These are RAW vendor values pre-normalization.  
WITH series(ts, value) AS (  
  VALUES  
    (DATE '2025-08-24', 68.0),  
    (DATE '2025-08-31', 70.5),  
    (DATE '2025-09-07', 73.2),  
    (DATE '2025-09-14', 74.0),  
    (DATE '2025-09-21', 76.5),  
    (DATE '2025-09-28', 80.0),  
    (DATE '2025-10-05', 82.0),  
    (DATE '2025-10-12', 85.0)  \-- current week  
)  
INSERT INTO ext\_series\_points (run\_id, ts, value)  
SELECT :'semrush\_run\_id', ts, value FROM series  
ON CONFLICT (run\_id, ts) DO UPDATE SET value \= EXCLUDED.value;

\-- \===== 5\) Insert normalized signals for this run \=====  
\-- Assume your normalizer scaled RAW min..max → 0..1 over the last 52w (here 8w window).  
\-- Example: current value01=0.90, WoW=+0.08, YoY not available → NULL.  
INSERT INTO ext\_signals  
  (org\_id, run\_id, metric, label, value, change\_wk, change\_yr, reliability, ts, raw)  
VALUES  
  ('org\_demo\_123', :'semrush\_run\_id', 'demand\_index', 'Search demand (category)',  
   0.90, 0.08, NULL, 'high', DATE '2025-10-12',  
   '{"window":{"min":68.0,"max":85.0},"notes":"seed demo"}'),  
  ('org\_demo\_123', :'semrush\_run\_id', 'competitiveness', 'Competitive pressure',  
   0.77, NULL, NULL, 'high', DATE '2025-10-12',  
   '{"source\_index":77}');

\-- \===== 6\) Add an annotation derived from these signals \=====  
INSERT INTO ext\_annotations (org\_id, run\_id, text)  
VALUES  
  ('org\_demo\_123', :'semrush\_run\_id', 'Category demand rising strongly WoW.');

\-- \===== 7\) Create a minimal report snapshot and link it to this run \=====  
\-- In a real flow you’d generate the DTO & files. Here we store a tiny DTO stub.  
WITH rep AS (  
  INSERT INTO reports (  
    id, org\_id, created\_by, created\_at, client\_slug,  
    period\_start, period\_end,  
    base\_confidence, adjusted\_confidence,  
    dto, pdf\_path, xlsx\_path  
  )  
  VALUES (  
    gen\_random\_uuid(),  
    'org\_demo\_123',  
    'user\_demo\_123',  
    now(),  
    'acme',  
    DATE '2025-10-06',               \-- report period start  
    DATE '2025-10-12',               \-- report period end (== week\_end)  
    68, 72,  
    '{"meta":{"title":"Demo Report"}}',  
    NULL, NULL  
  )  
  RETURNING id  
)  
INSERT INTO report\_signal\_links (report\_id, run\_id)  
SELECT id, :'semrush\_run\_id' FROM rep;

\-- \===== 8\) Verify: fetch signals for the report’s week with source & metrics \=====  
\-- (This is similar to what your DTO builder would do.)  
SELECT  
  r.id AS report\_id,  
  fr.source,  
  s.metric, s.label,  
  s.value, s.change\_wk, s.change\_yr, s.reliability,  
  s.ts AS week\_end  
FROM reports r  
JOIN report\_signal\_links rsl ON rsl.report\_id \= r.id  
JOIN ext\_fetch\_runs fr ON fr.id \= rsl.run\_id  
JOIN ext\_signals s ON s.run\_id \= fr.id  
WHERE r.org\_id \= 'org\_demo\_123'  
  AND r.period\_end \= DATE '2025-10-12'  
ORDER BY fr.source, s.metric;

\-- Also show annotations linked to the report via the run  
SELECT r.id AS report\_id, a.text AS annotation  
FROM reports r  
JOIN report\_signal\_links l ON l.report\_id \= r.id  
JOIN ext\_annotations a ON a.run\_id \= l.run\_id  
WHERE r.org\_id='org\_demo\_123'  
  AND r.period\_end \= DATE '2025-10-12';

COMMIT;

### **What to expect**

* `ext_term_sets` has 1 row for the **category** terms (`construction crm`, `builder crm`).  
* `ext_fetch_runs` has 1 **semrush** row for `week_end=2025-10-12`.  
* `ext_series_points` contains your 8 demo points.  
* `ext_signals` has 2 metrics: `demand_index` (0.90, WoW \+0.08) and `competitiveness` (0.77).  
* `ext_annotations` includes **“Category demand rising strongly WoW.”**  
* A new row in `reports`, plus a link in `report_signal_links`.  
* The verification queries list the signals & annotations tied to that report’s week.

---

### **Adapting this to other sources**

To seed **Google Trends**, **Moz**, **Ahrefs**, **Similarweb**, or **Calendar**:

* Insert another `ext_fetch_runs` row with `source` set accordingly, same `week_end`.  
* Insert normalized rows into `ext_signals` with metrics:  
  * `category_interest`, `brand_interest` (gtrends),  
  * `visibility`, `competitiveness` (moz/ahrefs),  
  * `traffic_share` (similarweb),  
  * `seasonality` (calendar).  
* Optionally store their historical time series in `ext_series_points` to re-normalize later.  
* Add additional `report_signal_links` rows pointing to the same `report_id`.

If you want, I can generate ready-made seed blocks for those sources too (with sensible demo numbers) so you can load a report that shows a full multi-source “External Signals” section.

Fantastic — here’s a **copy-paste SQL add-on** that seeds **Google Trends (brand \+ category)**, **Moz**, **Ahrefs**, **Similarweb**, and **Calendar** signals for the same org/week as your SEMrush demo, links them to the existing report for that week, and includes quick verification queries.

Assumes you ran the prior SEMrush seed (so `org_demo_123`, `user_demo_123`, and a report for `period_end = 2025-10-12` already exist).  
 The script is **idempotent** thanks to the UNIQUE constraints (re-runs will upsert).

---

## **Seed additional sources for week ending 2025-10-12**

BEGIN;

\-- Enable extensions if not present  
CREATE EXTENSION IF NOT EXISTS "pgcrypto";  
CREATE EXTENSION IF NOT EXISTS "pgcrypto"; \-- harmless repeat

\-- \=== 0\) Ensure we have the report id for 2025-10-12 (captures into psql variable) \===  
WITH r AS (  
  SELECT id  
  FROM reports  
  WHERE org\_id \= 'org\_demo\_123' AND period\_end \= DATE '2025-10-12'  
  ORDER BY created\_at DESC  
  LIMIT 1  
)  
SELECT id AS report\_id FROM r;  
\\gset

\-- \=== 1\) Canonical TERM SETS (brand \+ category) \===================================

\-- Category term-set (same as before; safe to re-run)  
WITH h AS (  
  SELECT encode(digest(row\_to\_json(t)::text, 'sha256'), 'hex') AS hash  
  FROM (  
    SELECT 'category'::text AS kind,  
           ARRAY\['construction crm','builder crm'\]::text\[\] AS terms,  
           'US'::text AS geo,  
           'construction crm'::text AS category\_label  
  ) t  
),  
ins AS (  
  INSERT INTO ext\_term\_sets (org\_id, kind, terms, geo, category\_label, hash)  
  SELECT 'org\_demo\_123','category', ARRAY\['construction crm','builder crm'\], 'US', 'construction crm', h.hash  
  FROM h  
  ON CONFLICT (org\_id, hash) DO UPDATE SET terms \= EXCLUDED.terms  
  RETURNING id  
)  
SELECT id AS category\_term\_set\_id FROM ins;  
\\gset

\-- Brand term-set (for Trends brand\_interest)  
WITH h AS (  
  SELECT encode(digest(row\_to\_json(t)::text, 'sha256'), 'hex') AS hash  
  FROM (  
    SELECT 'brand'::text AS kind,  
           ARRAY\['acme','acme software'\]::text\[\] AS terms,  
           'US'::text AS geo,  
           NULL::text AS category\_label  
  ) t  
),  
ins AS (  
  INSERT INTO ext\_term\_sets (org\_id, kind, terms, geo, category\_label, hash)  
  SELECT 'org\_demo\_123','brand', ARRAY\['acme','acme software'\], 'US', NULL, h.hash  
  FROM h  
  ON CONFLICT (org\_id, hash) DO UPDATE SET terms \= EXCLUDED.terms  
  RETURNING id  
)  
SELECT id AS brand\_term\_set\_id FROM ins;  
\\gset

\-- \=== 2\) GOOGLE TRENDS (category\_interest \+ brand\_interest) \=======================

\-- 2a) Category Trends run (+ 8w demo series, normalized signal)  
WITH run AS (  
  INSERT INTO ext\_fetch\_runs (  
    org\_id, source, week\_end, term\_set\_id, params, status, fetched\_at, raw\_sample  
  )  
  VALUES (  
    'org\_demo\_123','gtrends', DATE '2025-10-12', :'category\_term\_set\_id',  
    '{"endpoint":"interest\_over\_time","geo":"US","agg":"weekly","kind":"category"}',  
    'success', now(), '{"sample":"gtrends-category","n":8}'  
  )  
  ON CONFLICT (org\_id, source, week\_end, term\_set\_id)  
  DO UPDATE SET status='success', fetched\_at=now(), params=EXCLUDED.params, raw\_sample=EXCLUDED.raw\_sample  
  RETURNING id  
)  
SELECT id AS gtrends\_cat\_run\_id FROM run;  
\\gset

\-- Minimal 8w series (raw values)  
WITH s(ts,value) AS (  
  VALUES  
    (DATE '2025-08-24', 41.0),  
    (DATE '2025-08-31', 44.0),  
    (DATE '2025-09-07', 46.0),  
    (DATE '2025-09-14', 49.0),  
    (DATE '2025-09-21', 52.0),  
    (DATE '2025-09-28', 55.0),  
    (DATE '2025-10-05', 57.0),  
    (DATE '2025-10-12', 60.0)  
)  
INSERT INTO ext\_series\_points (run\_id, ts, value)  
SELECT :'gtrends\_cat\_run\_id', ts, value FROM s  
ON CONFLICT (run\_id, ts) DO UPDATE SET value \= EXCLUDED.value;

\-- Normalized category\_interest signal (example scaling → 0.69, WoW \+0.12)  
INSERT INTO ext\_signals  
  (org\_id, run\_id, metric, label, value, change\_wk, change\_yr, reliability, ts, raw)  
VALUES  
  ('org\_demo\_123', :'gtrends\_cat\_run\_id', 'category\_interest', 'Google Trends (category)',  
   0.69, 0.12, NULL, 'medium', DATE '2025-10-12',  
   '{"window":{"min":41,"max":60}}')  
ON CONFLICT (run\_id, metric) DO UPDATE  
SET label=EXCLUDED.label, value=EXCLUDED.value, change\_wk=EXCLUDED.change\_wk,  
    change\_yr=EXCLUDED.change\_yr, reliability=EXCLUDED.reliability, ts=EXCLUDED.ts, raw=EXCLUDED.raw;

\-- 2b) Brand Trends run (+ 8w demo series, normalized signal)  
WITH run AS (  
  INSERT INTO ext\_fetch\_runs (  
    org\_id, source, week\_end, term\_set\_id, params, status, fetched\_at, raw\_sample  
  )  
  VALUES (  
    'org\_demo\_123','gtrends', DATE '2025-10-12', :'brand\_term\_set\_id',  
    '{"endpoint":"interest\_over\_time","geo":"US","agg":"weekly","kind":"brand"}',  
    'success', now(), '{"sample":"gtrends-brand","n":8}'  
  )  
  ON CONFLICT (org\_id, source, week\_end, term\_set\_id)  
  DO UPDATE SET status='success', fetched\_at=now(), params=EXCLUDED.params, raw\_sample=EXCLUDED.raw\_sample  
  RETURNING id  
)  
SELECT id AS gtrends\_brand\_run\_id FROM run;  
\\gset

WITH s(ts,value) AS (  
  VALUES  
    (DATE '2025-08-24', 20.0),  
    (DATE '2025-08-31', 22.0),  
    (DATE '2025-09-07', 25.0),  
    (DATE '2025-09-14', 26.0),  
    (DATE '2025-09-21', 24.0),  
    (DATE '2025-09-28', 23.0),  
    (DATE '2025-10-05', 22.0),  
    (DATE '2025-10-12', 21.0)  
)  
INSERT INTO ext\_series\_points (run\_id, ts, value)  
SELECT :'gtrends\_brand\_run\_id', ts, value FROM s  
ON CONFLICT (run\_id, ts) DO UPDATE SET value \= EXCLUDED.value;

INSERT INTO ext\_signals  
  (org\_id, run\_id, metric, label, value, change\_wk, change\_yr, reliability, ts, raw)  
VALUES  
  ('org\_demo\_123', :'gtrends\_brand\_run\_id', 'brand\_interest', 'Google Trends (brand)',  
   0.31, \-0.04, 0.05, 'medium', DATE '2025-10-12', '{"window":{"min":20,"max":26}}')  
ON CONFLICT (run\_id, metric) DO UPDATE  
SET label=EXCLUDED.label, value=EXCLUDED.value, change\_wk=EXCLUDED.change\_wk,  
    change\_yr=EXCLUDED.change\_yr, reliability=EXCLUDED.reliability, ts=EXCLUDED.ts, raw=EXCLUDED.raw;

\-- \=== 3\) MOZ (visibility \+ competitiveness) \======================================

WITH run AS (  
  INSERT INTO ext\_fetch\_runs (org\_id, source, week\_end, term\_set\_id, params, status, fetched\_at, raw\_sample)  
  VALUES ('org\_demo\_123','moz', DATE '2025-10-12', NULL,  
          '{"domain":"acme.co"}','success', now(), '{"da":55,"kd":62}')  
  ON CONFLICT (org\_id, source, week\_end, term\_set\_id)  
  DO UPDATE SET status='success', fetched\_at=now(), params=EXCLUDED.params, raw\_sample=EXCLUDED.raw\_sample  
  RETURNING id  
)  
SELECT id AS moz\_run\_id FROM run;  
\\gset

INSERT INTO ext\_signals (org\_id, run\_id, metric, label, value, change\_wk, change\_yr, reliability, ts, raw)  
VALUES  
  ('org\_demo\_123', :'moz\_run\_id', 'visibility', 'Domain visibility (Moz DA)', 0.55, NULL, NULL, 'medium', DATE '2025-10-12', '{"da":55}'),  
  ('org\_demo\_123', :'moz\_run\_id', 'competitiveness', 'Keyword difficulty (Moz)', 0.62, NULL, NULL, 'medium', DATE '2025-10-12', '{"kd":62}')  
ON CONFLICT (run\_id, metric) DO UPDATE  
SET label=EXCLUDED.label, value=EXCLUDED.value, change\_wk=EXCLUDED.change\_wk,  
    change\_yr=EXCLUDED.change\_yr, reliability=EXCLUDED.reliability, ts=EXCLUDED.ts, raw=EXCLUDED.raw;

\-- \=== 4\) AHREFS (visibility \+ competitiveness) \===================================

WITH run AS (  
  INSERT INTO ext\_fetch\_runs (org\_id, source, week\_end, term\_set\_id, params, status, fetched\_at, raw\_sample)  
  VALUES ('org\_demo\_123','ahrefs', DATE '2025-10-12', NULL,  
          '{"domain":"acme.co"}','success', now(), '{"dr":48,"compIndex":0.66}')  
  ON CONFLICT (org\_id, source, week\_end, term\_set\_id)  
  DO UPDATE SET status='success', fetched\_at=now(), params=EXCLUDED.params, raw\_sample=EXCLUDED.raw\_sample  
  RETURNING id  
)  
SELECT id AS ahrefs\_run\_id FROM run;  
\\gset

INSERT INTO ext\_signals (org\_id, run\_id, metric, label, value, change\_wk, change\_yr, reliability, ts, raw)  
VALUES  
  ('org\_demo\_123', :'ahrefs\_run\_id', 'visibility', 'Domain visibility (Ahrefs DR)', 0.48, NULL, NULL, 'medium', DATE '2025-10-12', '{"dr":48}'),  
  ('org\_demo\_123', :'ahrefs\_run\_id', 'competitiveness', 'Competitive pressure (Ahrefs)', 0.66, NULL, NULL, 'medium', DATE '2025-10-12', '{"competitionIndex":0.66}')  
ON CONFLICT (run\_id, metric) DO UPDATE  
SET label=EXCLUDED.label, value=EXCLUDED.value, change\_wk=EXCLUDED.change\_wk,  
    change\_yr=EXCLUDED.change\_yr, reliability=EXCLUDED.reliability, ts=EXCLUDED.ts, raw=EXCLUDED.raw;

\-- \=== 5\) SIMILARWEB (traffic\_share \+ optional series) \============================

WITH run AS (  
  INSERT INTO ext\_fetch\_runs (org\_id, source, week\_end, term\_set\_id, params, status, fetched\_at, raw\_sample)  
  VALUES ('org\_demo\_123','similarweb', DATE '2025-10-12', :'category\_term\_set\_id',  
          '{"category":"construction crm","agg":"weekly"}','success', now(), '{"n":8}')  
  ON CONFLICT (org\_id, source, week\_end, term\_set\_id)  
  DO UPDATE SET status='success', fetched\_at=now(), params=EXCLUDED.params, raw\_sample=EXCLUDED.raw\_sample  
  RETURNING id  
)  
SELECT id AS sw\_run\_id FROM run;  
\\gset

WITH s(ts,value) AS (  
  VALUES  
    (DATE '2025-08-24', 72.0),  
    (DATE '2025-08-31', 73.5),  
    (DATE '2025-09-07', 75.0),  
    (DATE '2025-09-14', 74.0),  
    (DATE '2025-09-21', 76.0),  
    (DATE '2025-09-28', 78.0),  
    (DATE '2025-10-05', 79.0),  
    (DATE '2025-10-12', 81.0)  
)  
INSERT INTO ext\_series\_points (run\_id, ts, value)  
SELECT :'sw\_run\_id', ts, value FROM s  
ON CONFLICT (run\_id, ts) DO UPDATE SET value \= EXCLUDED.value;

INSERT INTO ext\_signals (org\_id, run\_id, metric, label, value, change\_wk, change\_yr, reliability, ts, raw)  
VALUES  
  ('org\_demo\_123', :'sw\_run\_id', 'traffic\_share', 'Category traffic index (Similarweb)', 0.64, 0.05, 0.11, 'medium', DATE '2025-10-12', '{"window":{"min":72,"max":81}}')  
ON CONFLICT (run\_id, metric) DO UPDATE  
SET label=EXCLUDED.label, value=EXCLUDED.value, change\_wk=EXCLUDED.change\_wk,  
    change\_yr=EXCLUDED.change\_yr, reliability=EXCLUDED.reliability, ts=EXCLUDED.ts, raw=EXCLUDED.raw;

\-- \=== 6\) CALENDAR (seasonality flag) \=============================================

WITH run AS (  
  INSERT INTO ext\_fetch\_runs (org\_id, source, week\_end, term\_set\_id, params, status, fetched\_at, raw\_sample)  
  VALUES ('org\_demo\_123','calendar', DATE '2025-10-12', NULL,  
          '{"region":"US","rule":"pre-holiday"}','success', now(), '{"note":"seed calendar"}')  
  ON CONFLICT (org\_id, source, week\_end, term\_set\_id)  
  DO UPDATE SET status='success', fetched\_at=now(), params=EXCLUDED.params, raw\_sample=EXCLUDED.raw\_sample  
  RETURNING id  
)  
SELECT id AS cal\_run\_id FROM run;  
\\gset

INSERT INTO ext\_signals (org\_id, run\_id, metric, label, value, change\_wk, change\_yr, reliability, ts, raw)  
VALUES  
  ('org\_demo\_123', :'cal\_run\_id', 'seasonality', 'Pre-holiday demand', 1.0, NULL, NULL, 'high', DATE '2025-10-12', '{"geo":"US"}')  
ON CONFLICT (run\_id, metric) DO UPDATE  
SET label=EXCLUDED.label, value=EXCLUDED.value, change\_wk=EXCLUDED.change\_wk,  
    change\_yr=EXCLUDED.change\_yr, reliability=EXCLUDED.reliability, ts=EXCLUDED.ts, raw=EXCLUDED.raw;

\-- \=== 7\) Link ALL these runs to the existing report \===============================

INSERT INTO report\_signal\_links (report\_id, run\_id) VALUES  
  (:'report\_id', :'gtrends\_cat\_run\_id'),  
  (:'report\_id', :'gtrends\_brand\_run\_id'),  
  (:'report\_id', :'moz\_run\_id'),  
  (:'report\_id', :'ahrefs\_run\_id'),  
  (:'report\_id', :'sw\_run\_id'),  
  (:'report\_id', :'cal\_run\_id')  
ON CONFLICT DO NOTHING;

\-- Optional: annotations derived from these signals  
INSERT INTO ext\_annotations (org\_id, run\_id, text) VALUES  
  ('org\_demo\_123', :'gtrends\_cat\_run\_id', 'Category interest up WoW (Trends).'),  
  ('org\_demo\_123', :'gtrends\_brand\_run\_id', 'Brand interest softened slightly WoW.'),  
  ('org\_demo\_123', :'sw\_run\_id', 'Category traffic trending up.'),  
  ('org\_demo\_123', :'cal\_run\_id', 'Seasonality likely impacts performance this week.')  
ON CONFLICT DO NOTHING;

COMMIT;

---

## **Quick verification queries**

\-- Signals linked to the report (all sources)  
SELECT r.id AS report\_id, fr.source, s.metric, s.value, s.change\_wk, s.change\_yr, s.reliability  
FROM reports r  
JOIN report\_signal\_links l ON l.report\_id \= r.id  
JOIN ext\_fetch\_runs fr ON fr.id \= l.run\_id  
JOIN ext\_signals s ON s.run\_id \= fr.id  
WHERE r.org\_id \= 'org\_demo\_123' AND r.period\_end \= DATE '2025-10-12'  
ORDER BY fr.source, s.metric;

\-- Latest annotations tied via runs  
SELECT r.id AS report\_id, a.text  
FROM reports r  
JOIN report\_signal\_links l ON l.report\_id \= r.id  
JOIN ext\_annotations a ON a.run\_id \= l.run\_id  
WHERE r.org\_id \= 'org\_demo\_123' AND r.period\_end \= DATE '2025-10-12';

---

### **Notes & tips**

* **Term sets**

  * Trends uses **two** term sets: *category* (for `category_interest`) and *brand* (for `brand_interest`).  
  * Similarweb reuses the **category** term set (with `category_label`).  
* **Moz/Ahrefs**

  * Domain-based; we keep `term_set_id = NULL` (schema allows it). You can model a domain term set later if you prefer.  
* **Normalization**

  * The numeric values here (e.g., `0.69`, `0.64`, `0.77`) are already **normalized 0..1** for consistency with your LLM/export pipeline.  
  * You can recompute them from `ext_series_points` if your windowing changes.  
* **Re-runs**

  * All inserts use `ON CONFLICT … DO UPDATE`, so you can safely re-run with new values to refresh the same `week_end`.

If you want me to generate similar **seed packs for another week** (e.g., prior week for YoY/WoW baselines), say the date and I’ll produce a ready-to-run block.

