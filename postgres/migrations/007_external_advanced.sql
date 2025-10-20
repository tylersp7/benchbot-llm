-- BenchBot External Advanced Add-ons
-- Adds competitor catalog and forecast interval tuning tables.
-- Derived from BenchBot_Fixes.md section 1.

CREATE TABLE IF NOT EXISTS ext_competitors (
  id BIGSERIAL PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  domain TEXT NOT NULL,
  label TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (org_id, domain)
);

CREATE TABLE IF NOT EXISTS forecast_interval_tuning (
  id BIGSERIAL PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  metric TEXT NOT NULL,
  horizon_days INT NOT NULL,
  crps NUMERIC(12,6),
  interval_scale NUMERIC(12,6) NOT NULL DEFAULT 1.0,
  computed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (org_id, metric, horizon_days)
);

CREATE INDEX IF NOT EXISTS idx_forecast_interval_tuning_org_metric
  ON forecast_interval_tuning (org_id, metric);
