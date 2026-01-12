-- Migration: Fix remaining schema issues discovered in cron run
-- Purpose: Add missing columns, tables, and fix stored procedures

-- ============================================================================
-- 1. Add stripe_customer_id to orgs table (for health-check-analytics job)
-- ============================================================================
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'orgs' AND column_name = 'stripe_customer_id') THEN
    ALTER TABLE orgs ADD COLUMN stripe_customer_id TEXT;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_orgs_stripe_customer
  ON orgs(stripe_customer_id) WHERE stripe_customer_id IS NOT NULL;

-- ============================================================================
-- 2. Create detected_anomalies table (for detect-anomalies job)
-- ============================================================================
CREATE TABLE IF NOT EXISTS detected_anomalies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  metric TEXT NOT NULL,
  platform TEXT,
  date DATE NOT NULL,
  value NUMERIC,
  expected_value NUMERIC,
  deviation NUMERIC,
  anomaly_type TEXT CHECK (anomaly_type IN ('spike', 'drop', 'trend_change', 'outlier')),
  severity TEXT CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  algorithm TEXT,
  confidence NUMERIC,
  is_acknowledged BOOLEAN DEFAULT false,
  acknowledged_at TIMESTAMPTZ,
  acknowledged_by TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_detected_anomalies_org_date
  ON detected_anomalies(org_id, date DESC);

CREATE INDEX IF NOT EXISTS idx_detected_anomalies_severity
  ON detected_anomalies(severity, created_at DESC) WHERE NOT is_acknowledged;

-- ============================================================================
-- 3. Fix update_org_cohort_attributes to match existing cohort_benchmarks schema
-- ============================================================================
CREATE OR REPLACE FUNCTION update_org_cohort_attributes()
RETURNS INTEGER AS $$
DECLARE
  rows_updated INTEGER := 0;
BEGIN
  -- Update orgs with cohort classification based on spend tier and industry
  UPDATE orgs o
  SET
    cohort_key = COALESCE(
      (SELECT
        COALESCE(o.industry, 'unknown') || '_' ||
        CASE
          WHEN COALESCE(total_spend, 0) < 1000 THEN 'small'
          WHEN COALESCE(total_spend, 0) < 10000 THEN 'medium'
          ELSE 'large'
        END
      FROM (
        SELECT
          SUM(metric_value) as total_spend
        FROM normalized_metrics_unified nmu
        WHERE nmu.org_id = o.org_id
          AND nmu.metric_type = 'spend'
          AND nmu.date >= CURRENT_DATE - INTERVAL '30 days'
      ) spend_calc
      ),
      'uncategorized'
    ),
    cohort_updated_at = NOW()
  WHERE o.org_id NOT IN ('maintenance', 'system');

  GET DIAGNOSTICS rows_updated = ROW_COUNT;
  RETURN rows_updated;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- 4. Fix calculate_cohort_benchmarks to match existing schema
-- Uses existing columns: cpa_p25, cpa_p50, cpa_p75, roas_p50, etc.
-- ============================================================================
CREATE OR REPLACE FUNCTION calculate_cohort_benchmarks()
RETURNS INTEGER AS $$
DECLARE
  rows_updated INTEGER := 0;
