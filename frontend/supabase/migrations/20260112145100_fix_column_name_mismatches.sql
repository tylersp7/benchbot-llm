-- Migration: Fix column name mismatches between code and existing tables
-- Purpose: Rename/add columns to match what the application code expects

-- ============================================================================
-- 1. Fix detected_anomalies table to match anomaly-detection.ts expectations
-- Code expects: anomaly_date, score, context_json
-- Table has: date, confidence, (no context_json)
-- ============================================================================

-- Rename date to anomaly_date
ALTER TABLE detected_anomalies RENAME COLUMN date TO anomaly_date;

-- Rename confidence to score (or add score if needed)
ALTER TABLE detected_anomalies RENAME COLUMN confidence TO score;

-- Add context_json column
ALTER TABLE detected_anomalies ADD COLUMN IF NOT EXISTS context_json JSONB DEFAULT '{}';

-- Drop old indexes and recreate with new column names
DROP INDEX IF EXISTS idx_detected_anomalies_org_date;
CREATE INDEX IF NOT EXISTS idx_detected_anomalies_org_date
  ON detected_anomalies(org_id, anomaly_date DESC);

-- Add unique constraint that the code expects for ON CONFLICT
DROP INDEX IF EXISTS idx_detected_anomalies_unique;
CREATE UNIQUE INDEX IF NOT EXISTS idx_detected_anomalies_unique
  ON detected_anomalies(org_id, metric, anomaly_date);

-- ============================================================================
-- 2. Fix calculate_signal_correlations to use correct column names
-- external_signals uses: signal_date (not date), signal_value (not value)
-- Also uses signal_type, category instead of source, metric, label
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
  ON CONFLICT ON CONSTRAINT idx_signal_corr_unique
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
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- 3. Fix calculate_health_check_conversion_analytics to match existing schema
-- Existing table has multi-column key, not segment_key
-- ============================================================================
CREATE OR REPLACE FUNCTION calculate_health_check_conversion_analytics()
RETURNS INTEGER AS $$
DECLARE
  rows_updated INTEGER := 0;
BEGIN
  -- Calculate conversion analytics using existing schema columns
  INSERT INTO health_check_conversion_analytics (
    industry, primary_goal, spend_bucket, platform_mix, score_bucket,
    total_health_checks, emails_captured, signups, first_logins,
    email_capture_rate, signup_rate, activation_rate,
    last_calculated_at
  )
  SELECT
    COALESCE(phc.industry, 'unknown') as industry,
    COALESCE(phc.primary_goal, 'unknown') as primary_goal,
    COALESCE(phc.spend_bucket, 'unknown') as spend_bucket,
    COALESCE(phc.platform_mix, 'unknown') as platform_mix,
    COALESCE(phc.score_bucket, 'unknown') as score_bucket,
    COUNT(*) as total_health_checks,
    COUNT(CASE WHEN phc.email IS NOT NULL THEN 1 END) as emails_captured,
    COUNT(CASE WHEN phc.converted_org_id IS NOT NULL THEN 1 END) as signups,
    COUNT(CASE WHEN phc.converted_at IS NOT NULL THEN 1 END) as first_logins,
    CASE WHEN COUNT(*) > 0
      THEN COUNT(CASE WHEN phc.email IS NOT NULL THEN 1 END)::NUMERIC / COUNT(*)::NUMERIC
      ELSE 0
    END as email_capture_rate,
    CASE WHEN COUNT(*) > 0
      THEN COUNT(CASE WHEN phc.converted_org_id IS NOT NULL THEN 1 END)::NUMERIC / COUNT(*)::NUMERIC
      ELSE 0
    END as signup_rate,
    CASE WHEN COUNT(CASE WHEN phc.converted_org_id IS NOT NULL THEN 1 END) > 0
      THEN COUNT(CASE WHEN phc.converted_at IS NOT NULL THEN 1 END)::NUMERIC /
           COUNT(CASE WHEN phc.converted_org_id IS NOT NULL THEN 1 END)::NUMERIC
      ELSE 0
    END as activation_rate,
    NOW()
  FROM public_health_checks phc
  GROUP BY
    COALESCE(phc.industry, 'unknown'),
    COALESCE(phc.primary_goal, 'unknown'),
    COALESCE(phc.spend_bucket, 'unknown'),
    COALESCE(phc.platform_mix, 'unknown'),
    COALESCE(phc.score_bucket, 'unknown')
  ON CONFLICT (industry, primary_goal, spend_bucket, platform_mix, score_bucket)
  DO UPDATE SET
    total_health_checks = EXCLUDED.total_health_checks,
    emails_captured = EXCLUDED.emails_captured,
    signups = EXCLUDED.signups,
    first_logins = EXCLUDED.first_logins,
    email_capture_rate = EXCLUDED.email_capture_rate,
    signup_rate = EXCLUDED.signup_rate,
    activation_rate = EXCLUDED.activation_rate,
    last_calculated_at = NOW();

  GET DIAGNOSTICS rows_updated = ROW_COUNT;
  RETURN rows_updated;
EXCEPTION
  WHEN undefined_column THEN
    -- Handle case where public_health_checks doesn't have expected columns
    RETURN 0;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- 4. Fix refresh_kpi_matviews_concurrently to handle missing materialized views
-- ============================================================================
CREATE OR REPLACE FUNCTION refresh_kpi_matviews_concurrently()
RETURNS void AS $$
BEGIN
  -- Check if materialized views exist before refreshing
  -- This prevents errors when views haven't been created yet
  IF EXISTS (SELECT 1 FROM pg_matviews WHERE matviewname = 'mv_org_kpis_daily') THEN
    REFRESH MATERIALIZED VIEW CONCURRENTLY mv_org_kpis_daily;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_matviews WHERE matviewname = 'mv_org_kpis_weekly') THEN
    REFRESH MATERIALIZED VIEW CONCURRENTLY mv_org_kpis_weekly;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_matviews WHERE matviewname = 'mv_org_kpis_monthly') THEN
    REFRESH MATERIALIZED VIEW CONCURRENTLY mv_org_kpis_monthly;
  END IF;

  -- Log that refresh was attempted (views may not exist yet)
  RAISE NOTICE 'KPI matview refresh completed (views may be pending creation)';
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- 5. Add missing columns to public_health_checks if needed
-- ============================================================================
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'public_health_checks' AND column_name = 'industry') THEN
    ALTER TABLE public_health_checks ADD COLUMN industry TEXT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'public_health_checks' AND column_name = 'primary_goal') THEN
    ALTER TABLE public_health_checks ADD COLUMN primary_goal TEXT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'public_health_checks' AND column_name = 'spend_bucket') THEN
    ALTER TABLE public_health_checks ADD COLUMN spend_bucket TEXT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'public_health_checks' AND column_name = 'platform_mix') THEN
    ALTER TABLE public_health_checks ADD COLUMN platform_mix TEXT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'public_health_checks' AND column_name = 'score_bucket') THEN
    ALTER TABLE public_health_checks ADD COLUMN score_bucket TEXT;
  END IF;
END $$;
