-- Migration: 085_forecast_model_performance
-- Description: Track forecasting model accuracy for auto-selection
-- Created: 2024-12-31
--
-- Purpose:
-- Different forecasting models (ARIMA, LSTM, Prophet, Foundation Models)
-- perform differently for different industries and metrics. This tracks
-- historical accuracy to auto-select the best model for each scenario.

-- ============================================================================
-- FORECAST PREDICTIONS TABLE
-- ============================================================================
-- Records individual predictions for later accuracy measurement

CREATE TABLE IF NOT EXISTS forecast_predictions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,

  -- Prediction metadata
  model_type TEXT NOT NULL,  -- 'arima', 'lstm', 'prophet', 'foundation', 'ensemble'
  metric_type TEXT NOT NULL,  -- 'conversions', 'revenue', 'spend', 'cpa', 'roas', 'ctr'
  platform TEXT,  -- 'google_ads', 'meta_ads', or NULL for aggregated

  -- Prediction details
  prediction_date DATE NOT NULL,  -- The date being predicted
  predicted_value NUMERIC(18,4) NOT NULL,
  confidence_lower NUMERIC(18,4),
  confidence_upper NUMERIC(18,4),
  horizon_days INTEGER NOT NULL,  -- How many days out was this prediction?

  -- Context at prediction time
  context JSONB,  -- Model parameters, data points used, etc.

  -- Outcome tracking (filled in later)
  actual_value NUMERIC(18,4),
  absolute_error NUMERIC(18,4),  -- |actual - predicted|
  percentage_error NUMERIC(10,4),  -- (|actual - predicted| / actual) * 100
  outcome_recorded_at TIMESTAMPTZ,

  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_forecast_pred_org
  ON forecast_predictions(org_id, prediction_date DESC);

-- Note: Using partial index without CURRENT_DATE since predicates must be immutable
CREATE INDEX IF NOT EXISTS idx_forecast_pred_pending
  ON forecast_predictions(prediction_date)
  WHERE actual_value IS NULL;

CREATE INDEX IF NOT EXISTS idx_forecast_pred_model
  ON forecast_predictions(model_type, metric_type, outcome_recorded_at)
  WHERE outcome_recorded_at IS NOT NULL;

-- ============================================================================
-- FORECAST MODEL PERFORMANCE TABLE
-- ============================================================================
-- Pre-aggregated accuracy metrics for model selection

CREATE TABLE IF NOT EXISTS forecast_model_performance (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),

  -- Grouping dimensions
  model_type TEXT NOT NULL,
  metric_type TEXT NOT NULL,
  industry TEXT,  -- NULL means global
  platform TEXT,  -- NULL means cross-platform
  horizon_bucket TEXT NOT NULL,  -- '1-7', '8-14', '15-30', '31+'

  -- Accuracy metrics
  predictions_count INTEGER NOT NULL DEFAULT 0,
  mape NUMERIC(10,4),  -- Mean Absolute Percentage Error
  mae NUMERIC(18,4),   -- Mean Absolute Error
  rmse NUMERIC(18,4),  -- Root Mean Square Error
  within_ci_rate NUMERIC(5,4),  -- % of actuals within confidence interval

  -- Directional accuracy (did it predict up/down correctly?)
  directional_accuracy NUMERIC(5,4),

  -- Bias metrics (is it systematically over or under-predicting?)
  mean_error NUMERIC(18,4),  -- Positive = overpredicting
  bias_direction TEXT,  -- 'over', 'under', 'neutral'

  -- Rank for this industry/metric combo (1 = best)
  performance_rank INTEGER,

  last_calculated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Unique index with COALESCE for nullable columns
CREATE UNIQUE INDEX IF NOT EXISTS idx_forecast_perf_unique
  ON forecast_model_performance(model_type, metric_type, COALESCE(industry, ''), COALESCE(platform, ''), horizon_bucket);

CREATE INDEX IF NOT EXISTS idx_forecast_perf_lookup
  ON forecast_model_performance(metric_type, industry, platform, horizon_bucket);

CREATE INDEX IF NOT EXISTS idx_forecast_perf_best
  ON forecast_model_performance(metric_type, industry, platform, horizon_bucket, performance_rank)
  WHERE performance_rank = 1;

-- ============================================================================
-- FUNCTION: Horizon days to bucket
-- ============================================================================

CREATE OR REPLACE FUNCTION horizon_to_bucket(days INTEGER) RETURNS TEXT AS $$
BEGIN
  IF days <= 7 THEN RETURN '1-7';
  ELSIF days <= 14 THEN RETURN '8-14';
  ELSIF days <= 30 THEN RETURN '15-30';
  ELSE RETURN '31+';
  END IF;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- ============================================================================
-- FUNCTION: Calculate forecast model performance
-- ============================================================================

CREATE OR REPLACE FUNCTION calculate_forecast_model_performance()
RETURNS INTEGER AS $$
DECLARE
  rows_updated INTEGER := 0;
