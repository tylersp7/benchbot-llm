-- Migration: Final schema fixes for cron jobs
-- Purpose: Add missing columns and fix stored procedure

-- ============================================================================
-- 1. Add updated_at column to detected_anomalies (used by ON CONFLICT DO UPDATE)
-- ============================================================================
ALTER TABLE detected_anomalies ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- ============================================================================
-- 2. Fix calculate_signal_correlations to handle ON CONFLICT properly
-- Uses column-based conflict detection instead of constraint name
-- ============================================================================
CREATE OR REPLACE FUNCTION calculate_signal_correlations()
RETURNS INTEGER AS $$
DECLARE
  rows_updated INTEGER := 0;
BEGIN
  -- Calculate aggregate signal correlations using correct column names
  INSERT INTO signal_performance_correlations (
    signal_source, signal_metric, signal_label, performance_metric,
    correlation_coefficient, correlation_strength, sample_size, last_calculated_at
  )
  SELECT
    es.signal_type as signal_source,
    COALESCE(es.category, es.signal_type) as signal_metric,
    COALESCE(es.category, es.signal_type) as signal_label,
    'roas' as performance_metric,
    CORR(es.signal_value::numeric, perf.roas) as correlation_coefficient,
    CASE
      WHEN ABS(CORR(es.signal_value::numeric, perf.roas)) >= 0.7 THEN 'strong'
      WHEN ABS(CORR(es.signal_value::numeric, perf.roas)) >= 0.4 THEN 'moderate'
      WHEN ABS(CORR(es.signal_value::numeric, perf.roas)) >= 0.2 THEN 'weak'
      ELSE 'none'
    END as correlation_strength,
    COUNT(*)::integer as sample_size,
    NOW()
  FROM external_signals es
  JOIN (
    SELECT
      org_id,
      date,
      CASE
        WHEN SUM(CASE WHEN metric_type = 'spend' THEN metric_value ELSE 0 END) > 0
        THEN SUM(CASE WHEN metric_type = 'revenue' THEN metric_value ELSE 0 END) /
             SUM(CASE WHEN metric_type = 'spend' THEN metric_value ELSE 0 END)
        ELSE NULL
      END as roas
    FROM normalized_metrics_unified
    WHERE date >= CURRENT_DATE - INTERVAL '90 days'
    GROUP BY org_id, date
  ) perf ON es.org_id = perf.org_id AND es.signal_date = perf.date
  WHERE es.signal_date >= CURRENT_DATE - INTERVAL '90 days'
    AND perf.roas IS NOT NULL
  GROUP BY es.signal_type, es.category
  HAVING COUNT(*) >= 7
  ON CONFLICT (signal_source, signal_metric, performance_metric, COALESCE(industry, ''), COALESCE(platform, ''), lag_days)
  DO UPDATE SET
    correlation_coefficient = EXCLUDED.correlation_coefficient,
    correlation_strength = EXCLUDED.correlation_strength,
    sample_size = EXCLUDED.sample_size,
    last_calculated_at = NOW();

  GET DIAGNOSTICS rows_updated = ROW_COUNT;
  RETURN rows_updated;
EXCEPTION
  WHEN undefined_table THEN
    RETURN 0;
  WHEN undefined_column THEN
    RETURN 0;
  WHEN unique_violation THEN
    RETURN 0;
END;
$$ LANGUAGE plpgsql;
