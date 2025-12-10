Add a **Postgres** backend that’s **Clerk-aware** (user/org), ingests CSVs idempotently, stores facts & dimensions with proper keys, tracks forecasts vs. actuals, and generates immutable report snapshots.

---

# **BenchBot — Postgres Data Layer & Ingestion/Forecasting/Reporting**

## **0\) Goals**

* Scope all data by **orgId** (Clerk organization) and **createdBy** (Clerk user).  
* **Idempotent CSV ingestion**: only insert new/changed rows; keep append-only facts for time comparisons.  
* Store **forecast runs** \+ **series points**; backfill **actuals vs forecast**; auto-adjust confidence (ties to your Spec \#2).  
* Persist **report snapshots** (JSON \+ file paths) for reproducible downloads.

---

## **1\) Architecture**

**Flow**

1. Upload CSV → `csv_uploads` (metadata) \+ `csv_rows_staging` (raw rows).  
2. ETL merge: stage → normalize → upsert **dimensions** → append **facts\_daily** (dedupe key).  
3. Kick a **forecast\_run** for the updated date range; store **forecast\_series\_points**.  
4. When enough days pass, compute **forecast\_accuracy\_samples** against **facts\_daily**.  
5. Create **report** snapshot referencing the run(s).

**Multitenancy**

* Every table carries `org_id` (Clerk org id). All queries must filter by `org_id`.

---

## **2\) Core Schema (SQL)**

Names/columns map to typical ad metrics; adjust as needed. All timestamps are UTC.

\-- Organizations are mirrored from Clerk; store minimal info.  
CREATE TABLE orgs (  
  org\_id TEXT PRIMARY KEY,          \-- Clerk orgId  
  slug TEXT UNIQUE,  
  name TEXT,  
  created\_at TIMESTAMPTZ DEFAULT now()  
);

\-- (Optional) App-scoped user profile, keyed by Clerk userId.  
CREATE TABLE user\_profiles (  
  user\_id TEXT PRIMARY KEY,         \-- Clerk userId  
  email TEXT,  
  name TEXT,  
  created\_at TIMESTAMPTZ DEFAULT now()  
);

\-- Membership mirror (optional if using Clerk APIs directly).  
CREATE TABLE memberships (  
  org\_id TEXT NOT NULL REFERENCES orgs(org\_id) ON DELETE CASCADE,  
  user\_id TEXT NOT NULL REFERENCES user\_profiles(user\_id) ON DELETE CASCADE,  
  role TEXT NOT NULL CHECK (role IN ('OWNER','ADMIN','ANALYST','VIEWER','CLIENT')),  
  PRIMARY KEY (org\_id, user\_id)  
);

\-- Upload metadata  
CREATE TABLE csv\_uploads (  
  id UUID PRIMARY KEY DEFAULT gen\_random\_uuid(),  
  org\_id TEXT NOT NULL REFERENCES orgs(org\_id) ON DELETE CASCADE,  
  user\_id TEXT NOT NULL REFERENCES user\_profiles(user\_id),  
  source TEXT NOT NULL,                         \-- e.g., 'manual\_csv', 'ga\_export'  
  filename TEXT NOT NULL,  
  bytes INTEGER NOT NULL,  
  header\_hash TEXT NOT NULL,                    \-- sha256(header row)  
  row\_count INTEGER NOT NULL,  
  uploaded\_at TIMESTAMPTZ DEFAULT now()  
);

\-- Raw rows for audit (optional but great for traceability)  
CREATE TABLE csv\_rows\_staging (  
  id BIGSERIAL PRIMARY KEY,  
  upload\_id UUID NOT NULL REFERENCES csv\_uploads(id) ON DELETE CASCADE,  
  row\_index INTEGER NOT NULL,  
  row\_hash TEXT NOT NULL,                       \-- sha256(canonicalized row)  
  data JSONB NOT NULL                           \-- raw columns  
);  
CREATE INDEX ON csv\_rows\_staging(upload\_id);  
CREATE UNIQUE INDEX uniq\_csv\_row ON csv\_rows\_staging(upload\_id, row\_hash);

\-- Dimension: ad account (per platform)  
CREATE TABLE dim\_accounts (  
  id BIGSERIAL PRIMARY KEY,  
  org\_id TEXT NOT NULL REFERENCES orgs(org\_id) ON DELETE CASCADE,  
  platform TEXT NOT NULL,                       \-- 'google','meta','linkedin',...  
  external\_account\_id TEXT NOT NULL,  
  account\_name TEXT,  
  created\_at TIMESTAMPTZ DEFAULT now(),  
  UNIQUE (org\_id, platform, external\_account\_id)  
);

\-- Dimension: campaign  
CREATE TABLE dim\_campaigns (  
  id BIGSERIAL PRIMARY KEY,  
  org\_id TEXT NOT NULL REFERENCES orgs(org\_id) ON DELETE CASCADE,  
  account\_id BIGINT NOT NULL REFERENCES dim\_accounts(id) ON DELETE RESTRICT,  
  external\_campaign\_id TEXT NOT NULL,  
  campaign\_name TEXT,  
  channel TEXT,                                 \-- 'search','display','social',...  
  created\_at TIMESTAMPTZ DEFAULT now(),  
  UNIQUE (org\_id, account\_id, external\_campaign\_id)  
);

\-- FACT: daily metrics (append-only, deduped by natural key)  
CREATE TABLE facts\_daily (  
  id BIGSERIAL PRIMARY KEY,  
  org\_id TEXT NOT NULL REFERENCES orgs(org\_id) ON DELETE CASCADE,  
  account\_id BIGINT NOT NULL REFERENCES dim\_accounts(id) ON DELETE RESTRICT,  
  campaign\_id BIGINT NOT NULL REFERENCES dim\_campaigns(id) ON DELETE RESTRICT,  
  day DATE NOT NULL,  
  \-- metrics  
  spend NUMERIC(18,4) NOT NULL DEFAULT 0,  
  impressions BIGINT NOT NULL DEFAULT 0,  
  clicks BIGINT NOT NULL DEFAULT 0,  
  leads BIGINT NOT NULL DEFAULT 0,  
  conversions BIGINT NOT NULL DEFAULT 0,  
  revenue NUMERIC(18,4),  
  \-- provenance  
  source TEXT NOT NULL,                          \-- 'manual\_csv'  
  upload\_id UUID NOT NULL REFERENCES csv\_uploads(id) ON DELETE SET NULL,  
  ingested\_at TIMESTAMPTZ DEFAULT now(),  
  \-- dedupe natural key:  
  UNIQUE (org\_id, account\_id, campaign\_id, day, source)  
);  
CREATE INDEX facts\_daily\_org\_day ON facts\_daily(org\_id, day);  
\-- For large tables consider BRIN on day:  
\-- CREATE INDEX facts\_daily\_day\_brin ON facts\_daily USING BRIN(day);

\-- Forecast run metadata (one per metric/horizon per launch)  
CREATE TABLE forecast\_runs (  
  id UUID PRIMARY KEY DEFAULT gen\_random\_uuid(),  
  org\_id TEXT NOT NULL REFERENCES orgs(org\_id) ON DELETE CASCADE,  
  metric TEXT NOT NULL,                           \-- 'leads','conversions','spend','cvr','cpl'  
  horizon\_days INT NOT NULL CHECK (horizon\_days IN (7,14,28,30)),  
  issued\_at TIMESTAMPTZ NOT NULL,                 \-- when the forecast was generated  
  target\_start DATE NOT NULL,  
  target\_end DATE NOT NULL,  
  lookback\_start DATE NOT NULL,  
  lookback\_end DATE NOT NULL,  
  model\_version TEXT NOT NULL,  
  params JSONB,                                    \-- smoothing, priors, etc.  
  created\_by TEXT REFERENCES user\_profiles(user\_id),  
  created\_at TIMESTAMPTZ DEFAULT now(),  
  UNIQUE (org\_id, metric, issued\_at, target\_start, target\_end)  
);

\-- Forecast points (daily quantiles)  
CREATE TABLE forecast\_series\_points (  
  id BIGSERIAL PRIMARY KEY,  
  run\_id UUID NOT NULL REFERENCES forecast\_runs(id) ON DELETE CASCADE,  
  day DATE NOT NULL,  
  p10 NUMERIC(18,6),  
  p50 NUMERIC(18,6),  
  p90 NUMERIC(18,6),  
  created\_at TIMESTAMPTZ DEFAULT now(),  
  UNIQUE (run\_id, day)  
);  
CREATE INDEX ON forecast\_series\_points(run\_id, day);

\-- Accuracy samples computed later (Spec \#2)  
CREATE TABLE forecast\_accuracy\_samples (  
  id UUID PRIMARY KEY DEFAULT gen\_random\_uuid(),  
  org\_id TEXT NOT NULL REFERENCES orgs(org\_id) ON DELETE CASCADE,  
  run\_id UUID NOT NULL REFERENCES forecast\_runs(id) ON DELETE CASCADE,  
  metric TEXT NOT NULL,  
  horizon\_days INT NOT NULL,  
  issued\_at TIMESTAMPTZ NOT NULL,  
  target\_start DATE NOT NULL,  
  target\_end DATE NOT NULL,  
  status TEXT NOT NULL CHECK (status IN ('pending','partial','complete')) DEFAULT 'pending',  
  mape NUMERIC(12,6),  
  smape NUMERIC(12,6),  
  pinball\_p10 NUMERIC(12,6),  
  pinball\_p50 NUMERIC(12,6),  
  pinball\_p90 NUMERIC(12,6),  
  interval\_coverage NUMERIC(6,4),                \-- 0..1  
  actual\_days INT,  
  computed\_at TIMESTAMPTZ,  
  UNIQUE (org\_id, run\_id)  
);

\-- Immutable report snapshots  
CREATE TABLE reports (  
  id UUID PRIMARY KEY DEFAULT gen\_random\_uuid(),  
  org\_id TEXT NOT NULL REFERENCES orgs(org\_id) ON DELETE CASCADE,  
  created\_by TEXT REFERENCES user\_profiles(user\_id),  
  created\_at TIMESTAMPTZ DEFAULT now(),  
  client\_slug TEXT,  
  period\_start DATE NOT NULL,  
  period\_end DATE NOT NULL,  
  base\_confidence INT,                            \-- pre-adjust  
  adjusted\_confidence INT,                        \-- post accuracy/reliability  
  dto JSONB NOT NULL,                             \-- full renderable payload  
  pdf\_path TEXT,                                  \-- s3/vercel-blob path  
  xlsx\_path TEXT                                   \-- multi-tab export path  
);  
CREATE INDEX reports\_org\_created ON reports(org\_id, created\_at DESC);

**Why append-only `facts_daily`?**  
 You get natural time comparisons, auditability, and the ability to re-run forecasts with different lookbacks. The `UNIQUE (org_id, account_id, campaign_id, day, source)` prevents duplicates from re-uploads.

---

## **3\) Prisma Model (optional, mirrors SQL)**

If you use Prisma, here’s a faithful subset you can paste into `schema.prisma` (omit if you stick to raw SQL/migrations):

model Org {  
  org\_id    String  @id  
  slug      String? @unique  
  name      String?  
  created\_at DateTime @default(now())  
  // relations...  
}

model UserProfile {  
  user\_id   String @id  
  email     String?  
  name      String?  
  created\_at DateTime @default(now())  
}

model CsvUpload {  
  id           String   @id @default(uuid())  
  org\_id       String  
  user\_id      String  
  source       String  
  filename     String  
  bytes        Int  
  header\_hash  String  
  row\_count    Int  
  uploaded\_at  DateTime @default(now())  
  Org          Org      @relation(fields: \[org\_id\], references: \[org\_id\], onDelete: Cascade)  
  UserProfile  UserProfile @relation(fields: \[user\_id\], references: \[user\_id\])  
  Facts        FactsDaily\[\]  
}

model DimAccount {  
  id                 BigInt  @id @default(autoincrement())  
  org\_id             String  
  platform           String  
  external\_account\_id String  
  account\_name       String?  
  created\_at         DateTime @default(now())  
  Org                Org     @relation(fields: \[org\_id\], references: \[org\_id\], onDelete: Cascade)  
  @@unique(\[org\_id, platform, external\_account\_id\])  
}

model DimCampaign {  
  id                   BigInt @id @default(autoincrement())  
  org\_id               String  
  account\_id           BigInt  
  external\_campaign\_id String  
  campaign\_name        String?  
  channel              String?  
  created\_at           DateTime @default(now())  
  Org                  Org      @relation(fields: \[org\_id\], references: \[org\_id\], onDelete: Cascade)  
  Account              DimAccount @relation(fields: \[account\_id\], references: \[id\])  
  @@unique(\[org\_id, account\_id, external\_campaign\_id\])  
}

model FactsDaily {  
  id          BigInt @id @default(autoincrement())  
  org\_id      String  
  account\_id  BigInt  
  campaign\_id BigInt  
  day         DateTime  
  spend       Decimal @default(0)  
  impressions BigInt  @default(0)  
  clicks      BigInt  @default(0)  
  leads       BigInt  @default(0)  
  conversions BigInt  @default(0)  
  revenue     Decimal?  
  source      String  
  upload\_id   String?  
  ingested\_at DateTime @default(now())  
  Org         Org       @relation(fields: \[org\_id\], references: \[org\_id\], onDelete: Cascade)  
  Account     DimAccount @relation(fields: \[account\_id\], references: \[id\])  
  Campaign    DimCampaign @relation(fields: \[campaign\_id\], references: \[id\])  
  Upload      CsvUpload? @relation(fields: \[upload\_id\], references: \[id\])  
  @@unique(\[org\_id, account\_id, campaign\_id, day, source\])  
  @@index(\[org\_id, day\])  
}

model ForecastRun {  
  id            String  @id @default(uuid())  
  org\_id        String  
  metric        String  
  horizon\_days  Int  
  issued\_at     DateTime  
  target\_start  DateTime  
  target\_end    DateTime  
  lookback\_start DateTime  
  lookback\_end  DateTime  
  model\_version String  
  params        Json?  
  created\_by    String?  
  created\_at    DateTime @default(now())  
  Org           Org @relation(fields: \[org\_id\], references: \[org\_id\], onDelete: Cascade)  
  Points        ForecastPoint\[\]  
  @@unique(\[org\_id, metric, issued\_at, target\_start, target\_end\])  
}

model ForecastPoint {  
  id     BigInt  @id @default(autoincrement())  
  run\_id String  
  day    DateTime  
  p10    Decimal?  
  p50    Decimal?  
  p90    Decimal?  
  created\_at DateTime @default(now())  
  Run    ForecastRun @relation(fields: \[run\_id\], references: \[id\], onDelete: Cascade)  
  @@unique(\[run\_id, day\])  
  @@index(\[run\_id, day\])  
}

model ForecastAccuracy {  
  id                String  @id @default(uuid())  
  org\_id            String  
  run\_id            String  
  metric            String  
  horizon\_days      Int  
  issued\_at         DateTime  
  target\_start      DateTime  
  target\_end        DateTime  
  status            String   @default("pending")  
  mape              Decimal?  
  smape             Decimal?  
  pinball\_p10       Decimal?  
  pinball\_p50       Decimal?  
  pinball\_p90       Decimal?  
  interval\_coverage Decimal?  
  actual\_days       Int?  
  computed\_at       DateTime?  
  Org               Org         @relation(fields: \[org\_id\], references: \[org\_id\], onDelete: Cascade)  
  Run               ForecastRun @relation(fields: \[run\_id\], references: \[id\], onDelete: Cascade)  
  @@unique(\[org\_id, run\_id\])  
}

model Report {  
  id                  String  @id @default(uuid())  
  org\_id              String  
  created\_by          String?  
  created\_at          DateTime @default(now())  
  client\_slug         String?  
  period\_start        DateTime  
  period\_end          DateTime  
  base\_confidence     Int?  
  adjusted\_confidence Int?  
  dto                 Json  
  pdf\_path            String?  
  xlsx\_path           String?  
  Org                 Org @relation(fields: \[org\_id\], references: \[org\_id\], onDelete: Cascade)  
  @@index(\[org\_id, created\_at\])  
}

---

## **4\) Ingestion (CSV) — Idempotent Merge**

**Assumptions:** CSV has columns like: `platform, external_account_id, account_name, external_campaign_id, campaign_name, channel, date, spend, impressions, clicks, leads, conversions, revenue`.

**Steps**

1. Save `csv_uploads` row (compute `header_hash`).  
2. Stream rows into `csv_rows_staging` with `row_hash = sha256(canonicalJson(row))`.  
3. **Upsert dimensions** per row:  
   * `dim_accounts` on `(org_id, platform, external_account_id)`  
   * `dim_campaigns` on `(org_id, account_id, external_campaign_id)`  
4. Build **facts\_daily** row:  
   * Natural key: `(org_id, account_id, campaign_id, day, source)`

Use **UPSERT**:  
 INSERT INTO facts\_daily (...)  
VALUES (...)  
ON CONFLICT (org\_id, account\_id, campaign\_id, day, source)  
DO UPDATE SET  
  spend \= EXCLUDED.spend, impressions \= EXCLUDED.impressions,  
  clicks \= EXCLUDED.clicks, leads \= EXCLUDED.leads,  
  conversions \= EXCLUDED.conversions, revenue \= EXCLUDED.revenue,  
  upload\_id \= EXCLUDED.upload\_id, ingested\_at \= now();

*   
  * This ensures **changed values** overwrite prior ingestions; history remains daily-granular.

**Idempotency key**

* `(upload_id, row_hash)` prevents double-inserting the same row into staging.  
* Facts dedupe key prevents duplicates from multiple uploads of the same day+campaign.

---

## **5\) Forecasting Pipeline**

**Trigger:** after ingestion, compute affected date range (min/max `day` from new/updated facts). Launch runs per metric/horizon.

* Insert **forecast\_runs** with:  
  * `metric` in `('leads','conversions','spend','cvr','cpl')`  
  * `lookback_start/end` (e.g., last 180–365 days available)  
  * `target_start/end` (next 7/14/28 days)  
  * `model_version` (e.g., `'v1.3'`)  
  * `params` (JSON of smoothing/priors).  
* Insert daily **forecast\_series\_points** for each day with `p10/p50/p90`.

**Backfill accuracy (cron daily)**

* For any run where `today >= target_end`, join **facts\_daily** sums to actuals and compute **MAPE, sMAPE, pinball, interval\_coverage**; store in **forecast\_accuracy\_samples** and mark `status='complete'`.

---

## **6\) Report Generation**

* When user requests a report (or on schedule):  
  * Query **facts\_daily** within `[period_start, period_end]`, aggregated by campaign/channel/etc.  
  * Pull the **latest forecast\_run(s)** overlapping the period (and their accuracy summaries).  
  * Compute **reliability warnings** (Spec \#1) and **auto-confidence** (Spec \#2).  
  * Build the full **DTO** (including external signals if enabled).  
  * Insert **reports** row with `dto` and file paths after generating PDF/XLSX.

---

## **7\) Example Queries**

**A) Aggregated KPI block**

SELECT  
  SUM(spend)        AS spend,  
  SUM(impressions)  AS impressions,  
  SUM(clicks)       AS clicks,  
  SUM(leads)        AS leads,  
  SUM(conversions)  AS conversions  
FROM facts\_daily  
WHERE org\_id \= $1  
  AND day BETWEEN $2 AND $3;

**B) Actuals vs Forecast (for accuracy)**

WITH f AS (  
  SELECT day, p50, p10, p90  
  FROM forecast\_series\_points  
  WHERE run\_id \= $1  
),  
a AS (  
  SELECT day, SUM(leads) AS actual  
  FROM facts\_daily  
  WHERE org\_id \= $2  
    AND day BETWEEN $3 AND $4  
  GROUP BY day  
)  
SELECT f.day, f.p10, f.p50, f.p90, a.actual  
FROM f LEFT JOIN a USING(day)  
ORDER BY f.day;

**C) Latest report list**

