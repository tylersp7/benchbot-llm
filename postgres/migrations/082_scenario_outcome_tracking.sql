-- Migration: 082_scenario_outcome_tracking
-- Description: Add outcome tracking columns to budget_scenarios for model improvement
-- Created: 2024-12-31
--
-- Purpose:
-- When users run simulations, we track their projected outcomes.
-- This migration adds columns to record ACTUAL outcomes after the fact.
-- By comparing projected vs actual, we can:
-- 1. Calculate prediction accuracy per simulation model
-- 2. Calibrate platform-specific efficiency curves
-- 3. Improve industry benchmarks with real data

-- ============================================================================
-- ADD OUTCOME TRACKING COLUMNS
-- ============================================================================

-- Check if columns exist before adding (idempotent)
DO $$
BEGIN
  -- Actual outcome columns
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'budget_scenarios' AND column_name = 'actual_conversions'
  ) THEN
    ALTER TABLE budget_scenarios ADD COLUMN actual_conversions NUMERIC(18,2) DEFAULT NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'budget_scenarios' AND column_name = 'actual_revenue'
  ) THEN
    ALTER TABLE budget_scenarios ADD COLUMN actual_revenue NUMERIC(18,2) DEFAULT NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'budget_scenarios' AND column_name = 'actual_cpa'
  ) THEN
    ALTER TABLE budget_scenarios ADD COLUMN actual_cpa NUMERIC(18,4) DEFAULT NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'budget_scenarios' AND column_name = 'actual_roas'
  ) THEN
    ALTER TABLE budget_scenarios ADD COLUMN actual_roas NUMERIC(10,4) DEFAULT NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'budget_scenarios' AND column_name = 'outcome_recorded_at'
  ) THEN
    ALTER TABLE budget_scenarios ADD COLUMN outcome_recorded_at TIMESTAMPTZ DEFAULT NULL;
  END IF;

  -- Projected CPA for comparison (calculated from projections)
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'budget_scenarios' AND column_name = 'projected_cpa'
  ) THEN
    ALTER TABLE budget_scenarios ADD COLUMN projected_cpa NUMERIC(18,4) DEFAULT NULL;
  END IF;

  -- Prediction accuracy (0-1 scale, calculated when outcomes recorded)
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'budget_scenarios' AND column_name = 'prediction_accuracy'
  ) THEN
    ALTER TABLE budget_scenarios ADD COLUMN prediction_accuracy NUMERIC(5,4) DEFAULT NULL;
  END IF;

  -- Link to org's industry for benchmarking
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'budget_scenarios' AND column_name = 'industry'
  ) THEN
    ALTER TABLE budget_scenarios ADD COLUMN industry TEXT DEFAULT NULL;
  END IF;
END $$;

-- ============================================================================
-- INDEXES FOR OUTCOME ANALYSIS
-- ============================================================================

-- Index for finding scenarios with recorded outcomes
CREATE INDEX IF NOT EXISTS idx_scenarios_with_outcomes
  ON budget_scenarios(simulation_model, outcome_recorded_at)
  WHERE actual_conversions IS NOT NULL;

-- Index for industry benchmarking queries
CREATE INDEX IF NOT EXISTS idx_scenarios_industry
  ON budget_scenarios(industry, simulation_model)
  WHERE industry IS NOT NULL AND actual_conversions IS NOT NULL;

-- ============================================================================
-- TRIGGER: Auto-calculate prediction accuracy when outcomes recorded
-- ============================================================================

CREATE OR REPLACE FUNCTION calculate_prediction_accuracy()
RETURNS TRIGGER AS $$
BEGIN
  -- Calculate prediction accuracy as average of metric accuracies
  -- Accuracy = 1 - |actual - projected| / max(actual, projected)
  DECLARE
    conv_accuracy NUMERIC;
    rev_accuracy NUMERIC;
    cpa_accuracy NUMERIC;
    total_accuracy NUMERIC;
    metric_count INTEGER := 0;
  BEGIN
    -- Conversion accuracy
    IF NEW.actual_conversions IS NOT NULL AND NEW.total_projected_conversions > 0 THEN
      conv_accuracy := 1 - ABS(NEW.actual_conversions - NEW.total_projected_conversions)
                       / GREATEST(NEW.actual_conversions, NEW.total_projected_conversions);
      metric_count := metric_count + 1;
      total_accuracy := COALESCE(total_accuracy, 0) + conv_accuracy;
    END IF;

    -- Revenue accuracy
    IF NEW.actual_revenue IS NOT NULL AND NEW.total_projected_revenue > 0 THEN
      rev_accuracy := 1 - ABS(NEW.actual_revenue - NEW.total_projected_revenue)
                      / GREATEST(NEW.actual_revenue, NEW.total_projected_revenue);
      metric_count := metric_count + 1;
      total_accuracy := COALESCE(total_accuracy, 0) + rev_accuracy;
    END IF;

    -- CPA accuracy
    IF NEW.actual_cpa IS NOT NULL AND NEW.projected_cpa > 0 THEN
      cpa_accuracy := 1 - ABS(NEW.actual_cpa - NEW.projected_cpa)
                      / GREATEST(NEW.actual_cpa, NEW.projected_cpa);
      metric_count := metric_count + 1;
      total_accuracy := COALESCE(total_accuracy, 0) + cpa_accuracy;
    END IF;

    -- Calculate average accuracy
    IF metric_count > 0 THEN
      NEW.prediction_accuracy := total_accuracy / metric_count;
    END IF;

    RETURN NEW;
  END;
END;
$$ LANGUAGE plpgsql;

-- Create trigger if not exists
DROP TRIGGER IF EXISTS trigger_calculate_prediction_accuracy ON budget_scenarios;
CREATE TRIGGER trigger_calculate_prediction_accuracy
  BEFORE UPDATE OF actual_conversions, actual_revenue, actual_cpa ON budget_scenarios
  FOR EACH ROW
  WHEN (NEW.actual_conversions IS DISTINCT FROM OLD.actual_conversions
     OR NEW.actual_revenue IS DISTINCT FROM OLD.actual_revenue
     OR NEW.actual_cpa IS DISTINCT FROM OLD.actual_cpa)
  EXECUTE FUNCTION calculate_prediction_accuracy();

-- ============================================================================
-- VIEW: Aggregated model performance
-- ============================================================================

CREATE OR REPLACE VIEW model_performance_stats AS
SELECT
  simulation_model,
  industry,
  COUNT(*) as sample_size,
  AVG(prediction_accuracy) as avg_accuracy,
  PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY prediction_accuracy) as median_accuracy,
  MIN(prediction_accuracy) as min_accuracy,
  MAX(prediction_accuracy) as max_accuracy,
  STDDEV(prediction_accuracy) as stddev_accuracy
FROM budget_scenarios
WHERE prediction_accuracy IS NOT NULL
GROUP BY simulation_model, industry;

-- ============================================================================
-- COMMENTS
-- ============================================================================

COMMENT ON COLUMN budget_scenarios.actual_conversions IS
  'Actual conversions achieved after scenario was implemented';

COMMENT ON COLUMN budget_scenarios.prediction_accuracy IS
  'Calculated accuracy (0-1) comparing projected vs actual outcomes';

COMMENT ON VIEW model_performance_stats IS
  'Aggregated prediction accuracy statistics by simulation model and industry';
