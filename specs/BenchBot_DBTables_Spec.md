Absolutely—here’s a tight “what else should we add?” checklist with concrete table ideas you can drop in as you grow. Each item includes why it matters plus a minimal SQL sketch. Pick the ones that fit your roadmap.

---

# **1\) Client & Tracking Configuration (single source of truth)**

**Why:** Centralize client-specific settings that affect calculations, attribution, external term-sets, currencies, etc.

CREATE TABLE client\_profiles (  
  org\_id TEXT PRIMARY KEY REFERENCES orgs(org\_id) ON DELETE CASCADE,  
  display\_name TEXT,  
  primary\_currency TEXT DEFAULT 'USD',  
  timezone TEXT DEFAULT 'UTC',  
  vertical TEXT,                    \-- e.g., "construction crm"  
  site\_domain TEXT,  
  brand\_terms TEXT\[\],               \-- defaults for Trends  
  category\_terms TEXT\[\],            \-- defaults for Trends/Similarweb  
  created\_at TIMESTAMPTZ DEFAULT now(),  
  updated\_at TIMESTAMPTZ DEFAULT now()  
);

---

# **2\) Data Quality & Readiness Flags**

**Why:** Power those “don’t trust this yet” warnings and block unreliable KPIs.

CREATE TABLE data\_quality\_flags (  
  id BIGSERIAL PRIMARY KEY,  
  org\_id TEXT NOT NULL REFERENCES orgs(org\_id) ON DELETE CASCADE,  
  scope TEXT NOT NULL CHECK (scope IN ('org','account','campaign','metric')),  
  scope\_id BIGINT,                  \-- nullable if scope='org'  
  metric TEXT,                      \-- e.g., 'cvr','cpl','leads'  
  period\_start DATE NOT NULL,  
  period\_end DATE NOT NULL,  
  severity TEXT NOT NULL CHECK (severity IN ('info','warn','block')),  
  reason TEXT NOT NULL,  
  created\_at TIMESTAMPTZ DEFAULT now()  
);  
CREATE INDEX dq\_flags\_org\_period ON data\_quality\_flags(org\_id, period\_start, period\_end);

Examples:

* `warn: only 47 clicks — wait for 200+ for reliable CVR`  
* `block: leads data missing (tracking misconfigured)`

---

# **3\) Attribution Mapping (normalize UTM/Channel)**

**Why:** Make CSVs consistent and enable channel-level insights.

CREATE TABLE attribution\_rules (  
  id BIGSERIAL PRIMARY KEY,  
  org\_id TEXT NOT NULL REFERENCES orgs(org\_id) ON DELETE CASCADE,  
  pattern JSONB NOT NULL,           \-- e.g., {"source":"google","medium":"cpc"}  
  channel TEXT NOT NULL,            \-- 'search','paid\_social','organic','referral'  
  priority INT NOT NULL DEFAULT 100,  
  created\_at TIMESTAMPTZ DEFAULT now()  
);  
\-- apply these when ingesting to set dim\_campaigns.channel if absent

---

# **4\) Currency & FX Support (future-proofing)**

**Why:** Multi-region accounts, normalize spend/revenue to a base currency.

CREATE TABLE fx\_rates (  
  as\_of DATE NOT NULL,  
  from\_ccy TEXT NOT NULL,  
  to\_ccy TEXT NOT NULL,  
  rate NUMERIC(18,8) NOT NULL,  
  PRIMARY KEY (as\_of, from\_ccy, to\_ccy)  
);

Use on read to compute `spend_base = spend * fx.rate`.

---

# **5\) Cost Catalogs / Platform Fees**

**Why:** True CAC/CPL may require fees, rebates, or tooling costs.

CREATE TABLE cost\_adjustments (  
  id BIGSERIAL PRIMARY KEY,  
  org\_id TEXT NOT NULL REFERENCES orgs(org\_id) ON DELETE CASCADE,  
  effective\_from DATE NOT NULL,  
  effective\_to DATE,  
  kind TEXT NOT NULL CHECK (kind IN ('platform\_fee','agency\_fee','tooling','rebate')),  
  percentage NUMERIC(6,4),          \-- e.g., 0.10 \= \+10%  
  flat NUMERIC(18,4),  
  note TEXT  
);