BEGIN
  -- Calculate and upsert cohort benchmarks using existing schema
  INSERT INTO cohort_benchmarks (
    cohort_key, industry, org_count,
    cpa_p25, cpa_p50, cpa_p75, cpa_p90,
    roas_p25, roas_p50, roas_p75, roas_p90,
    last_calculated_at
  )
  SELECT
    o.cohort_key,
    o.industry,
    COUNT(DISTINCT o.org_id) as org_count,
    PERCENTILE_CONT(0.25) WITHIN GROUP (ORDER BY metrics.cpa) as cpa_p25,
    PERCENTILE_CONT(0.50) WITHIN GROUP (ORDER BY metrics.cpa) as cpa_p50,
    PERCENTILE_CONT(0.75) WITHIN GROUP (ORDER BY metrics.cpa) as cpa_p75,
    PERCENTILE_CONT(0.90) WITHIN GROUP (ORDER BY metrics.cpa) as cpa_p90,
    PERCENTILE_CONT(0.25) WITHIN GROUP (ORDER BY metrics.roas) as roas_p25,
    PERCENTILE_CONT(0.50) WITHIN GROUP (ORDER BY metrics.roas) as roas_p50,
    PERCENTILE_CONT(0.75) WITHIN GROUP (ORDER BY metrics.roas) as roas_p75,
    PERCENTILE_CONT(0.90) WITHIN GROUP (ORDER BY metrics.roas) as roas_p90,
    NOW()
  FROM orgs o
  LEFT JOIN LATERAL (
    SELECT
      CASE
        WHEN SUM(CASE WHEN metric_type = 'conversions' THEN metric_value ELSE 0 END) > 0
        THEN SUM(CASE WHEN metric_type = 'spend' THEN metric_value ELSE 0 END) /
             NULLIF(SUM(CASE WHEN metric_type = 'conversions' THEN metric_value ELSE 0 END), 0)
        ELSE NULL
      END as cpa,
      CASE
        WHEN SUM(CASE WHEN metric_type = 'spend' THEN metric_value ELSE 0 END) > 0
        THEN SUM(CASE WHEN metric_type = 'revenue' THEN metric_value ELSE 0 END) /
             NULLIF(SUM(CASE WHEN metric_type = 'spend' THEN metric_value ELSE 0 END), 0)
        ELSE NULL
      END as roas
    FROM normalized_metrics_unified nmu
    WHERE nmu.org_id = o.org_id
      AND nmu.date >= CURRENT_DATE - INTERVAL '30 days'
  ) metrics ON true
  WHERE o.cohort_key IS NOT NULL
    AND o.org_id NOT IN ('maintenance', 'system')
  GROUP BY o.cohort_key, o.industry
  ON CONFLICT (cohort_key)
  DO UPDATE SET
    industry = EXCLUDED.industry,
    org_count = EXCLUDED.org_count,
    cpa_p25 = EXCLUDED.cpa_p25,
    cpa_p50 = EXCLUDED.cpa_p50,
    cpa_p75 = EXCLUDED.cpa_p75,
    cpa_p90 = EXCLUDED.cpa_p90,
    roas_p25 = EXCLUDED.roas_p25,
    roas_p50 = EXCLUDED.roas_p50,
    roas_p75 = EXCLUDED.roas_p75,
    roas_p90 = EXCLUDED.roas_p90,
    last_calculated_at = NOW();

  GET DIAGNOSTICS rows_updated = ROW_COUNT;
  RETURN rows_updated;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- 5. Fix calculate_signal_correlations to NOT use org_id
-- (existing table is for aggregate correlations, not per-org)
-- ============================================================================
CREATE OR REPLACE FUNCTION calculate_signal_correlations()
RETURNS INTEGER AS $$
DECLARE
  rows_updated INTEGER := 0;
BEGIN
  -- Calculate aggregate signal correlations (not per-org)
  INSERT INTO signal_performance_correlations (
    signal_source, signal_metric, signal_label, performance_metric,
    correlation_coefficient, correlation_strength, sample_size, last_calculated_at
  )
  SELECT
    es.source as signal_source,
    es.metric as signal_metric,
    es.label as signal_label,
    'roas' as performance_metric,
    CORR(es.value::numeric, perf.roas) as correlation_coefficient,
    CASE
      WHEN ABS(CORR(es.value::numeric, perf.roas)) >= 0.7 THEN 'strong'
      WHEN ABS(CORR(es.value::numeric, perf.roas)) >= 0.4 THEN 'moderate'
      WHEN ABS(CORR(es.value::numeric, perf.roas)) >= 0.2 THEN 'weak'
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
  ) perf ON es.org_id = perf.org_id AND es.date = perf.date
  WHERE es.date >= CURRENT_DATE - INTERVAL '90 days'
    AND perf.roas IS NOT NULL
  GROUP BY es.source, es.metric, es.label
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
    -- external_signals table may not exist yet
    RETURN 0;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- 6. Fix calculate_health_check_conversion_analytics to not use stripe_customer_id
-- (simplify to not depend on stripe integration)
-- ============================================================================
CREATE OR REPLACE FUNCTION calculate_health_check_conversion_analytics()
RETURNS INTEGER AS $$
DECLARE
  rows_updated INTEGER := 0;
BEGIN
  -- Calculate conversion analytics by segment (simplified without Stripe LTV)
  INSERT INTO health_check_conversion_analytics
    (segment_key, total_health_checks, converted_count, conversion_rate, avg_time_to_conversion_hours, calculated_at)
  SELECT
    COALESCE(segment, 'unknown') as segment_key,
    COUNT(*) as total_health_checks,
    COUNT(converted_org_id) as converted_count,
    CASE WHEN COUNT(*) > 0 THEN COUNT(converted_org_id)::NUMERIC / COUNT(*)::NUMERIC ELSE 0 END as conversion_rate,
    AVG(EXTRACT(EPOCH FROM (converted_at - created_at)) / 3600) FILTER (WHERE converted_at IS NOT NULL) as avg_time_to_conversion_hours,
    NOW()
  FROM public_health_checks
  GROUP BY COALESCE(segment, 'unknown')
  ON CONFLICT (segment_key)
  DO UPDATE SET
    total_health_checks = EXCLUDED.total_health_checks,
    converted_count = EXCLUDED.converted_count,
    conversion_rate = EXCLUDED.conversion_rate,
    avg_time_to_conversion_hours = EXCLUDED.avg_time_to_conversion_hours,
    calculated_at = NOW();

  GET DIAGNOSTICS rows_updated = ROW_COUNT;
  RETURN rows_updated;
END;
$$ LANGUAGE plpgsql;
