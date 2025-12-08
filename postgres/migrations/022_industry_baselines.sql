-- Industry baseline metrics for anonymous benchmarking

CREATE TABLE IF NOT EXISTS industry_baselines (
  id BIGSERIAL PRIMARY KEY,
  industry TEXT NOT NULL,
  geo TEXT,
  metric TEXT NOT NULL,
  value NUMERIC(18,6) NOT NULL,
  period_start DATE,
  period_end DATE,
  source TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS industry_baselines_idx
  ON industry_baselines(industry, geo, metric, created_at DESC);

-- RLS: service_role only
ALTER TABLE industry_baselines ENABLE ROW LEVEL SECURITY;
CREATE POLICY industry_baselines_rw ON industry_baselines
  FOR ALL USING (auth.role() = 'service_role') WITH CHECK (auth.role() = 'service_role');