---

# **6\) Experiments / A/B Tests**

**Why:** Forecasts \+ recommendations should reflect experiments and their outcomes.

CREATE TABLE experiments (  
  id UUID PRIMARY KEY DEFAULT gen\_random\_uuid(),  
  org\_id TEXT NOT NULL REFERENCES orgs(org\_id) ON DELETE CASCADE,  
  name TEXT NOT NULL,  
  hypothesis TEXT,  
  start\_date DATE NOT NULL,  
  end\_date DATE,  
  primary\_metric TEXT DEFAULT 'cvr',  
  status TEXT NOT NULL CHECK (status IN ('planned','running','paused','complete')) DEFAULT 'running',  
  created\_at TIMESTAMPTZ DEFAULT now()  
);

CREATE TABLE experiment\_assignments (  
  id BIGSERIAL PRIMARY KEY,  
  org\_id TEXT NOT NULL REFERENCES orgs(org\_id) ON DELETE CASCADE,  
  experiment\_id UUID NOT NULL REFERENCES experiments(id) ON DELETE CASCADE,  
  campaign\_id BIGINT REFERENCES dim\_campaigns(id),  
  variant TEXT NOT NULL CHECK (variant IN ('A','B','C')),  
  UNIQUE (experiment\_id, campaign\_id)  
);

---

# **7\) Cohorts & Segments**

**Why:** Compare performance by cohort (geo, product line, funnel stage).

CREATE TABLE cohorts (  
  id BIGSERIAL PRIMARY KEY,  
  org\_id TEXT NOT NULL REFERENCES orgs(org\_id) ON DELETE CASCADE,  
  name TEXT NOT NULL,  
  criteria JSONB NOT NULL,          \-- mini DSL (e.g., {"channel":"search","geo":"US-CA"})  
  created\_at TIMESTAMPTZ DEFAULT now()  
);

CREATE TABLE cohort\_memberships (  
  cohort\_id BIGINT NOT NULL REFERENCES cohorts(id) ON DELETE CASCADE,  
  campaign\_id BIGINT NOT NULL REFERENCES dim\_campaigns(id),  
  PRIMARY KEY (cohort\_id, campaign\_id)  
);

---

# **8\) Report Templates & Blocks (reusable layouts)**

**Why:** Different client verticals, same structure.

CREATE TABLE report\_templates (  
  id UUID PRIMARY KEY DEFAULT gen\_random\_uuid(),  
  org\_id TEXT REFERENCES orgs(org\_id) ON DELETE CASCADE,  
  name TEXT NOT NULL,  
  definition JSONB NOT NULL,        \-- ordered block schema, colors, thresholds  
  is\_default BOOLEAN DEFAULT false,  
  created\_at TIMESTAMPTZ DEFAULT now()  
);

---

# **9\) LLM Prompt/Version Registry & Rationale Cache**

**Why:** Reproducibility; let you show “why this recommendation.”

CREATE TABLE llm\_prompt\_versions (  
  id UUID PRIMARY KEY DEFAULT gen\_random\_uuid(),  
  name TEXT NOT NULL,               \-- 'forecast\_explainer'  
  version TEXT NOT NULL,            \-- 'v3.2'  
  prompt TEXT NOT NULL,             \-- the template  
  created\_at TIMESTAMPTZ DEFAULT now(),  
  UNIQUE (name, version)  
);