SELECT id, created\_at, client\_slug, period\_start, period\_end, adjusted\_confidence  
FROM reports  
WHERE org\_id \= $1  
ORDER BY created\_at DESC  
LIMIT 20;

---

## **8\) Indices & Performance**

* `facts_daily(org_id, day)` → filter by org/date fast.  
* `facts_daily UNIQUE(org_id, account_id, campaign_id, day, source)` → dedupe.  
* Consider **BRIN on day** for very large facts.  
* Partitioning by month is optional; start with BRIN \+ VACUUM; revisit if rows exceed \~50–100M.

---

## **9\) API Endpoints (server)**

* `POST /api/uploads/csv` → returns `upload_id`. (You already have this.)  
* `POST /api/ingest/:upload_id/commit` → kicks normalization \+ merge, returns affected date range.  
* `POST /api/forecast/run` (internal) → create runs for metrics/horizons & store series.  
* `POST /api/reports/create` → builds DTO, writes PDF/XLSX, stores in `reports`, returns `report_id`.  
* `GET /api/reports/:id` → returns DTO (auth/org guard).  
* `GET /api/reports/:id/download.pdf` / `.xlsx` → stream file (auth/org guard).

All must **require Clerk session** and **orgId**; validate `records.org_id == auth.orgId`.

---

