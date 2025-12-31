-- Migration: 087_external_signal_attribution
-- Description: Correlate external signals with performance changes for attribution
-- Created: 2024-12-31
--
-- Purpose:
-- Track how external signals (economic indicators, trends, etc.) correlate with
-- performance changes. This enables:
-- 1. Explaining performance changes ("CPA rose because of holiday competition")
-- 2. Adjusting forecasts based on upcoming signals
-- 3. Identifying which signals matter most per industry

-- ============================================================================
-- SIGNAL PERFORMANCE CORRELATIONS TABLE
-- ============================================================================
-- Tracks correlation between external signals and performance metrics

CREATE TABLE IF NOT EXISTS signal_performance_correlations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),

  -- Signal identification
  signal_source TEXT NOT NULL,  -- 'fred', 'gtrends', 'calendar', etc.
  signal_metric TEXT NOT NULL,  -- The specific signal metric
  signal_label TEXT NOT NULL,   -- Human-readable signal name

  -- Performance metric
  performance_metric TEXT NOT NULL,  -- 'cpa', 'roas', 'ctr', 'conversions', etc.

  -- Grouping dimensions
  industry TEXT,  -- NULL means cross-industry
  platform TEXT,  -- NULL means cross-platform

  -- Correlation metrics
  correlation_coefficient NUMERIC(5,4),  -- -1 to 1, Pearson correlation
  correlation_strength TEXT,  -- 'strong', 'moderate', 'weak', 'none'
  lag_days INTEGER DEFAULT 0,  -- Days of lag (signal precedes metric)

  -- Statistical confidence
  p_value NUMERIC(10,8),
  sample_size INTEGER NOT NULL DEFAULT 0,
  confidence_level TEXT,  -- 'high', 'medium', 'low'

  -- Directionality
  relationship_type TEXT,  -- 'positive', 'negative', 'nonlinear'
  typical_impact_pct NUMERIC(10,4),  -- Average % change in metric when signal moves

  -- Examples for explanation
  example_explanation TEXT,  -- "When consumer confidence rises 5%, CPA typically drops 3%"

  last_calculated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Unique index with COALESCE for nullable columns
CREATE UNIQUE INDEX IF NOT EXISTS idx_signal_corr_unique
  ON signal_performance_correlations(signal_source, signal_metric, performance_metric, COALESCE(industry, ''), COALESCE(platform, ''), lag_days);

CREATE INDEX IF NOT EXISTS idx_signal_corr_lookup
  ON signal_performance_correlations(performance_metric, industry, platform)
  WHERE correlation_strength IN ('strong', 'moderate');

CREATE INDEX IF NOT EXISTS idx_signal_corr_source
  ON signal_performance_correlations(signal_source, signal_metric);

-- ============================================================================
-- PERFORMANCE ATTRIBUTIONS TABLE
-- ============================================================================
-- Records attribution explanations for performance changes

CREATE TABLE IF NOT EXISTS performance_attributions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,

  -- Time period
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,

  -- Performance change being explained
  metric_type TEXT NOT NULL,
  metric_value NUMERIC(18,4) NOT NULL,
  previous_value NUMERIC(18,4),
  change_pct NUMERIC(10,4),

  -- Attribution breakdown
  attributions JSONB NOT NULL,
  -- Structure: [{
  --   factor: 'external_signal' | 'internal_action' | 'seasonal' | 'unexplained',
  --   source: 'fred' | 'gtrends' | 'recommendation_acted' | etc.,
  --   label: 'Consumer Confidence Index',
  --   contribution_pct: 35.5,  -- % of change attributed to this factor
  --   explanation: 'Consumer confidence dropped 4%, historically correlated with CPA increases'
  -- }]

  -- Summary
  primary_driver TEXT,  -- The main attribution factor
  confidence_score NUMERIC(5,4),  -- Overall confidence in attribution

  created_at TIMESTAMPTZ DEFAULT NOW(),

  UNIQUE (org_id, period_start, period_end, metric_type)
);

CREATE INDEX IF NOT EXISTS idx_perf_attr_org
  ON performance_attributions(org_id, period_end DESC);

CREATE INDEX IF NOT EXISTS idx_perf_attr_lookup
  ON performance_attributions(org_id, metric_type, period_end DESC);

-- ============================================================================
-- FUNCTION: Calculate signal correlations
-- ============================================================================

CREATE OR REPLACE FUNCTION calculate_signal_correlations()
RETURNS INTEGER AS $$
DECLARE
  rows_updated INTEGER := 0;