CREATE TABLE llm\_runs (  
  id UUID PRIMARY KEY DEFAULT gen\_random\_uuid(),  
  org\_id TEXT NOT NULL REFERENCES orgs(org\_id) ON DELETE CASCADE,  
  prompt\_name TEXT NOT NULL,  
  prompt\_version TEXT NOT NULL,  
  input\_ref TEXT,                   \-- report\_id, forecast\_run\_id, etc  
  input\_hash TEXT NOT NULL,         \-- dedupe  
  output JSONB,                     \-- model response (sanitized)  
  created\_at TIMESTAMPTZ DEFAULT now()  
);  
CREATE INDEX llm\_runs\_org\_input ON llm\_runs(org\_id, input\_ref);

---

# **10\) Outbox / Job Ledger (reliable pipelines)**

**Why:** Durable, observable steps across ingestion → forecast → report.

CREATE TABLE job\_ledger (  
  id UUID PRIMARY KEY DEFAULT gen\_random\_uuid(),  
  org\_id TEXT NOT NULL REFERENCES orgs(org\_id) ON DELETE CASCADE,  
  kind TEXT NOT NULL,               \-- 'ingest','forecast','accuracy','report'  
  ref\_id TEXT,                      \-- upload\_id, run\_id, report\_id, etc  
  status TEXT NOT NULL CHECK (status IN ('queued','running','success','error')) DEFAULT 'queued',  
  payload JSONB,  
  error\_message TEXT,  
  created\_at TIMESTAMPTZ DEFAULT now(),  
  updated\_at TIMESTAMPTZ DEFAULT now()  
);  
CREATE INDEX job\_ledger\_org\_kind ON job\_ledger(org\_id, kind, created\_at DESC);

---

# **11\) Feature Flags / Entitlements**

**Why:** Roll out forecasting/externals per org safely.

CREATE TABLE feature\_flags (  
  org\_id TEXT NOT NULL REFERENCES orgs(org\_id) ON DELETE CASCADE,  
  flag TEXT NOT NULL,               \-- 'external\_signals','forecast\_v2','excel\_export'  
  enabled BOOLEAN NOT NULL DEFAULT false,  
  PRIMARY KEY (org\_id, flag)  
);

---

# **12\) Access Audit (who downloaded what)**

**Why:** Compliance, client questions.

CREATE TABLE report\_access\_log (  
  id BIGSERIAL PRIMARY KEY,  
  org\_id TEXT NOT NULL REFERENCES orgs(org\_id) ON DELETE CASCADE,  
  report\_id UUID NOT NULL REFERENCES reports(id) ON DELETE CASCADE,  
  user\_id TEXT,                     \-- Clerk user  
  action TEXT NOT NULL CHECK (action IN ('view','download\_pdf','download\_xlsx','api\_fetch')),  
  at TIMESTAMPTZ DEFAULT now(),  
  ip INET  
);  
CREATE INDEX report\_access\_org ON report\_access\_log(org\_id, report\_id, at DESC);

---

# **13\) Soft Deletes & Retention**

Add `deleted_at TIMESTAMPTZ` to tables you may “remove”:

* `dim_campaigns`, `dim_accounts`, `reports`, `ext_*` (if needed). Then filter `WHERE deleted_at IS NULL`.

---

# **14\) Row-Level Security (optional but powerful)**

If you ever multi-tenant through a single DB user (e.g., read replicas), add RLS:

ALTER TABLE facts\_daily ENABLE ROW LEVEL SECURITY;

CREATE POLICY org\_isolation ON facts\_daily  
USING (org\_id \= current\_setting('app.org\_id', true));  
\-- Set at session connection: SET app.org\_id \= 'org\_...';

---

# **15\) Indexes & Storage Tips**

* **BRIN** on very large date tables: `facts_daily(day)`, `ext_series_points(ts)`.

Partial index for typical filters:  
 CREATE INDEX facts\_org\_range ON facts\_daily(org\_id, day)  
WHERE day \> CURRENT\_DATE \- INTERVAL '540 days';

*   
* Consider **monthly partitioning** of `facts_daily` if you cross 100M rows.

---

## **Quick “add now” shortlist (lowest effort → highest value)**

1. `client_profiles`  
2. `data_quality_flags`  
3. `report_templates`  
4. `llm_prompt_versions` \+ `llm_runs`  
5. `job_ledger`

