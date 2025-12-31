-- Migration: 086_similar_org_cohorts
-- Description: Similar organization cohort system for peer benchmarking
-- Created: 2024-12-31
--
-- Purpose:
-- Groups organizations into cohorts of similar businesses to provide
-- contextual benchmarking: "Orgs like yours average X" instead of
-- just industry-wide benchmarks.

-- ============================================================================
-- ORG COHORT ATTRIBUTES TABLE
-- ============================================================================
-- Pre-computed cohort membership for each org

CREATE TABLE IF NOT EXISTS org_cohort_attributes (
  org_id TEXT PRIMARY KEY REFERENCES orgs(org_id) ON DELETE CASCADE,

  -- Industry and geography
  industry TEXT,
  sub_industry TEXT,  -- More specific category if available
  geography TEXT,  -- 'us', 'eu', 'apac', 'global'

  -- Size/scale metrics
  monthly_spend_bucket TEXT,  -- '<1k', '1k-5k', '5k-10k', '10k-25k', '25k-50k', '50k-100k', '100k+'
  monthly_conversions_bucket TEXT,  -- '<50', '50-200', '200-500', '500-1k', '1k-5k', '5k+'

  -- Platform profile
  platform_mix TEXT,  -- 'google_only', 'meta_only', 'both', 'multi'
  primary_platform TEXT,

  -- Business characteristics
  primary_goal TEXT,  -- 'leads', 'purchases', 'awareness'
  business_model TEXT,  -- 'ecommerce', 'saas', 'services', 'local'
  seasonality_profile TEXT,  -- 'stable', 'seasonal', 'highly_seasonal'

  -- Maturity metrics
  months_active INTEGER,  -- How long they've been using the platform
  data_quality_score INTEGER,  -- 0-100, based on data completeness

  -- Cohort assignment (composite key for quick lookup)
  cohort_key TEXT GENERATED ALWAYS AS (
    COALESCE(industry, 'unknown') || '|' ||
    COALESCE(monthly_spend_bucket, 'unknown') || '|' ||
    COALESCE(platform_mix, 'unknown') || '|' ||
    COALESCE(primary_goal, 'unknown')
  ) STORED,

  last_updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_org_cohort_key
  ON org_cohort_attributes(cohort_key);

CREATE INDEX IF NOT EXISTS idx_org_cohort_industry
  ON org_cohort_attributes(industry, monthly_spend_bucket, platform_mix);

-- ============================================================================
-- COHORT BENCHMARKS TABLE
-- ============================================================================
-- Pre-aggregated metrics for each cohort

CREATE TABLE IF NOT EXISTS cohort_benchmarks (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),

  -- Cohort definition
  cohort_key TEXT NOT NULL,
  industry TEXT,
  monthly_spend_bucket TEXT,
  platform_mix TEXT,
  primary_goal TEXT,

  -- Cohort size
  org_count INTEGER NOT NULL DEFAULT 0,

  -- Performance percentiles
  cpa_p25 NUMERIC(18,2),
  cpa_p50 NUMERIC(18,2),
  cpa_p75 NUMERIC(18,2),
  cpa_p90 NUMERIC(18,2),

  roas_p25 NUMERIC(10,4),
  roas_p50 NUMERIC(10,4),
  roas_p75 NUMERIC(10,4),
  roas_p90 NUMERIC(10,4),

  ctr_p25 NUMERIC(10,4),
  ctr_p50 NUMERIC(10,4),
  ctr_p75 NUMERIC(10,4),
  ctr_p90 NUMERIC(10,4),

  cvr_p25 NUMERIC(10,4),
  cvr_p50 NUMERIC(10,4),
  cvr_p75 NUMERIC(10,4),
  cvr_p90 NUMERIC(10,4),

  -- Trend data (week-over-week averages)
  avg_cpa_trend_pct NUMERIC(10,4),  -- Positive = CPA increasing (bad)
  avg_roas_trend_pct NUMERIC(10,4),  -- Positive = ROAS increasing (good)

  -- Top performer characteristics (what do p90 orgs do differently?)
  top_performer_insights JSONB,

  last_calculated_at TIMESTAMPTZ DEFAULT NOW(),

  UNIQUE (cohort_key)
);

CREATE INDEX IF NOT EXISTS idx_cohort_benchmarks_lookup
  ON cohort_benchmarks(industry, monthly_spend_bucket, platform_mix);

-- ============================================================================
-- HELPER FUNCTION: Monthly spend to bucket
-- ============================================================================

