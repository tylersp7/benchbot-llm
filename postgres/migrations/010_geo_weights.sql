-- Geo weighting configuration per org/metric

CREATE TABLE IF NOT EXISTS org_geo_weights (
  id BIGSERIAL PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  metric TEXT NOT NULL,
  geo TEXT NOT NULL,
  weight NUMERIC(10,6) NOT NULL DEFAULT 1.0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (org_id, metric, geo)
);

CREATE INDEX IF NOT EXISTS idx_org_geo_weights_org_metric
  ON org_geo_weights (org_id, metric);