Those five unlock personalization, trust warnings, reproducibility, and pipeline visibility with minimal surface area.

If you want, I can bundle migrations for any subset of these and a couple of verification queries like we did earlier.

Awesome — here are **ready-to-run Postgres migrations** for the “quick add” shortlist plus **seed \+ verification** blocks. They’re safe to paste into `psql` (idempotent via `IF NOT EXISTS` and `ON CONFLICT` where applicable).

---

# **0\) Prereqs**

CREATE EXTENSION IF NOT EXISTS "pgcrypto"; \-- for uuid helpers

---

# **1\) Migrations (DDL)**

Creates: `client_profiles`, `data_quality_flags`, `report_templates`, `llm_prompt_versions`, `llm_runs`, `job_ledger`.

\-- \========= CLIENT PROFILES \=========  
CREATE TABLE IF NOT EXISTS client\_profiles (  
  org\_id TEXT PRIMARY KEY REFERENCES orgs(org\_id) ON DELETE CASCADE,  
  display\_name TEXT,  
  primary\_currency TEXT DEFAULT 'USD',  
  timezone TEXT DEFAULT 'UTC',  
  vertical TEXT,  
  site\_domain TEXT,  
  brand\_terms TEXT\[\],  
  category\_terms TEXT\[\],  
  created\_at TIMESTAMPTZ NOT NULL DEFAULT now(),  
  updated\_at TIMESTAMPTZ NOT NULL DEFAULT now()  
);

\-- Keep updated\_at fresh  
CREATE OR REPLACE FUNCTION \_touch\_updated\_at() RETURNS trigger LANGUAGE plpgsql AS $$  
BEGIN NEW.updated\_at \= now(); RETURN NEW; END $$;

DROP TRIGGER IF EXISTS trg\_client\_profiles\_updated ON client\_profiles;  
CREATE TRIGGER trg\_client\_profiles\_updated  
BEFORE UPDATE ON client\_profiles  
FOR EACH ROW EXECUTE FUNCTION \_touch\_updated\_at();

\-- \========= DATA QUALITY FLAGS \=========  
CREATE TABLE IF NOT EXISTS data\_quality\_flags (  
  id BIGSERIAL PRIMARY KEY,  
  org\_id TEXT NOT NULL REFERENCES orgs(org\_id) ON DELETE CASCADE,  
  scope TEXT NOT NULL CHECK (scope IN ('org','account','campaign','metric')),  
  scope\_id BIGINT,                         \-- nullable when scope='org' or 'metric'  
  metric TEXT,                             \-- e.g. 'cvr','cpl','leads'  
  period\_start DATE NOT NULL,  
  period\_end DATE NOT NULL,  
  severity TEXT NOT NULL CHECK (severity IN ('info','warn','block')),  
  reason TEXT NOT NULL,  
  created\_at TIMESTAMPTZ NOT NULL DEFAULT now()  
);  
CREATE INDEX IF NOT EXISTS dq\_flags\_org\_period  
  ON data\_quality\_flags(org\_id, period\_start, period\_end);  
CREATE INDEX IF NOT EXISTS dq\_flags\_org\_scope  
  ON data\_quality\_flags(org\_id, scope, metric);

\-- \========= REPORT TEMPLATES \=========  
CREATE TABLE IF NOT EXISTS report\_templates (  
  id UUID PRIMARY KEY DEFAULT gen\_random\_uuid(),  
  org\_id TEXT REFERENCES orgs(org\_id) ON DELETE CASCADE,  
  name TEXT NOT NULL,  
  definition JSONB NOT NULL,  
  is\_default BOOLEAN NOT NULL DEFAULT false,  
  created\_at TIMESTAMPTZ NOT NULL DEFAULT now()  
);  
CREATE UNIQUE INDEX IF NOT EXISTS rpt\_tpl\_org\_name  
  ON report\_templates(org\_id, name);