CREATE OR REPLACE FUNCTION monthly_spend_to_bucket(spend NUMERIC) RETURNS TEXT AS $$
BEGIN
  IF spend IS NULL OR spend < 1000 THEN RETURN '<1k';
  ELSIF spend < 5000 THEN RETURN '1k-5k';
  ELSIF spend < 10000 THEN RETURN '5k-10k';
  ELSIF spend < 25000 THEN RETURN '10k-25k';
  ELSIF spend < 50000 THEN RETURN '25k-50k';
  ELSIF spend < 100000 THEN RETURN '50k-100k';
  ELSE RETURN '100k+';
  END IF;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- ============================================================================
-- HELPER FUNCTION: Monthly conversions to bucket
-- ============================================================================

CREATE OR REPLACE FUNCTION monthly_conversions_to_bucket(convs NUMERIC) RETURNS TEXT AS $$
BEGIN
  IF convs IS NULL OR convs < 50 THEN RETURN '<50';
  ELSIF convs < 200 THEN RETURN '50-200';
  ELSIF convs < 500 THEN RETURN '200-500';
  ELSIF convs < 1000 THEN RETURN '500-1k';
  ELSIF convs < 5000 THEN RETURN '1k-5k';
  ELSE RETURN '5k+';
  END IF;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- ============================================================================
-- FUNCTION: Update org cohort attributes
-- ============================================================================

CREATE OR REPLACE FUNCTION update_org_cohort_attributes()
RETURNS INTEGER AS $$
DECLARE
  rows_updated INTEGER := 0;
BEGIN
  INSERT INTO org_cohort_attributes (
    org_id, industry, sub_industry, geography,
    monthly_spend_bucket, monthly_conversions_bucket,
    platform_mix, primary_platform, primary_goal, business_model,
    months_active, data_quality_score, last_updated_at
  )
  SELECT
    o.id as org_id,
    u.industry,
    u.sub_industry,
    COALESCE(u.geography->>'label', 'global') as geography,

    -- Spend bucket from last 30 days
    monthly_spend_to_bucket(COALESCE(spend_data.monthly_spend, 0)),

    -- Conversions bucket from last 30 days
    monthly_conversions_to_bucket(COALESCE(conv_data.monthly_conversions, 0)),

    -- Platform mix
    CASE
      WHEN platform_data.has_google AND platform_data.has_meta AND platform_data.other_count > 0 THEN 'multi'
      WHEN platform_data.has_google AND platform_data.has_meta THEN 'both'
      WHEN platform_data.has_google THEN 'google_only'
      WHEN platform_data.has_meta THEN 'meta_only'
      ELSE 'other'
    END as platform_mix,

    -- Primary platform (by spend)
    platform_data.primary_platform,

    u.primary_goal,
    u.business_model,

    -- Months active
    EXTRACT(MONTH FROM AGE(NOW(), o.created_at))::INTEGER as months_active,

    -- Data quality score (simplified)
    CASE
      WHEN spend_data.monthly_spend > 0 AND conv_data.monthly_conversions > 0 THEN 80
      WHEN spend_data.monthly_spend > 0 THEN 50
      ELSE 20
    END as data_quality_score,

    NOW() as last_updated_at

  FROM orgs o
  LEFT JOIN user_onboarding_answers u ON o.id = u.org_id
  LEFT JOIN LATERAL (
    SELECT
      SUM(metric_value) as monthly_spend
    FROM normalized_metrics_unified
    WHERE org_id = o.id
      AND metric_type = 'spend'
      AND date >= CURRENT_DATE - INTERVAL '30 days'
  ) spend_data ON true
  LEFT JOIN LATERAL (
    SELECT
      SUM(metric_value) as monthly_conversions
    FROM normalized_metrics_unified
    WHERE org_id = o.id
      AND metric_type = 'conversions'
      AND date >= CURRENT_DATE - INTERVAL '30 days'
  ) conv_data ON true
  LEFT JOIN LATERAL (
    SELECT
      bool_or(platform = 'google_ads') as has_google,
      bool_or(platform = 'meta_ads') as has_meta,
      COUNT(DISTINCT platform) FILTER (WHERE platform NOT IN ('google_ads', 'meta_ads')) as other_count,
      (SELECT platform FROM normalized_metrics_unified
       WHERE org_id = o.id AND metric_type = 'spend' AND date >= CURRENT_DATE - INTERVAL '30 days'
       GROUP BY platform ORDER BY SUM(metric_value) DESC LIMIT 1) as primary_platform
    FROM normalized_metrics_unified
    WHERE org_id = o.id AND date >= CURRENT_DATE - INTERVAL '30 days'
  ) platform_data ON true
  WHERE o.created_at < NOW() - INTERVAL '7 days'  -- Exclude very new orgs

  ON CONFLICT (org_id) DO UPDATE SET
    industry = EXCLUDED.industry,
    sub_industry = EXCLUDED.sub_industry,
    geography = EXCLUDED.geography,
    monthly_spend_bucket = EXCLUDED.monthly_spend_bucket,
    monthly_conversions_bucket = EXCLUDED.monthly_conversions_bucket,
    platform_mix = EXCLUDED.platform_mix,
    primary_platform = EXCLUDED.primary_platform,
    primary_goal = EXCLUDED.primary_goal,
    business_model = EXCLUDED.business_model,
    months_active = EXCLUDED.months_active,
    data_quality_score = EXCLUDED.data_quality_score,
    last_updated_at = NOW();

  GET DIAGNOSTICS rows_updated = ROW_COUNT;
  RETURN rows_updated;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- FUNCTION: Calculate cohort benchmarks