## **10\) Migrations & Rollout**

1. Create schema/migrations (SQL or Prisma).  
2. Backfill `orgs` and `user_profiles` from Clerk at first use (lazy insert on login).  
3. Deploy ingestion service:  
   * Stage → Merge (UPSERT)  
   * Log how many rows inserted vs. updated (telemetry).  
4. Wire forecast runners (can be API-triggered for now).  
5. Gate reports behind auth; store outputs in Vercel Blob/S3: `/{orgId}/reports/{reportId}.pdf`.

---

## **11\) Telemetry & Alerts**

* `ingest.completed`: `{orgId, uploadId, inserted, updated, period_start, period_end}`  
* `forecast.run`: `{orgId, runId, metric, horizon, lookback_days}`  
* `accuracy.completed`: `{orgId, runId, mape, coverage}`  
* Alert if accuracy fails or ingestion updates 0 rows unexpectedly.

---

## **12\) QA Checklist**

* Re-uploading the **same** CSV produces **0 new facts** (idempotent).  
* Changing a row (e.g., spend) **updates** the same `(org, account, campaign, day, source)` fact.  
* Forecast runs exist for each metric/horizon; accuracy backfills after period ends.  
* New report contains updated DTO and references the correct forecast runs.  
* All API/queries scoped by `org_id`; cross-org access is impossible.