\-- Ensure only one default per org (soft-enforced here; app should also enforce)  
CREATE UNIQUE INDEX IF NOT EXISTS rpt\_tpl\_org\_default\_one  
  ON report\_templates(org\_id)  
  WHERE is\_default;

\-- \========= LLM PROMPT VERSIONS & RUNS \=========  
CREATE TABLE IF NOT EXISTS llm\_prompt\_versions (  
  id UUID PRIMARY KEY DEFAULT gen\_random\_uuid(),  
  name TEXT NOT NULL,  
  version TEXT NOT NULL,  
  prompt TEXT NOT NULL,  
  created\_at TIMESTAMPTZ NOT NULL DEFAULT now(),  
  UNIQUE (name, version)  
);

CREATE TABLE IF NOT EXISTS llm\_runs (  
  id UUID PRIMARY KEY DEFAULT gen\_random\_uuid(),  
  org\_id TEXT NOT NULL REFERENCES orgs(org\_id) ON DELETE CASCADE,  
  prompt\_name TEXT NOT NULL,  
  prompt\_version TEXT NOT NULL,  
  input\_ref TEXT,                   \-- e.g. 'report:{uuid}' or 'run:{uuid}'  
  input\_hash TEXT NOT NULL,         \-- sha256 of request payload (dedupe)  
  output JSONB,                     \-- sanitized model output  
  created\_at TIMESTAMPTZ NOT NULL DEFAULT now()  
);  
CREATE INDEX IF NOT EXISTS llm\_runs\_org\_input  
  ON llm\_runs(org\_id, input\_ref, created\_at DESC);  
CREATE UNIQUE INDEX IF NOT EXISTS llm\_runs\_dedupe  
  ON llm\_runs(org\_id, prompt\_name, prompt\_version, input\_hash);

\-- \========= JOB LEDGER \=========  
CREATE TABLE IF NOT EXISTS job\_ledger (  
  id UUID PRIMARY KEY DEFAULT gen\_random\_uuid(),  
  org\_id TEXT NOT NULL REFERENCES orgs(org\_id) ON DELETE CASCADE,  
  kind TEXT NOT NULL CHECK (kind IN ('ingest','forecast','accuracy','report','external\_fetch')),  
  ref\_id TEXT,                       \-- upload\_id, run\_id, report\_id, ext\_run\_id, etc  
  status TEXT NOT NULL CHECK (status IN ('queued','running','success','error')) DEFAULT 'queued',  
  payload JSONB,  
  error\_message TEXT,  
  created\_at TIMESTAMPTZ NOT NULL DEFAULT now(),  
  updated\_at TIMESTAMPTZ NOT NULL DEFAULT now()  
);  
CREATE INDEX IF NOT EXISTS job\_ledger\_org\_kind  
  ON job\_ledger(org\_id, kind, created\_at DESC);  
DROP TRIGGER IF EXISTS trg\_job\_ledger\_touch ON job\_ledger;  
CREATE TRIGGER trg\_job\_ledger\_touch  
BEFORE UPDATE ON job\_ledger  
FOR EACH ROW EXECUTE FUNCTION \_touch\_updated\_at();

---

# **2\) Seeds (minimal, idempotent)**

Uses `org_demo_123` and `user_demo_123` you’ve already been using in prior seeds. Adjust as needed.

BEGIN;

\-- Ensure demo org/user exist (no-op if already there)  
WITH upsert\_org AS (  
  INSERT INTO orgs (org\_id, slug, name)  
  VALUES ('org\_demo\_123', 'acme', 'Acme Co')  
  ON CONFLICT (org\_id) DO NOTHING  
  RETURNING org\_id  
)  
SELECT 1;

\-- Client profile  
INSERT INTO client\_profiles (org\_id, display\_name, primary\_currency, timezone, vertical, site\_domain, brand\_terms, category\_terms)  
VALUES ('org\_demo\_123','Acme Construction CRM','USD','America/Denver','construction crm','acme.co',  
        ARRAY\['acme','acme software'\], ARRAY\['construction crm','builder crm'\])  