-- ============================================================================

CREATE OR REPLACE FUNCTION calculate_cohort_benchmarks()
RETURNS INTEGER AS $$
DECLARE
  rows_updated INTEGER := 0;
BEGIN
  INSERT INTO cohort_benchmarks (
    cohort_key, industry, monthly_spend_bucket, platform_mix, primary_goal,
    org_count,
    cpa_p25, cpa_p50, cpa_p75, cpa_p90,
    roas_p25, roas_p50, roas_p75, roas_p90,
    ctr_p25, ctr_p50, ctr_p75, ctr_p90,
    cvr_p25, cvr_p50, cvr_p75, cvr_p90,
    last_calculated_at
  )
  SELECT
    c.cohort_key,
    c.industry,
    c.monthly_spend_bucket,
    c.platform_mix,
    c.primary_goal,
    COUNT(DISTINCT c.org_id) as org_count,

    -- CPA percentiles
    PERCENTILE_CONT(0.25) WITHIN GROUP (ORDER BY metrics.cpa) as cpa_p25,
    PERCENTILE_CONT(0.50) WITHIN GROUP (ORDER BY metrics.cpa) as cpa_p50,
    PERCENTILE_CONT(0.75) WITHIN GROUP (ORDER BY metrics.cpa) as cpa_p75,
    PERCENTILE_CONT(0.90) WITHIN GROUP (ORDER BY metrics.cpa) as cpa_p90,

    -- ROAS percentiles
    PERCENTILE_CONT(0.25) WITHIN GROUP (ORDER BY metrics.roas) as roas_p25,
    PERCENTILE_CONT(0.50) WITHIN GROUP (ORDER BY metrics.roas) as roas_p50,
    PERCENTILE_CONT(0.75) WITHIN GROUP (ORDER BY metrics.roas) as roas_p75,
    PERCENTILE_CONT(0.90) WITHIN GROUP (ORDER BY metrics.roas) as roas_p90,

    -- CTR percentiles
    PERCENTILE_CONT(0.25) WITHIN GROUP (ORDER BY metrics.ctr) as ctr_p25,
    PERCENTILE_CONT(0.50) WITHIN GROUP (ORDER BY metrics.ctr) as ctr_p50,
    PERCENTILE_CONT(0.75) WITHIN GROUP (ORDER BY metrics.ctr) as ctr_p75,
    PERCENTILE_CONT(0.90) WITHIN GROUP (ORDER BY metrics.ctr) as ctr_p90,

    -- CVR percentiles
    PERCENTILE_CONT(0.25) WITHIN GROUP (ORDER BY metrics.cvr) as cvr_p25,
    PERCENTILE_CONT(0.50) WITHIN GROUP (ORDER BY metrics.cvr) as cvr_p50,
    PERCENTILE_CONT(0.75) WITHIN GROUP (ORDER BY metrics.cvr) as cvr_p75,
    PERCENTILE_CONT(0.90) WITHIN GROUP (ORDER BY metrics.cvr) as cvr_p90,

    NOW() as last_calculated_at

  FROM org_cohort_attributes c
  CROSS JOIN LATERAL (
    SELECT
      SUM(CASE WHEN m.metric_type = 'cpa' THEN m.metric_value END) /
        NULLIF(COUNT(DISTINCT m.date) FILTER (WHERE m.metric_type = 'cpa'), 0) as cpa,
      SUM(CASE WHEN m.metric_type = 'roas' THEN m.metric_value END) /
        NULLIF(COUNT(DISTINCT m.date) FILTER (WHERE m.metric_type = 'roas'), 0) as roas,
      SUM(CASE WHEN m.metric_type = 'ctr' THEN m.metric_value END) /
        NULLIF(COUNT(DISTINCT m.date) FILTER (WHERE m.metric_type = 'ctr'), 0) as ctr,
      SUM(CASE WHEN m.metric_type = 'cvr' THEN m.metric_value END) /
        NULLIF(COUNT(DISTINCT m.date) FILTER (WHERE m.metric_type = 'cvr'), 0) as cvr
    FROM normalized_metrics_unified m
    WHERE m.org_id = c.org_id
      AND m.date >= CURRENT_DATE - INTERVAL '30 days'
  ) metrics
  WHERE c.data_quality_score >= 50  -- Only include orgs with decent data
  GROUP BY c.cohort_key, c.industry, c.monthly_spend_bucket, c.platform_mix, c.primary_goal
  HAVING COUNT(DISTINCT c.org_id) >= 5  -- Minimum cohort size

  ON CONFLICT (cohort_key) DO UPDATE SET
    org_count = EXCLUDED.org_count,
    cpa_p25 = EXCLUDED.cpa_p25, cpa_p50 = EXCLUDED.cpa_p50,
    cpa_p75 = EXCLUDED.cpa_p75, cpa_p90 = EXCLUDED.cpa_p90,
    roas_p25 = EXCLUDED.roas_p25, roas_p50 = EXCLUDED.roas_p50,
    roas_p75 = EXCLUDED.roas_p75, roas_p90 = EXCLUDED.roas_p90,
    ctr_p25 = EXCLUDED.ctr_p25, ctr_p50 = EXCLUDED.ctr_p50,
    ctr_p75 = EXCLUDED.ctr_p75, ctr_p90 = EXCLUDED.ctr_p90,
    cvr_p25 = EXCLUDED.cvr_p25, cvr_p50 = EXCLUDED.cvr_p50,
    cvr_p75 = EXCLUDED.cvr_p75, cvr_p90 = EXCLUDED.cvr_p90,
    last_calculated_at = NOW();

  GET DIAGNOSTICS rows_updated = ROW_COUNT;
  RETURN rows_updated;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- FUNCTION: Get cohort benchmark for an org
