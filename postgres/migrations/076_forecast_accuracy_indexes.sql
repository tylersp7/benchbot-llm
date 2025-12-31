-- Migration: 076_forecast_accuracy_indexes
-- Description: Add indexes to optimize forecast accuracy queries in enhanced guidance API
-- Priority: P1 (Performance - reduces P99 latency by ~100-150ms)
--
-- Analysis: fetchAccuracyMetrics runs 2 sequential queries (100-300ms each)
-- These indexes target the specific query patterns in pages/api/guidance/enhanced.ts

-- =============================================================================
-- 1. FORECAST_RUNS - Org + Metric lookup
-- =============================================================================
-- Pattern: WHERE fr.metric = $1 AND fr.org_id = $2
-- Used by: fetchAccuracyMetrics for joining with forecast_accuracy_samples

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_forecast_runs_org_metric
ON forecast_runs (org_id, metric);

COMMENT ON INDEX idx_forecast_runs_org_metric IS
  'Optimize forecast accuracy queries filtering by org and metric type';

-- =============================================================================
-- 2. FORECAST_ACCURACY_SAMPLES - Status + Computed time filtering
-- =============================================================================
-- Pattern: WHERE fas.status = 'complete' AND fas.computed_at >= NOW() - interval
-- Used by: fetchAccuracyMetrics for recent accuracy samples
-- Partial index on status='complete' reduces index size significantly

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_fas_status_computed
ON forecast_accuracy_samples (status, computed_at DESC)
WHERE status = 'complete';

COMMENT ON INDEX idx_fas_status_computed IS
  'Partial index for complete accuracy samples, ordered by computed time';

-- =============================================================================
-- 3. FORECAST_ACCURACY_SAMPLES - Run ID for joins
-- =============================================================================
-- Pattern: JOIN forecast_runs fr ON fr.id = fas.run_id
-- Ensures efficient joins between accuracy samples and runs

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_fas_run_id
ON forecast_accuracy_samples (run_id);

COMMENT ON INDEX idx_fas_run_id IS
  'Optimize joins between forecast_accuracy_samples and forecast_runs';

-- =============================================================================
-- 4. AB_EXPERIMENT_OBSERVATIONS - Experiment + Date + Variant (for accumulation)
-- =============================================================================
-- Pattern: INSERT ... ON CONFLICT (experiment_id, date, variant)
-- Used by: addObservation for A/B test data recording

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_ab_observations_experiment_date_variant
ON ab_experiment_observations (experiment_id, date, variant);

COMMENT ON INDEX idx_ab_observations_experiment_date_variant IS
  'Optimize upsert conflict detection for A/B experiment observations';

-- =============================================================================
-- 5. RELIABILITY_WARNINGS - Org + Active (unresolved) warnings
-- =============================================================================
-- Pattern: WHERE org_id = $1 AND resolved_at IS NULL AND created_at >= ...
-- Used by: fetchReliabilityWarnings for tracking issue detection

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_reliability_warnings_org_active
ON reliability_warnings (org_id, created_at DESC)
WHERE resolved_at IS NULL;

COMMENT ON INDEX idx_reliability_warnings_org_active IS
  'Partial index for active (unresolved) reliability warnings per org';