ON CONFLICT (org\_id) DO UPDATE  
SET display\_name \= EXCLUDED.display\_name,  
    primary\_currency \= EXCLUDED.primary\_currency,  
    timezone \= EXCLUDED.timezone,  
    vertical \= EXCLUDED.vertical,  
    site\_domain \= EXCLUDED.site\_domain,  
    brand\_terms \= EXCLUDED.brand\_terms,  
    category\_terms \= EXCLUDED.category\_terms;

\-- Report template  
INSERT INTO report\_templates (org\_id, name, definition, is\_default)  
VALUES (  
  'org\_demo\_123',  
  'BenchBot Default',  
  '{  
     "sections":\[  
       {"id":"kpis","title":"Key Performance"},  
       {"id":"drivers","title":"Performance Drivers"},  
       {"id":"forecast","title":"Forecast & Confidence"},  
       {"id":"externals","title":"Industry Signals"}  
     \],  
     "colors":{"primary":"\#0ea5e9","accent":"\#2563eb"},  
     "thresholds":{"minClicksForCVR":200}  
   }',  
  true  
)  
ON CONFLICT (org\_id, name) DO UPDATE  
SET definition \= EXCLUDED.definition,  
    is\_default \= EXCLUDED.is\_default;

\-- Prompt version  
INSERT INTO llm\_prompt\_versions (name, version, prompt)  
VALUES ('forecast\_explainer','v1.0','You are BenchBot. Explain recommendations using KPIs, signals, and confidence.')  
ON CONFLICT (name, version) DO NOTHING;

\-- A sample LLM run (deduped via input\_hash)  
INSERT INTO llm\_runs (org\_id, prompt\_name, prompt\_version, input\_ref, input\_hash, output)  
VALUES ('org\_demo\_123','forecast\_explainer','v1.0','report:demo-123',  
        'sha256:demo-payload-hash',  
        '{"bullets":\["Confidence adjusted due to low clicks.","Demand rising WoW."\]}')  
ON CONFLICT ON CONSTRAINT llm\_runs\_dedupe DO NOTHING;

\-- A few data quality flags  
INSERT INTO data\_quality\_flags  
(org\_id, scope, scope\_id, metric, period\_start, period\_end, severity, reason)  
VALUES  
('org\_demo\_123','metric',NULL,'cvr',DATE '2025-10-06', DATE '2025-10-12','warn','Only 47 clicks — wait for 200+ to trust CVR'),  
('org\_demo\_123','campaign',12345,'leads',DATE '2025-10-06', DATE '2025-10-12','block','Lead tracking missing this period')  
ON CONFLICT DO NOTHING;

\-- Job ledger samples  
INSERT INTO job\_ledger (org\_id, kind, ref\_id, status, payload)  
VALUES  
('org\_demo\_123','ingest','upload:abc','success','{"rows":1354,"inserted":980,"updated":374}'),  
('org\_demo\_123','forecast','run:xyz','running','{"metric":"leads","horizon":7}')  
ON CONFLICT DO NOTHING;

COMMIT;

---

# **3\) Verification queries**

\-- Client profile check  
SELECT \* FROM client\_profiles WHERE org\_id='org\_demo\_123';

\-- One default template per org  
SELECT org\_id, COUNT(\*) FILTER (WHERE is\_default) AS defaults  
FROM report\_templates GROUP BY org\_id;

\-- DQ flags covering a week  
SELECT severity, reason, period\_start, period\_end  
FROM data\_quality\_flags  
WHERE org\_id='org\_demo\_123'  
  AND DATE '2025-10-08' BETWEEN period\_start AND period\_end  
ORDER BY severity DESC;

\-- Latest prompt \+ a deduped run  
SELECT p.name, p.version, length(p.prompt) AS prompt\_len,  
       r.input\_ref, r.created\_at  