-- ============================================================================

CREATE OR REPLACE FUNCTION get_cohort_benchmark(p_org_id UUID)
RETURNS TABLE (
  cohort_key TEXT,
  org_count INTEGER,
  cpa_p50 NUMERIC,
  roas_p50 NUMERIC,
  ctr_p50 NUMERIC,
  cvr_p50 NUMERIC,
  your_cpa_percentile INTEGER,
  your_roas_percentile INTEGER
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    cb.cohort_key,
    cb.org_count,
    cb.cpa_p50,
    cb.roas_p50,
    cb.ctr_p50,
    cb.cvr_p50,
    -- Calculate which percentile the org falls into
    CASE
      WHEN org_cpa <= cb.cpa_p25 THEN 25
      WHEN org_cpa <= cb.cpa_p50 THEN 50
      WHEN org_cpa <= cb.cpa_p75 THEN 75
      ELSE 90
    END::INTEGER as your_cpa_percentile,
    CASE
      WHEN org_roas >= cb.roas_p90 THEN 90
      WHEN org_roas >= cb.roas_p75 THEN 75
      WHEN org_roas >= cb.roas_p50 THEN 50
      ELSE 25
    END::INTEGER as your_roas_percentile
  FROM org_cohort_attributes oca
  JOIN cohort_benchmarks cb ON oca.cohort_key = cb.cohort_key
  CROSS JOIN LATERAL (
    SELECT
      AVG(metric_value) FILTER (WHERE metric_type = 'cpa') as org_cpa,
      AVG(metric_value) FILTER (WHERE metric_type = 'roas') as org_roas
    FROM normalized_metrics_unified
    WHERE org_id = p_org_id
      AND date >= CURRENT_DATE - INTERVAL '30 days'
  ) org_metrics
  WHERE oca.org_id = p_org_id;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- COMMENTS
-- ============================================================================

COMMENT ON TABLE org_cohort_attributes IS
  'Pre-computed cohort membership for each organization';

COMMENT ON TABLE cohort_benchmarks IS
  'Aggregated performance benchmarks for each cohort';

COMMENT ON FUNCTION get_cohort_benchmark IS
  'Returns cohort benchmark data for a specific org, including their percentile position';