---

## **13\) “Gotchas” & Guardrails**

* **Timezones**: store all dates as **UTC date** (no time component) to avoid off-by-one.  
* **Decimals**: use `NUMERIC(18,4)` for money; do not use float for currency.  
* **Zero-lead handling**: do not compute CPL/CVR when denominator=0 (Spec \#3).  
* **Soft-delete**: never delete facts; always update via UPSERT so history remains clean.  
* **Model versioning**: always set `model_version` in `forecast_runs`.

---

If you want, I can also give you:

* a **minimal SQL function** to merge one staged row into facts (for use in a batched `INSERT…SELECT`), and  
* a **TypeScript ingest script** (Knex/Prisma) that performs the stage → upsert pipeline with proper transactions.

Awesome — here are the two things you asked for:

* a **single SQL function** that merges one CSV upload from `csv_rows_staging` into dimensions \+ facts (idempotent, counts inserts vs updates, returns affected date range), and  
* a **TypeScript ingest script** that calls that function in a transaction (shown in **Prisma** flavor, with a tiny `pg` variant if you’re not using Prisma yet).

---

# **1\) Postgres merge function (set-based, fast, idempotent)**

Assumes your staging rows use these JSON keys (adjust casts if yours differ):  
 `platform, external_account_id, account_name, external_campaign_id, campaign_name, channel, date, spend, impressions, clicks, leads, conversions, revenue, source`.

\-- One-shot, set-based merge for a single upload.  
\-- Inserts/updates dim\_accounts, dim\_campaigns, and facts\_daily from csv\_rows\_staging.  
\-- Returns: inserted\_count, updated\_count, period\_start, period\_end for this upload.

CREATE OR REPLACE FUNCTION merge\_upload(\_org\_id TEXT, \_upload\_id UUID)  
RETURNS TABLE(inserted\_count INT, updated\_count INT, period\_start DATE, period\_end DATE)  
LANGUAGE plpgsql  
AS $$  
DECLARE  
BEGIN  
  \-- Upsert accounts from distinct rows in this upload  
  WITH acct\_src AS (  
    SELECT DISTINCT  
      \_org\_id               AS org\_id,  
      (r.data-\>\>'platform')               AS platform,  
      (r.data-\>\>'external\_account\_id')    AS external\_account\_id,  
      NULLIF(r.data-\>\>'account\_name','')  AS account\_name  
    FROM csv\_rows\_staging r  
    WHERE r.upload\_id \= \_upload\_id  
  ),  
  acct\_up AS (  
    INSERT INTO dim\_accounts (org\_id, platform, external\_account\_id, account\_name)  
    SELECT org\_id, platform, external\_account\_id, account\_name  
    FROM acct\_src  
    ON CONFLICT (org\_id, platform, external\_account\_id)  
    DO UPDATE SET account\_name \= EXCLUDED.account\_name  
    RETURNING id, org\_id, platform, external\_account\_id  
  ),  
  \-- Make sure we can join to existing accounts as well  
  acct\_all AS (  
    SELECT a.id, a.org\_id, a.platform, a.external\_account\_id  
    FROM dim\_accounts a  
    WHERE a.org\_id \= \_org\_id  
  ),  
  camp\_src AS (  
    SELECT DISTINCT  
      \_org\_id AS org\_id,  
      (r.data-\>\>'platform')                    AS platform,  
      (r.data-\>\>'external\_account\_id')         AS external\_account\_id,  
      (r.data-\>\>'external\_campaign\_id')        AS external\_campaign\_id,  
      NULLIF(r.data-\>\>'campaign\_name','')      AS campaign\_name,  
      NULLIF(r.data-\>\>'channel','')            AS channel  
    FROM csv\_rows\_staging r  
    WHERE r.upload\_id \= \_upload\_id  
  ),  
  camp\_join AS (  
    SELECT  
      ca.id AS account\_id,  
      cs.org\_id,  
      cs.external\_campaign\_id,  
      cs.campaign\_name,  
      cs.channel  
    FROM camp\_src cs  
    JOIN acct\_all ca  
      ON ca.org\_id \= cs.org\_id  
     AND ca.platform \= cs.platform  
     AND ca.external\_account\_id \= cs.external\_account\_id  
  ),  
  camp\_up AS (  
    INSERT INTO dim\_campaigns (org\_id, account\_id, external\_campaign\_id, campaign\_name, channel)  
    SELECT org\_id, account\_id, external\_campaign\_id, campaign\_name, channel  
    FROM camp\_join  
    ON CONFLICT (org\_id, account\_id, external\_campaign\_id)  
    DO UPDATE SET  
      campaign\_name \= EXCLUDED.campaign\_name,  
      channel       \= EXCLUDED.channel  
    RETURNING id, org\_id, account\_id, external\_campaign\_id  
  ),  
  camp\_all AS (  
    SELECT c.id, c.org\_id, c.account\_id, c.external\_campaign\_id  
    FROM dim\_campaigns c  
    WHERE c.org\_id \= \_org\_id  
  ),  
  src AS (  \-- fully resolved, typed facts for this upload  
    SELECT  
      \_org\_id                                 AS org\_id,  
      ca.id                                   AS account\_id,  
      cc.id                                   AS campaign\_id,  
      (r.data-\>\>'date')::date                 AS day,  
      COALESCE((r.data-\>\>'spend')::numeric,0)       AS spend,  
      COALESCE((r.data-\>\>'impressions')::bigint,0)  AS impressions,  
      COALESCE((r.data-\>\>'clicks')::bigint,0)       AS clicks,  
      COALESCE((r.data-\>\>'leads')::bigint,0)        AS leads,  
      COALESCE((r.data-\>\>'conversions')::bigint,0)  AS conversions,  
      NULLIF((r.data-\>\>'revenue'),'')::numeric      AS revenue,  
      COALESCE(NULLIF(r.data-\>\>'source',''),'manual\_csv') AS source,  
      \_upload\_id                              AS upload\_id  
    FROM csv\_rows\_staging r  
    JOIN acct\_all ca  
      ON ca.org\_id \= \_org\_id  
     AND ca.platform \= (r.data-\>\>'platform')  
     AND ca.external\_account\_id \= (r.data-\>\>'external\_account\_id')  
    JOIN camp\_all cc  
      ON cc.org\_id \= \_org\_id  
     AND cc.account\_id \= ca.id  
     AND cc.external\_campaign\_id \= (r.data-\>\>'external\_campaign\_id')  
    WHERE r.upload\_id \= \_upload\_id  
  ),  
  upserted AS (  
    INSERT INTO facts\_daily  
      (org\_id, account\_id, campaign\_id, day, spend, impressions, clicks, leads, conversions, revenue, source, upload\_id, ingested\_at)  
    SELECT  
      org\_id, account\_id, campaign\_id, day, spend, impressions, clicks, leads, conversions, revenue, source, upload\_id, now()  
    FROM src  
    ON CONFLICT (org\_id, account\_id, campaign\_id, day, source)  
    DO UPDATE SET  
      spend       \= EXCLUDED.spend,  
      impressions \= EXCLUDED.impressions,  
      clicks      \= EXCLUDED.clicks,  
      leads       \= EXCLUDED.leads,  
      conversions \= EXCLUDED.conversions,  
      revenue     \= EXCLUDED.revenue,  
      upload\_id   \= EXCLUDED.upload\_id,  
      ingested\_at \= now()  
    RETURNING  
      (xmax \= 0)::int AS inserted\_flag,  \-- 1 if inserted, 0 if updated  
      day  
  ),  
  counts AS (  
    SELECT  
      SUM(inserted\_flag)           AS inserted\_count,  
      SUM(1 \- inserted\_flag)       AS updated\_count,  
      MIN(day)                     AS period\_start,  
      MAX(day)                     AS period\_end  
    FROM upserted  
  )  
  SELECT  
    COALESCE(counts.inserted\_count, 0)::int,  
    COALESCE(counts.updated\_count, 0)::int,  
    counts.period\_start,  
    counts.period\_end  
  FROM counts;

END;  
$$;

**What it does**

* Upserts **accounts** and **campaigns** from this upload only (joins to existing too).  
* Inserts/updates **facts\_daily** with a single `INSERT … ON CONFLICT DO UPDATE`.  
* Returns `{inserted_count, updated_count, period_start, period_end}` so you can kick forecasts only for the affected window.

---

# **2\) TypeScript ingest script (Prisma-first; tiny `pg` variant included)**

### **2.1 Prisma service — `src/server/ingest.ts`**

// src/server/ingest.ts  
import { PrismaClient } from '@prisma/client';

const prisma \= new PrismaClient();

/\*\*  
 \* Kicks the merge for one upload and returns counts \+ affected period.  
 \* Assumes the merge function \`merge\_upload(org\_id, upload\_id)\` is already migrated.  
 \*/  
export async function ingestUpload({  
  orgId,  
  uploadId,  
}: {  
  orgId: string;  
  uploadId: string;  
}) {  
  // Optional: wrap in a transaction if you combine with other writes  
  const \[result\] \= await prisma.$queryRawUnsafe\<  
    { inserted\_count: number; updated\_count: number; period\_start: Date | null; period\_end: Date | null }\[\]  
  \>(  
    \`SELECT \* FROM merge\_upload($1::text, $2::uuid)\`,  
    orgId,  
    uploadId  
  );

  const inserted \= result?.inserted\_count ?? 0;  
  const updated  \= result?.updated\_count ?? 0;  
  const periodStart \= result?.period\_start ?? null;  
  const periodEnd   \= result?.period\_end ?? null;

  return { inserted, updated, periodStart, periodEnd };  
}

/\*\*  
 \* Orchestrates: merge → forecast → report  
 \* You can call this from your API route after CSV staging is done.  
 \*/  
export async function ingestForecastReport({  
  orgId,  
  uploadId,  
  userId,  
}: {  
  orgId: string;  
  uploadId: string;  
  userId: string;  
}) {  
  // 1\) Merge CSV into dims \+ facts  
  const { inserted, updated, periodStart, periodEnd } \= await ingestUpload({ orgId, uploadId });

  // Nothing changed — short-circuit (still OK to return a status)  
  if (\!periodStart || \!periodEnd) {  
    return { status: 'no\_changes', inserted, updated };  
  }

  // 2\) Trigger forecast runs for affected window (example call; implement your runner)  
  //    Choose metrics/horizons as needed; model\_version should be set.  
  const runIds: string\[\] \= await triggerForecastRuns({  
    orgId,  
    lookbackStart: offsetDays(periodStart, \-180),  
    lookbackEnd: offsetDays(periodEnd, 0),  
    targetStart: offsetDays(periodEnd, 1),  
    targetEnd:   offsetDays(periodEnd, 7),  
    userId,  
    metrics: \['leads','conversions','spend','cvr','cpl'\],  
    horizons: \[7\],  
    modelVersion: 'v1.3',  
  });

  // 3\) Build DTO → generate PDF/XLSX → snapshot a report  
  const reportId \= await buildAndPersistReport({  
    orgId,  
    userId,  
    periodStart,  
    periodEnd,  
    forecastRunIds: runIds,  
  });

  return { status: 'ok', inserted, updated, periodStart, periodEnd, forecastRunIds: runIds, reportId };  
}

// \------- helpers you’ll wire to your existing code \--------

function offsetDays(d: Date, delta: number) {  
  const copy \= new Date(d);  
  copy.setUTCDate(copy.getUTCDate() \+ delta);  
  return copy;  
}

/\*\* Stub: start forecast runs and return their IDs \*/  
async function triggerForecastRuns(args: {  
  orgId: string;  
  lookbackStart: Date;  
  lookbackEnd: Date;  
  targetStart: Date;  
  targetEnd: Date;  
  userId: string;  
  metrics: string\[\];  
  horizons: number\[\];  
  modelVersion: string;  
}): Promise\<string\[\]\> {  
  // TODO: insert into forecast\_runs \+ forecast\_series\_points  
  // return array of run IDs  
  return \[\];  
}

/\*\* Stub: build DTO (reliability, accuracy, external signals), generate files, persist report row; return report id \*/  
async function buildAndPersistReport(args: {  
  orgId: string;  
  userId: string;  
  periodStart: Date;  
  periodEnd: Date;  
  forecastRunIds: string\[\];  
}): Promise\<string\> {  
  // TODO: assemble DTO, call generate-pdf-report.ts & Excel builder, upload to Blob/S3, insert into reports  
  return 'report-id';  
}

**Why `queryRawUnsafe`?** Prisma doesn’t support `INSERT … ON CONFLICT DO UPDATE RETURNING (xmax=0)` natively; we call the SQL function which does. If you prefer, you can use `pg` directly.

---

### **2.2 Pages/App API route example (using Clerk auth \+ Prisma service)**

// pages/api/ingest/commit.ts (Pages Router example)  
// Protect this with your Clerk guards (orgId from session)  
import type { NextApiRequest, NextApiResponse } from 'next';  
import { ingestForecastReport } from '@/src/server/ingest';  
import { requireRole } from '@/lib/auth'; // from earlier spec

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

### **2.3 Tiny `pg` variant (if not using Prisma yet)**

// src/server/ingest-pg.ts  
import { Pool } from 'pg';  
const pool \= new Pool({ connectionString: process.env.DATABASE\_URL });

export async function ingestUploadPg(orgId: string, uploadId: string) {  
  const { rows } \= await pool.query(  
    'SELECT \* FROM merge\_upload($1::text, $2::uuid)',  
    \[orgId, uploadId\]  
  );  
  const r \= rows\[0\] || {};  
  return {  
    inserted: Number(r.inserted\_count || 0),  
    updated: Number(r.updated\_count || 0),  
    periodStart: r.period\_start ? new Date(r.period\_start) : null,  
    periodEnd: r.period\_end ? new Date(r.period\_end) : null,  
  };  
}

---

## **How you’ll use it end-to-end**

1. **CSV → staging:** you already add rows to `csv_rows_staging` with `upload_id`.  
2. **Commit upload:** call `/api/ingest/commit` with `{ uploadId }`.  
3. The API calls `merge_upload(orgId, uploadId)` → returns counts & period.  
4. Forecasts kick for the affected date window → points saved.  
5. Accuracy backfills later (cron) and reports are generated with the fresh DTO.

---

## **Sanity/QA checklist**

* Re-running the same upload returns `inserted=0, updated=0`.  
* Modifying a row in CSV and re-uploading yields `updated>0`, correct window.  
* Facts contain a single row per `(org_id, account_id, campaign_id, day, source)`.  
* Reports after ingest reflect the new totals.  
* All queries include `WHERE org_id = $1` (Clerk org isolation).

If you want, I can also give you a **one-off SQL migration** that creates a demo upload and a few staged rows so you can verify the merge function locally in psql.

Awesome — here’s a **self-contained SQL script** you can run in `psql` (or any Postgres client) to seed a demo org/user, create a **demo CSV upload with staged rows**, exercise `merge_upload(org_id, upload_id)`, and verify **insert**, **idempotent re-run**, and **update** behavior.

Assumes you already created the tables and the `merge_upload` function from the previous spec.  
 If you namespaced tables (e.g., `public.`), keep as-is.

---

# **One-off demo migration & verification (copy/paste into psql)**

\-- \========= 0\) Safety & setup \=========  
\-- Recommended: run inside a transaction while testing.  
BEGIN;

\-- Use UUIDs if not already enabled  
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

\-- \========= 1\) Seed a demo org & user \=========  
\-- Replace these with a real Clerk orgId/userId later.  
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

\-- \========= 2\) Create a demo CSV upload \=========  
\-- We’ll pretend these 3 rows came from a CSV file.  
WITH ins AS (  
  INSERT INTO csv\_uploads (org\_id, user\_id, source, filename, bytes, header\_hash, row\_count)  
  VALUES (  
    'org\_demo\_123',  
    'user\_demo\_123',  
    'manual\_csv',  
    'acme\_demo.csv',  
    1234,  
    'sha256:demo-header-v1',  
    3  
  )  
  RETURNING id  
)  
SELECT id AS demo\_upload\_id FROM ins;

\-- NOTE: copy the printed uuid from the SELECT above if your client doesn’t support CTE reuse.  
\-- For plain psql you can use \\gset to capture it:  
\-- \\gset  
\-- Then you can reference :'demo\_upload\_id' later.  
\-- If your client doesn’t support that, replace ${UPLOAD\_ID} manually below.

\-- Using DO block to fetch the last inserted upload id into a variable  
DO $$  
DECLARE  
  v\_upload\_id uuid;  
BEGIN  
  SELECT id INTO v\_upload\_id  
  FROM csv\_uploads  
  WHERE org\_id \= 'org\_demo\_123'  
  ORDER BY uploaded\_at DESC  
  LIMIT 1;

  \-- \========= 3\) Stage 3 demo rows \=========  
  \-- Schema expected in r.data JSON:  
  \-- platform, external\_account\_id, account\_name, external\_campaign\_id, campaign\_name, channel,  
  \-- date (YYYY-MM-DD), spend, impressions, clicks, leads, conversions, revenue, source

  INSERT INTO csv\_rows\_staging (upload\_id, row\_index, row\_hash, data)  
  VALUES  
  (  
    v\_upload\_id, 1,  
    'sha256:row1',  
    '{  
      "platform":"google",  
      "external\_account\_id":"g-111",  
      "account\_name":"Acme Google Ads",  
      "external\_campaign\_id":"g-camp-01",  
      "campaign\_name":"Search \- Brand",  
      "channel":"search",  
      "date":"2025-10-08",  
      "spend":"120.55",  
      "impressions":"15000",  
      "clicks":"500",  
      "leads":"12",  
      "conversions":"10",  
      "revenue":"0",  
      "source":"manual\_csv"  
    }'::jsonb  
  ),  
  (  
    v\_upload\_id, 2,  
    'sha256:row2',  
    '{  
      "platform":"google",  
      "external\_account\_id":"g-111",  
      "account\_name":"Acme Google Ads",  
      "external\_campaign\_id":"g-camp-01",  
      "campaign\_name":"Search \- Brand",  
      "channel":"search",  
      "date":"2025-10-09",  
      "spend":"98.10",  
      "impressions":"12000",  
      "clicks":"430",  
      "leads":"9",  
      "conversions":"8",  
      "revenue":"0",  
      "source":"manual\_csv"  
    }'::jsonb  
  ),  
  (  
    v\_upload\_id, 3,  
    'sha256:row3',  
    '{  
      "platform":"google",  
      "external\_account\_id":"g-111",  
      "account\_name":"Acme Google Ads",  
      "external\_campaign\_id":"g-camp-02",  
      "campaign\_name":"Search \- NonBrand",  
      "channel":"search",  
      "date":"2025-10-09",  
      "spend":"210.00",  
      "impressions":"9000",  
      "clicks":"220",  
      "leads":"3",  
      "conversions":"2",  
      "revenue":"0",  
      "source":"manual\_csv"  
    }'::jsonb  
  );

END $$;

\-- \========= 4\) Run the merge for this upload \=========  
\-- This populates dim\_accounts, dim\_campaigns, and facts\_daily (UPSERT).  
\-- It returns inserted\_count, updated\_count, period\_start, period\_end.  
SELECT \* FROM merge\_upload('org\_demo\_123', (SELECT id FROM csv\_uploads WHERE org\_id='org\_demo\_123' ORDER BY uploaded\_at DESC LIMIT 1));

\-- Expect: inserted\_count \= 3, updated\_count \= 0, period\_start \= 2025-10-08, period\_end \= 2025-10-09

\-- \========= 5\) Verify dimensions & facts \=========  
\-- Accounts  
SELECT id, org\_id, platform, external\_account\_id, account\_name  
FROM dim\_accounts  
WHERE org\_id='org\_demo\_123';

\-- Campaigns  
SELECT id, org\_id, account\_id, external\_campaign\_id, campaign\_name, channel  
FROM dim\_campaigns  
WHERE org\_id='org\_demo\_123';

\-- Facts (daily)  
SELECT org\_id, account\_id, campaign\_id, day, spend, impressions, clicks, leads, conversions, revenue, source  
FROM facts\_daily  
WHERE org\_id='org\_demo\_123'  
ORDER BY day, campaign\_id;

\-- \========= 6\) Re-run the SAME merge (idempotency check) \=========  
SELECT \* FROM merge\_upload('org\_demo\_123', (SELECT id FROM csv\_uploads WHERE org\_id='org\_demo\_123' ORDER BY uploaded\_at DESC LIMIT 1));

\-- Expect: inserted\_count \= 0, updated\_count \= 3 (or 0 if xmax logic counts only true inserts; either way values are stable)  
\-- Facts remain exactly one row per (org, account, campaign, day, source)

\-- \========= 7\) Simulate a changed CSV row (update path) \=========  
\-- We'll change spend for 2025-10-09 on campaign g-camp-01  
DO $$  
DECLARE  
  v\_upload\_id uuid;  
BEGIN  
  \-- New upload meta  
  INSERT INTO csv\_uploads (org\_id, user\_id, source, filename, bytes, header\_hash, row\_count)  
  VALUES ('org\_demo\_123','user\_demo\_123','manual\_csv','acme\_demo\_v2.csv', 1300,'sha256:demo-header-v1',1)  
  RETURNING id INTO v\_upload\_id;

  \-- Stage one updated row (same natural keys, different spend)  
  INSERT INTO csv\_rows\_staging (upload\_id, row\_index, row\_hash, data)  
  VALUES (  
    v\_upload\_id, 1, 'sha256:row2-updated',  
    '{  
      "platform":"google",  
      "external\_account\_id":"g-111",  
      "account\_name":"Acme Google Ads",  
      "external\_campaign\_id":"g-camp-01",  
      "campaign\_name":"Search \- Brand",  
      "channel":"search",  
      "date":"2025-10-09",  
      "spend":"110.10",             \-- UPDATED SPEND  
      "impressions":"12000",  
      "clicks":"430",  
      "leads":"9",  
      "conversions":"8",  
      "revenue":"0",  
      "source":"manual\_csv"  
    }'::jsonb  
  );  
END $$;

\-- Run merge on v2 upload  
SELECT \* FROM merge\_upload('org\_demo\_123', (SELECT id FROM csv\_uploads WHERE org\_id='org\_demo\_123' ORDER BY uploaded\_at DESC LIMIT 1));

\-- Expect: inserted\_count \= 0, updated\_count \= 1, period\_start \= period\_end \= 2025-10-09

\-- Verify the fact was updated  
SELECT day, spend, impressions, clicks, leads, conversions  
FROM facts\_daily fd  
JOIN dim\_campaigns dc ON dc.id \= fd.campaign\_id  
WHERE fd.org\_id='org\_demo\_123'  
  AND dc.external\_campaign\_id='g-camp-01'  
  AND day='2025-10-09';

\-- \========= 8\) Clean up (optional) \=========  
\-- ROLLBACK;  \-- uncomment to undo everything during testing  
COMMIT;

---

## **What this does for you**

* Seeds **org/user/membership** tied to Clerk identifiers.  
* Creates a **csv\_uploads** entry and stages 3 rows into **csv\_rows\_staging**.  
* Calls your `merge_upload` function to:  
  * Upsert **dim\_accounts** / **dim\_campaigns**,  
  * Insert/Update **facts\_daily** with the natural key  
     `(org_id, account_id, campaign_id, day, source)`.  
* Shows **idempotency** (re-run unchanged upload → 0 inserts; updates overwrite exactly one daily fact).  
* Verifies the **updated spend** landed correctly.

---

### **Next steps (when you’re ready)**

* Wire your API to call `merge_upload` after the CSV is staged.  
* Use the returned `period_start/period_end` to trigger **forecast runs** only for the affected window.  
* Persist the **report snapshot** (PDF/XLSX \+ DTO) that consumes those facts & forecasts.

If you hit any snags (e.g., JSON key names differ from your CSV), paste a sample row and I’ll tweak the casts in the function for you.