BEGIN
  -- Step 1: Calculate raw performance metrics
  WITH performance_data AS (
    SELECT
      fp.model_type,
      fp.metric_type,
      u.industry,
      fp.platform,
      horizon_to_bucket(fp.horizon_days) as horizon_bucket,
      COUNT(*) as predictions_count,
      AVG(fp.percentage_error) as mape,
      AVG(fp.absolute_error) as mae,
      SQRT(AVG(fp.absolute_error * fp.absolute_error)) as rmse,
      AVG(CASE
        WHEN fp.confidence_lower IS NOT NULL
             AND fp.actual_value >= fp.confidence_lower
             AND fp.actual_value <= fp.confidence_upper
        THEN 1.0 ELSE 0.0
      END) as within_ci_rate,
      AVG(fp.predicted_value - fp.actual_value) as mean_error
    FROM forecast_predictions fp
    JOIN orgs o ON fp.org_id = o.id
    LEFT JOIN user_onboarding_answers u ON o.id = u.org_id
    WHERE fp.outcome_recorded_at IS NOT NULL
      AND fp.created_at > NOW() - INTERVAL '90 days'
    GROUP BY fp.model_type, fp.metric_type, u.industry, fp.platform,
             horizon_to_bucket(fp.horizon_days)
    HAVING COUNT(*) >= 10  -- Minimum sample size
  ),
  -- Step 2: Calculate ranks within each industry/metric/platform/horizon combo
  ranked_data AS (
    SELECT
      *,
      CASE
        WHEN mean_error > mae * 0.1 THEN 'over'
        WHEN mean_error < -mae * 0.1 THEN 'under'
        ELSE 'neutral'
      END as bias_direction,
      ROW_NUMBER() OVER (
        PARTITION BY metric_type, industry, platform, horizon_bucket
        ORDER BY mape ASC NULLS LAST
      ) as performance_rank
    FROM performance_data
  )
  INSERT INTO forecast_model_performance (
    model_type, metric_type, industry, platform, horizon_bucket,
    predictions_count, mape, mae, rmse, within_ci_rate,
    mean_error, bias_direction, performance_rank, last_calculated_at
  )
  SELECT
    model_type, metric_type, industry, platform, horizon_bucket,
    predictions_count, mape, mae, rmse, within_ci_rate,
    mean_error, bias_direction, performance_rank, NOW()
  FROM ranked_data
  ON CONFLICT (model_type, metric_type, COALESCE(industry, ''), COALESCE(platform, ''), horizon_bucket)
  DO UPDATE SET
    predictions_count = EXCLUDED.predictions_count,
    mape = EXCLUDED.mape,
    mae = EXCLUDED.mae,
    rmse = EXCLUDED.rmse,
    within_ci_rate = EXCLUDED.within_ci_rate,
    mean_error = EXCLUDED.mean_error,
    bias_direction = EXCLUDED.bias_direction,
    performance_rank = EXCLUDED.performance_rank,
    last_calculated_at = NOW();

  GET DIAGNOSTICS rows_updated = ROW_COUNT;
  RETURN rows_updated;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- FUNCTION: Get best model for scenario
-- ============================================================================

CREATE OR REPLACE FUNCTION get_best_forecast_model(
  p_metric_type TEXT,
  p_industry TEXT DEFAULT NULL,
  p_platform TEXT DEFAULT NULL,
  p_horizon_days INTEGER DEFAULT 7
) RETURNS TEXT AS $$
DECLARE
  v_model TEXT;
  v_horizon_bucket TEXT;
BEGIN
  v_horizon_bucket := horizon_to_bucket(p_horizon_days);

  -- Try to find best model for exact industry/platform match
  SELECT model_type INTO v_model
  FROM forecast_model_performance
  WHERE metric_type = p_metric_type
    AND (industry = p_industry OR (industry IS NULL AND p_industry IS NULL))
    AND (platform = p_platform OR (platform IS NULL AND p_platform IS NULL))
    AND horizon_bucket = v_horizon_bucket
    AND performance_rank = 1
    AND predictions_count >= 20  -- Require decent sample size
  LIMIT 1;

  IF v_model IS NOT NULL THEN
    RETURN v_model;
  END IF;

  -- Fall back to industry-only match
  SELECT model_type INTO v_model
  FROM forecast_model_performance
  WHERE metric_type = p_metric_type
    AND industry = p_industry
    AND platform IS NULL
    AND horizon_bucket = v_horizon_bucket
    AND performance_rank = 1
  LIMIT 1;

  IF v_model IS NOT NULL THEN
    RETURN v_model;
  END IF;

  -- Fall back to global best
  SELECT model_type INTO v_model
  FROM forecast_model_performance
  WHERE metric_type = p_metric_type
    AND industry IS NULL
    AND platform IS NULL
    AND horizon_bucket = v_horizon_bucket
    AND performance_rank = 1
  LIMIT 1;

  -- Default to ensemble if no data
  RETURN COALESCE(v_model, 'ensemble');
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- COMMENTS
-- ============================================================================

COMMENT ON TABLE forecast_predictions IS
  'Individual forecast predictions for accuracy measurement';

COMMENT ON TABLE forecast_model_performance IS
  'Pre-aggregated forecast model accuracy by industry, metric, and horizon';

COMMENT ON COLUMN forecast_model_performance.mape IS
  'Mean Absolute Percentage Error - lower is better';

COMMENT ON COLUMN forecast_model_performance.performance_rank IS
  '1 = best model for this industry/metric/platform/horizon combo';

COMMENT ON FUNCTION get_best_forecast_model IS
  'Returns the best-performing forecast model for given parameters';

