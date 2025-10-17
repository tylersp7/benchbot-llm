-- BenchBot Postgres Core Schema
-- Derived from BenchBot_Postgres_Spec.md (section 2)
-- Creates Clerk-scoped org/user tables, CSV staging, dimensions, facts,
-- forecasting metadata, accuracy tracking, and immutable report storage.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Organizations mirrored from Clerk
CREATE TABLE IF NOT EXISTS orgs (
  org_id TEXT PRIMARY KEY,
  slug TEXT UNIQUE,
  name TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- User profiles keyed by Clerk userId
CREATE TABLE IF NOT EXISTS user_profiles (
  user_id TEXT PRIMARY KEY,
  email TEXT,
  name TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Optional membership mirror (role lookup)
CREATE TABLE IF NOT EXISTS memberships (
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES user_profiles(user_id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('OWNER','ADMIN','ANALYST','VIEWER','CLIENT')),
  PRIMARY KEY (org_id, user_id)
);

-- CSV upload metadata
CREATE TABLE IF NOT EXISTS csv_uploads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES user_profiles(user_id),
  source TEXT NOT NULL,
  filename TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  header_hash TEXT NOT NULL,
  row_count INTEGER NOT NULL,
  uploaded_at TIMESTAMPTZ DEFAULT now()
);

-- Raw CSV rows for auditing
CREATE TABLE IF NOT EXISTS csv_rows_staging (
  id BIGSERIAL PRIMARY KEY,
  upload_id UUID NOT NULL REFERENCES csv_uploads(id) ON DELETE CASCADE,
  row_index INTEGER NOT NULL,
  row_hash TEXT NOT NULL,
  data JSONB NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_csv_rows_staging_upload_id
  ON csv_rows_staging(upload_id);
CREATE UNIQUE INDEX IF NOT EXISTS uniq_csv_row
  ON csv_rows_staging(upload_id, row_hash);

-- Dimension: accounts
CREATE TABLE IF NOT EXISTS dim_accounts (
  id BIGSERIAL PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  platform TEXT NOT NULL,
  external_account_id TEXT NOT NULL,
  account_name TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (org_id, platform, external_account_id)
);

-- Dimension: campaigns
CREATE TABLE IF NOT EXISTS dim_campaigns (
  id BIGSERIAL PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  account_id BIGINT NOT NULL REFERENCES dim_accounts(id) ON DELETE RESTRICT,
  external_campaign_id TEXT NOT NULL,
  campaign_name TEXT,
  channel TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (org_id, account_id, external_campaign_id)
);

-- Fact table: append-only daily metrics
CREATE TABLE IF NOT EXISTS facts_daily (
  id BIGSERIAL PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  account_id BIGINT NOT NULL REFERENCES dim_accounts(id) ON DELETE RESTRICT,
  campaign_id BIGINT NOT NULL REFERENCES dim_campaigns(id) ON DELETE RESTRICT,
  day DATE NOT NULL,
  spend NUMERIC(18,4) NOT NULL DEFAULT 0,
  impressions BIGINT NOT NULL DEFAULT 0,
  clicks BIGINT NOT NULL DEFAULT 0,
  leads BIGINT NOT NULL DEFAULT 0,
  conversions BIGINT NOT NULL DEFAULT 0,
  revenue NUMERIC(18,4),
  source TEXT NOT NULL,
  upload_id UUID REFERENCES csv_uploads(id) ON DELETE SET NULL,
  ingested_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (org_id, account_id, campaign_id, day, source)
);
CREATE INDEX IF NOT EXISTS idx_facts_daily_org_day
  ON facts_daily(org_id, day);

-- Forecast run metadata
CREATE TABLE IF NOT EXISTS forecast_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  metric TEXT NOT NULL,
  horizon_days INT NOT NULL CHECK (horizon_days IN (7,14,28,30)),
  issued_at TIMESTAMPTZ NOT NULL,
  target_start DATE NOT NULL,
  target_end DATE NOT NULL,
  lookback_start DATE NOT NULL,
  lookback_end DATE NOT NULL,
  model_version TEXT NOT NULL,
  params JSONB,
  created_by TEXT REFERENCES user_profiles(user_id),
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (org_id, metric, issued_at, target_start, target_end)
);

-- Forecast series points
CREATE TABLE IF NOT EXISTS forecast_series_points (
  id BIGSERIAL PRIMARY KEY,
  run_id UUID NOT NULL REFERENCES forecast_runs(id) ON DELETE CASCADE,
  day DATE NOT NULL,
  p10 NUMERIC(18,6),
  p50 NUMERIC(18,6),
  p90 NUMERIC(18,6),
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (run_id, day)
);
CREATE INDEX IF NOT EXISTS idx_forecast_series_points_run_day
  ON forecast_series_points(run_id, day);

-- Forecast accuracy samples
CREATE TABLE IF NOT EXISTS forecast_accuracy_samples (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  run_id UUID NOT NULL REFERENCES forecast_runs(id) ON DELETE CASCADE,
  metric TEXT NOT NULL,
  horizon_days INT NOT NULL,
  issued_at TIMESTAMPTZ NOT NULL,
  target_start DATE NOT NULL,
  target_end DATE NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending','partial','complete')) DEFAULT 'pending',
  mape NUMERIC(12,6),
  smape NUMERIC(12,6),
  pinball_p10 NUMERIC(12,6),
  pinball_p50 NUMERIC(12,6),
  pinball_p90 NUMERIC(12,6),
  interval_coverage NUMERIC(6,4),
  actual_days INT,
  computed_at TIMESTAMPTZ,
  UNIQUE (org_id, run_id)
);

-- Immutable report snapshots
CREATE TABLE IF NOT EXISTS reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  created_by TEXT REFERENCES user_profiles(user_id),
  created_at TIMESTAMPTZ DEFAULT now(),
  client_slug TEXT,
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  base_confidence INT,
  adjusted_confidence INT,
  dto JSONB NOT NULL,
  pdf_path TEXT,
  xlsx_path TEXT
);
CREATE INDEX IF NOT EXISTS idx_reports_org_created
  ON reports(org_id, created_at DESC);
