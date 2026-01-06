-- Restore legacy facts_daily table used by CSV upload fallback queries.
-- Keeps compatibility with merge_upload() and reporting fallbacks.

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
