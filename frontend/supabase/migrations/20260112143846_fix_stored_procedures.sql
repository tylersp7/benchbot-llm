-- Migration: Fix stored procedures to use org_id instead of id
-- Purpose: Stored procedures were referencing o.id but orgs table uses org_id as primary key
-- Related jobs: update-cohort-benchmarks, calculate-signal-correlations

-- ============================================================================
-- Create/Update cohort_benchmarks table if needed
-- ============================================================================
CREATE TABLE IF NOT EXISTS cohort_benchmarks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cohort_key TEXT NOT NULL,
  org_count INTEGER DEFAULT 0,
  avg_spend NUMERIC,
  avg_conversions NUMERIC,
  avg_revenue NUMERIC,
  avg_cpa NUMERIC,
  avg_roas NUMERIC,
  median_spend NUMERIC,
  median_cpa NUMERIC,
  p25_cpa NUMERIC,
  p75_cpa NUMERIC,
  calculated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(cohort_key)
);

-- ============================================================================
-- Create/Update signal_performance_correlations table if needed
-- ============================================================================
CREATE TABLE IF NOT EXISTS signal_performance_correlations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id TEXT REFERENCES orgs(org_id),
  signal_label TEXT NOT NULL,
  performance_metric TEXT NOT NULL,
  correlation_coefficient NUMERIC,
  correlation_strength TEXT CHECK (correlation_strength IN ('strong', 'moderate', 'weak', 'none')),
  sample_size INTEGER,
  calculated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(org_id, signal_label, performance_metric)
);

-- ============================================================================
-- update_org_cohort_attributes function
-- Updates cohort classification for orgs based on their characteristics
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
        CASE
          WHEN COALESCE(total_spend, 0) < 1000 THEN 'small'
          WHEN COALESCE(total_spend, 0) < 10000 THEN 'medium'
          ELSE 'large'
        END || '_' || COALESCE(industry, 'unknown')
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
-- calculate_cohort_benchmarks function
-- Calculates benchmark metrics for each cohort
-- ============================================================================
CREATE OR REPLACE FUNCTION calculate_cohort_benchmarks()
RETURNS INTEGER AS $$
DECLARE
  rows_updated INTEGER := 0;
BEGIN
  -- Upsert cohort benchmarks
  INSERT INTO cohort_benchmarks (cohort_key, org_count, avg_spend, avg_cpa, avg_roas, calculated_at)
  SELECT
    o.cohort_key,
    COUNT(DISTINCT o.org_id) as org_count,
    AVG(spend_stats.total_spend) as avg_spend,
    AVG(spend_stats.cpa) as avg_cpa,
    AVG(spend_stats.roas) as avg_roas,
    NOW()
  FROM orgs o
  LEFT JOIN LATERAL (
    SELECT
      SUM(CASE WHEN metric_type = 'spend' THEN metric_value ELSE 0 END) as total_spend,
      CASE
        WHEN SUM(CASE WHEN metric_type = 'conversions' THEN metric_value ELSE 0 END) > 0
        THEN SUM(CASE WHEN metric_type = 'spend' THEN metric_value ELSE 0 END) /
             SUM(CASE WHEN metric_type = 'conversions' THEN metric_value ELSE 0 END)
        ELSE NULL
      END as cpa,
      CASE
        WHEN SUM(CASE WHEN metric_type = 'spend' THEN metric_value ELSE 0 END) > 0
        THEN SUM(CASE WHEN metric_type = 'revenue' THEN metric_value ELSE 0 END) /
             SUM(CASE WHEN metric_type = 'spend' THEN metric_value ELSE 0 END)
        ELSE NULL
      END as roas
    FROM normalized_metrics_unified nmu
    WHERE nmu.org_id = o.org_id
      AND nmu.date >= CURRENT_DATE - INTERVAL '30 days'
  ) spend_stats ON true
  WHERE o.cohort_key IS NOT NULL
    AND o.org_id NOT IN ('maintenance', 'system')
  GROUP BY o.cohort_key
  ON CONFLICT (cohort_key)
  DO UPDATE SET
    org_count = EXCLUDED.org_count,
    avg_spend = EXCLUDED.avg_spend,
    avg_cpa = EXCLUDED.avg_cpa,
    avg_roas = EXCLUDED.avg_roas,
    calculated_at = NOW();

  GET DIAGNOSTICS rows_updated = ROW_COUNT;
  RETURN rows_updated;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- calculate_signal_correlations function
-- Calculates correlations between signals and performance metrics
-- ============================================================================
CREATE OR REPLACE FUNCTION calculate_signal_correlations()
RETURNS INTEGER AS $$
DECLARE
  rows_updated INTEGER := 0;
BEGIN
  -- Calculate signal correlations for each org
  INSERT INTO signal_performance_correlations
    (org_id, signal_label, performance_metric, correlation_coefficient, correlation_strength, sample_size, calculated_at)
  SELECT
    o.org_id,
    s.label as signal_label,
    'roas' as performance_metric,
    CORR(s.value::numeric, perf.roas) as correlation_coefficient,
    CASE
      WHEN ABS(CORR(s.value::numeric, perf.roas)) >= 0.7 THEN 'strong'
      WHEN ABS(CORR(s.value::numeric, perf.roas)) >= 0.4 THEN 'moderate'
      WHEN ABS(CORR(s.value::numeric, perf.roas)) >= 0.2 THEN 'weak'
      ELSE 'none'
    END as correlation_strength,
    COUNT(*) as sample_size,
    NOW()
  FROM orgs o
  CROSS JOIN LATERAL (
    SELECT DISTINCT label, date, value
    FROM external_signals es
    WHERE es.org_id = o.org_id
      AND es.date >= CURRENT_DATE - INTERVAL '90 days'
  ) s
  LEFT JOIN LATERAL (
    SELECT
      date,
      CASE
        WHEN SUM(CASE WHEN metric_type = 'spend' THEN metric_value ELSE 0 END) > 0
        THEN SUM(CASE WHEN metric_type = 'revenue' THEN metric_value ELSE 0 END) /
             SUM(CASE WHEN metric_type = 'spend' THEN metric_value ELSE 0 END)
        ELSE NULL
      END as roas
    FROM normalized_metrics_unified nmu
    WHERE nmu.org_id = o.org_id
      AND nmu.date = s.date
    GROUP BY date
  ) perf ON perf.date = s.date
  WHERE o.org_id NOT IN ('maintenance', 'system')
    AND perf.roas IS NOT NULL
  GROUP BY o.org_id, s.label
  HAVING COUNT(*) >= 7  -- Minimum sample size
  ON CONFLICT (org_id, signal_label, performance_metric)
  DO UPDATE SET
    correlation_coefficient = EXCLUDED.correlation_coefficient,
    correlation_strength = EXCLUDED.correlation_strength,
    sample_size = EXCLUDED.sample_size,
    calculated_at = NOW();

  GET DIAGNOSTICS rows_updated = ROW_COUNT;
  RETURN rows_updated;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- Add cohort columns to orgs table if not present
-- ============================================================================
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'orgs' AND column_name = 'cohort_key') THEN
    ALTER TABLE orgs ADD COLUMN cohort_key TEXT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'orgs' AND column_name = 'cohort_updated_at') THEN
    ALTER TABLE orgs ADD COLUMN cohort_updated_at TIMESTAMPTZ;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'orgs' AND column_name = 'industry') THEN
    ALTER TABLE orgs ADD COLUMN industry TEXT;
  END IF;
END $$;
