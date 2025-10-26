-- Migration: 010_forecast_model_tracking
-- Description: Add model_history and forecast_metrics tables for forecast model tracking and observability
-- Created: 2025-10-26
-- Related to: BenchBot_Forecast_Enhancements_Spec.md

-- ============================================================================
-- model_history: Track model performance over time per campaign/series
-- ============================================================================
CREATE TABLE IF NOT EXISTS model_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  campaign_id TEXT,  -- nullable for aggregate/org-level models
  metric TEXT NOT NULL,  -- 'spend', 'impressions', 'clicks', 'leads', 'conversions'
  model_used TEXT NOT NULL,  -- 'SES', 'Holt', 'ARIMA', 'Croston', 'SBA', 'Ensemble'
  mae FLOAT,
  rmse FLOAT,
  smape FLOAT,  -- Symmetric MAPE (0-100)
  data_quality_score FLOAT CHECK (data_quality_score >= 0 AND data_quality_score <= 1),
  sample_size INT,  -- number of historical data points
  intermittent_flag BOOLEAN DEFAULT FALSE,  -- true if series has >30% zeros
  retrain_date TIMESTAMPTZ DEFAULT now(),
  notes TEXT,  -- reason for model switch, observations
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Indexes for efficient querying
CREATE INDEX IF NOT EXISTS idx_model_history_org_campaign
  ON model_history (org_id, campaign_id, metric);

CREATE INDEX IF NOT EXISTS idx_model_history_retrain_date
  ON model_history (org_id, retrain_date DESC);

COMMENT ON TABLE model_history IS 'Tracks forecast model performance and selection over time per campaign/series';
COMMENT ON COLUMN model_history.intermittent_flag IS 'True if series has >30% zero values (sparse/intermittent demand)';
COMMENT ON COLUMN model_history.data_quality_score IS 'Computed score based on missingness, variance, and sample size (0-1)';

-- ============================================================================
-- forecast_metrics: Track runtime performance and configuration of forecast runs
-- ============================================================================
CREATE TABLE IF NOT EXISTS forecast_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id UUID REFERENCES forecast_runs(id) ON DELETE CASCADE,  -- link to specific forecast run
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  metric TEXT NOT NULL,
  model_used TEXT NOT NULL,  -- primary model used for this forecast
  mae FLOAT,
  rmse FLOAT,
  smape FLOAT,
  runtime_ms INT,  -- execution time in milliseconds
  augment_policy TEXT,  -- 'none', 'basic', 'noise', 'bootstrapped', 'synthetic'
  series_length INT,  -- number of data points in series
  horizon_days INT,  -- forecast horizon
  forecast_date TIMESTAMPTZ DEFAULT now(),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Indexes for observability and monitoring
CREATE INDEX IF NOT EXISTS idx_forecast_metrics_org_date
  ON forecast_metrics (org_id, forecast_date DESC);

CREATE INDEX IF NOT EXISTS idx_forecast_metrics_run
  ON forecast_metrics (run_id);

CREATE INDEX IF NOT EXISTS idx_forecast_metrics_model_performance
  ON forecast_metrics (model_used, mae, runtime_ms);

COMMENT ON TABLE forecast_metrics IS 'Tracks performance metrics and runtime stats for each forecast execution';
COMMENT ON COLUMN forecast_metrics.augment_policy IS 'Data augmentation strategy applied: none, basic, noise, bootstrapped, synthetic';
COMMENT ON COLUMN forecast_metrics.runtime_ms IS 'Forecast execution time in milliseconds (for performance monitoring)';

-- ============================================================================
-- Grant permissions (org-scoped security)
-- ============================================================================
-- These tables follow BenchBot's org-scoped security model
-- All queries MUST filter by org_id

-- Note: Actual row-level security policies should be defined if using Postgres RLS
-- For now, application-level security via requireAccess() enforces org-scoping