BEGIN
  -- Calculate correlations between external signals and performance metrics
  INSERT INTO signal_performance_correlations (
    signal_source, signal_metric, signal_label,
    performance_metric, industry, platform,
    correlation_coefficient, correlation_strength, lag_days,
    sample_size, confidence_level, relationship_type,
    typical_impact_pct, example_explanation,
    last_calculated_at
  )
  WITH signal_metric_pairs AS (
    -- Join external signals with org performance metrics
    SELECT
      es.source as signal_source,
      es.metric as signal_metric,
      es.label as signal_label,
      es.value as signal_value,
      es.ts as signal_date,
      m.metric_type as performance_metric,
      m.metric_value as performance_value,
      m.date as performance_date,
      u.industry,
      m.platform
    FROM ext_signals es
    JOIN ext_fetch_runs fr ON es.run_id = fr.id
    JOIN orgs o ON fr.org_id = o.id
    JOIN normalized_metrics_unified m ON o.id = m.org_id
      AND m.date BETWEEN es.ts - INTERVAL '7 days' AND es.ts + INTERVAL '7 days'
    LEFT JOIN user_onboarding_answers u ON o.id = u.org_id
    WHERE es.value IS NOT NULL
      AND m.metric_value IS NOT NULL
      AND es.ts > NOW() - INTERVAL '180 days'
  ),
  correlations AS (
    SELECT
      signal_source,
      signal_metric,
      MAX(signal_label) as signal_label,
      performance_metric,
      industry,
      platform,
      CORR(signal_value, performance_value) as correlation_coefficient,
      COUNT(*) as sample_size,
      AVG(performance_value) as avg_performance,
      STDDEV(performance_value) as stddev_performance
    FROM signal_metric_pairs
    GROUP BY signal_source, signal_metric, performance_metric, industry, platform
    HAVING COUNT(*) >= 20  -- Minimum sample size
  )
  SELECT
    signal_source,
    signal_metric,
    signal_label,
    performance_metric,
    industry,
    platform,
    correlation_coefficient,
    CASE
      WHEN ABS(correlation_coefficient) >= 0.7 THEN 'strong'
      WHEN ABS(correlation_coefficient) >= 0.4 THEN 'moderate'
      WHEN ABS(correlation_coefficient) >= 0.2 THEN 'weak'
      ELSE 'none'
    END as correlation_strength,
    0 as lag_days,  -- Simplified - no lag analysis for now
    sample_size,
    CASE
      WHEN sample_size >= 100 THEN 'high'
      WHEN sample_size >= 50 THEN 'medium'
      ELSE 'low'
    END as confidence_level,
    CASE
      WHEN correlation_coefficient >= 0.2 THEN 'positive'
      WHEN correlation_coefficient <= -0.2 THEN 'negative'
      ELSE 'nonlinear'
    END as relationship_type,
    -- Approximate impact: 1 stddev of signal = X% change in metric
    CASE
      WHEN avg_performance > 0 THEN (stddev_performance / avg_performance) * 100 * ABS(correlation_coefficient)
      ELSE NULL
    END as typical_impact_pct,
    -- Generate explanation template
    CASE
      WHEN correlation_coefficient >= 0.4 THEN
        'When ' || signal_label || ' increases, ' || performance_metric || ' tends to increase'
      WHEN correlation_coefficient <= -0.4 THEN
        'When ' || signal_label || ' increases, ' || performance_metric || ' tends to decrease'
      ELSE NULL
    END as example_explanation,
    NOW() as last_calculated_at
  FROM correlations
  WHERE ABS(correlation_coefficient) >= 0.2  -- Only store meaningful correlations

  ON CONFLICT (signal_source, signal_metric, performance_metric, COALESCE(industry, ''), COALESCE(platform, ''), lag_days)
  DO UPDATE SET
    signal_label = EXCLUDED.signal_label,
    correlation_coefficient = EXCLUDED.correlation_coefficient,
    correlation_strength = EXCLUDED.correlation_strength,
    sample_size = EXCLUDED.sample_size,
    confidence_level = EXCLUDED.confidence_level,
    relationship_type = EXCLUDED.relationship_type,
    typical_impact_pct = EXCLUDED.typical_impact_pct,
    example_explanation = EXCLUDED.example_explanation,
    last_calculated_at = NOW();

  GET DIAGNOSTICS rows_updated = ROW_COUNT;
  RETURN rows_updated;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- FUNCTION: Get top signal correlations for a metric
-- ============================================================================

CREATE OR REPLACE FUNCTION get_top_signal_correlations(
  p_metric_type TEXT,
  p_industry TEXT DEFAULT NULL,
  p_platform TEXT DEFAULT NULL,
  p_limit INTEGER DEFAULT 5
) RETURNS TABLE (
  signal_source TEXT,
  signal_metric TEXT,
  signal_label TEXT,
  correlation_coefficient NUMERIC,
  correlation_strength TEXT,
  typical_impact_pct NUMERIC,
  example_explanation TEXT
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    sc.signal_source,
    sc.signal_metric,
    sc.signal_label,
    sc.correlation_coefficient,
    sc.correlation_strength,
    sc.typical_impact_pct,
    sc.example_explanation
  FROM signal_performance_correlations sc
  WHERE sc.performance_metric = p_metric_type
    AND (sc.industry = p_industry OR sc.industry IS NULL)
    AND (sc.platform = p_platform OR sc.platform IS NULL)
    AND sc.correlation_strength IN ('strong', 'moderate')
  ORDER BY
    CASE WHEN sc.industry = p_industry THEN 0 ELSE 1 END,
    CASE WHEN sc.platform = p_platform THEN 0 ELSE 1 END,
    ABS(sc.correlation_coefficient) DESC
  LIMIT p_limit;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- COMMENTS
-- ============================================================================

COMMENT ON TABLE signal_performance_correlations IS
  'Correlations between external signals and org performance metrics';

COMMENT ON TABLE performance_attributions IS
  'Explains performance changes by attributing to various factors';

COMMENT ON COLUMN signal_performance_correlations.correlation_coefficient IS
  'Pearson correlation coefficient (-1 to 1)';

COMMENT ON COLUMN signal_performance_correlations.typical_impact_pct IS
  'Estimated % impact on performance metric when signal moves by 1 std dev';

