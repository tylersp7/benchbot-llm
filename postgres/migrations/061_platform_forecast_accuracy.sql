-- Migration: Add platform dimension to forecast accuracy tracking
-- Extends forecast_accuracy_samples to track per-platform accuracy
-- Links to platform_forecast_runs table from migration 060

-- Add platform column to forecast_accuracy_samples
ALTER TABLE forecast_accuracy_samples
  ADD COLUMN IF NOT EXISTS platform TEXT;

-- Update unique constraint to include platform (for per-platform tracking)
-- Keep original constraint for backwards compatibility
CREATE UNIQUE INDEX IF NOT EXISTS idx_forecast_accuracy_samples_platform
  ON forecast_accuracy_samples (org_id, run_id, platform)
  WHERE platform IS NOT NULL;

-- Index for platform-specific accuracy queries
CREATE INDEX IF NOT EXISTS idx_forecast_accuracy_samples_org_platform_metric
  ON forecast_accuracy_samples (org_id, platform, metric)
  WHERE platform IS NOT NULL;

-- Create platform forecast accuracy samples table for dedicated per-platform tracking
-- This links to platform_forecast_runs instead of forecast_runs
CREATE TABLE IF NOT EXISTS platform_forecast_accuracy_samples (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id TEXT NOT NULL,
  platform_forecast_run_id UUID NOT NULL REFERENCES platform_forecast_runs(id) ON DELETE CASCADE,
  platform TEXT NOT NULL,
  metric TEXT NOT NULL,
  horizon_days INT NOT NULL,
  issued_at TIMESTAMPTZ NOT NULL,
  target_start DATE NOT NULL,
  target_end DATE NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'partial', 'complete')) DEFAULT 'pending',

  -- Accuracy metrics
  mape NUMERIC(12,6),
  smape NUMERIC(12,6),
  pinball_p10 NUMERIC(12,6),
  pinball_p50 NUMERIC(12,6),
  pinball_p90 NUMERIC(12,6),
  interval_coverage NUMERIC(6,4),
  crps NUMERIC(18,6),

  -- Aggregate values
  actual_total NUMERIC(18,6),
  forecast_total_p10 NUMERIC(18,6),
  forecast_total_p50 NUMERIC(18,6),
  forecast_total_p90 NUMERIC(18,6),
  actual_days INT,

  computed_at TIMESTAMPTZ,

  UNIQUE (org_id, platform_forecast_run_id)
);

-- Indexes for efficient queries
CREATE INDEX IF NOT EXISTS idx_platform_forecast_accuracy_org_platform
  ON platform_forecast_accuracy_samples (org_id, platform);

CREATE INDEX IF NOT EXISTS idx_platform_forecast_accuracy_status
  ON platform_forecast_accuracy_samples (status, target_end)
  WHERE status IN ('pending', 'partial');

CREATE INDEX IF NOT EXISTS idx_platform_forecast_accuracy_org_metric
  ON platform_forecast_accuracy_samples (org_id, platform, metric, horizon_days);

-- RLS policies for platform_forecast_accuracy_samples
ALTER TABLE platform_forecast_accuracy_samples ENABLE ROW LEVEL SECURITY;

CREATE POLICY platform_forecast_accuracy_org_access
  ON platform_forecast_accuracy_samples
  FOR ALL
  USING (org_id = current_setting('app.current_org_id', true));

-- Summary view for platform accuracy aggregation
CREATE OR REPLACE VIEW platform_accuracy_summary AS
SELECT
  org_id,
  platform,
  metric,
  horizon_days,
  COUNT(*) FILTER (WHERE status = 'complete') AS completed_samples,
  AVG(mape) FILTER (WHERE status = 'complete') AS avg_mape,
  AVG(smape) FILTER (WHERE status = 'complete') AS avg_smape,
  AVG(interval_coverage) FILTER (WHERE status = 'complete') AS avg_coverage,
  AVG(crps) FILTER (WHERE status = 'complete') AS avg_crps,
  PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY mape) FILTER (WHERE status = 'complete') AS median_mape,
  MIN(mape) FILTER (WHERE status = 'complete') AS best_mape,
  MAX(mape) FILTER (WHERE status = 'complete') AS worst_mape,
  MAX(computed_at) AS last_updated
FROM platform_forecast_accuracy_samples
GROUP BY org_id, platform, metric, horizon_days;

COMMENT ON TABLE platform_forecast_accuracy_samples IS 'Tracks forecast accuracy for per-platform forecasts from platform_forecast_runs';
COMMENT ON VIEW platform_accuracy_summary IS 'Aggregated accuracy metrics per platform for confidence calibration';