FROM llm\_prompt\_versions p  
LEFT JOIN LATERAL (  
  SELECT \* FROM llm\_runs  
  WHERE org\_id='org\_demo\_123' AND prompt\_name=p.name AND prompt\_version=p.version  
  ORDER BY created\_at DESC LIMIT 1  
) r ON TRUE  
WHERE p.name='forecast\_explainer';

\-- Recent jobs (pipeline observability)  
SELECT kind, status, ref\_id, created\_at, updated\_at  
FROM job\_ledger  
WHERE org\_id='org\_demo\_123'  
ORDER BY created\_at DESC  
LIMIT 20;

---

# **4\) (Optional) Prisma models (drop-in)**

If you’re using Prisma, add these to `schema.prisma`:

model ClientProfile {  
  org\_id         String   @id  
  display\_name   String?  
  primary\_currency String? @default("USD")  
  timezone       String?  @default("UTC")  
  vertical       String?  
  site\_domain    String?  
  brand\_terms    String\[\]  
  category\_terms String\[\]  
  created\_at     DateTime @default(now())  
  updated\_at     DateTime @default(now())  
  Org            Org      @relation(fields: \[org\_id\], references: \[org\_id\], onDelete: Cascade)  
}

model DataQualityFlag {  
  id           BigInt   @id @default(autoincrement())  
  org\_id       String  
  scope        String  
  scope\_id     BigInt?  
  metric       String?  
  period\_start DateTime  
  period\_end   DateTime  
  severity     String  
  reason       String  
  created\_at   DateTime @default(now())  
  Org          Org      @relation(fields: \[org\_id\], references: \[org\_id\], onDelete: Cascade)  
  @@index(\[org\_id, period\_start, period\_end\])  
  @@index(\[org\_id, scope, metric\])  
}

model ReportTemplate {  
  id          String   @id @default(uuid())  
  org\_id      String?  
  name        String  
  definition  Json  
  is\_default  Boolean  @default(false)  
  created\_at  DateTime @default(now())  
  Org         Org?     @relation(fields: \[org\_id\], references: \[org\_id\], onDelete: Cascade)  
  @@unique(\[org\_id, name\])  
}

model LlmPromptVersion {  
  id         String   @id @default(uuid())  
  name       String  
  version    String  
  prompt     String  
  created\_at DateTime @default(now())  
  @@unique(\[name, version\])  
}

model LlmRun {  
  id            String   @id @default(uuid())  
  org\_id        String  
  prompt\_name   String  
  prompt\_version String  
  input\_ref     String?  
  input\_hash    String  
  output        Json?  
  created\_at    DateTime @default(now())  
  Org           Org      @relation(fields: \[org\_id\], references: \[org\_id\], onDelete: Cascade)  
  @@index(\[org\_id, input\_ref, created\_at\])  
  @@unique(\[org\_id, prompt\_name, prompt\_version, input\_hash\])  
}

model JobLedger {  
  id          String   @id @default(uuid())  
  org\_id      String  
  kind        String  
  ref\_id      String?  
  status      String   @default("queued")  
  payload     Json?  
  error\_message String?  
  created\_at  DateTime @default(now())  
  updated\_at  DateTime @default(now())  
  Org         Org      @relation(fields: \[org\_id\], references: \[org\_id\], onDelete: Cascade)  
  @@index(\[org\_id, kind, created\_at\])  
}

---

# **5\) How these wire into your app (at a glance)**

* **client\_profiles** → hydrate defaults (timezone/currency/terms) in ingestion, trends fetchers, and report builders.  
* **data\_quality\_flags** → drive your “don’t trust this yet” banners \+ confidence adjustments.  
* **report\_templates** → choose layout per org (API param or default).  
* **llm\_prompt\_versions / llm\_runs** → reproducible explanations & easy A/B of prompt versions.  
* **job\_ledger** → consistent status tracking for `/api/ingest/commit`, forecasting, accuracy cron, and report generation.

If you want, I can add a small **API handler \+ service** to create DQ flags automatically after CSV ingestion (e.g., “CVR unreliable: clicks\<200”), or wire `report_templates` selection into your current DTO builder.

