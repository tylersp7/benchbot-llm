-- Migration: 083_recommendation_outcome_tracking
-- Description: Track recommendation effectiveness by measuring metric changes
-- Created: 2024-12-31
--
-- Purpose:
-- When users receive recommendations, we want to measure whether acting on them
-- actually improves their metrics. This creates a feedback loop to:
-- 1. Calculate success rate per recommendation type
-- 2. Rank recommendations by historical effectiveness
-- 3. Improve recommendation quality over time

-- ============================================================================
-- RECOMMENDATION INTERACTIONS TABLE
-- ============================================================================
-- Tracks user interactions with recommendations (view, click, dismiss, act)

CREATE TABLE IF NOT EXISTS recommendation_interactions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,

  -- Recommendation identification
  recommendation_id TEXT NOT NULL,  -- Unique ID from recommendation engine
  recommendation_type TEXT NOT NULL,  -- 'budget_reallocation', 'pause_campaign', 'increase_bid', etc.
  recommendation_category TEXT,  -- 'efficiency', 'growth', 'cost_reduction', etc.
  platform TEXT,  -- 'google_ads', 'meta_ads', etc.

  -- Interaction details
  interaction_type TEXT NOT NULL CHECK (interaction_type IN ('viewed', 'clicked', 'dismissed', 'acted_upon')),
  interaction_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- Context at time of recommendation
  context_metrics JSONB,  -- Metrics snapshot when recommendation was shown
  recommendation_details JSONB,  -- The full recommendation payload

  -- Outcome tracking (filled in later by cron)
  outcome_measured_at TIMESTAMPTZ,
  outcome_metrics JSONB,  -- Metrics 7 days after action
  metric_change_percent NUMERIC(10,4),  -- Primary metric change
  was_successful BOOLEAN,  -- Did metrics improve in the expected direction?

  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for querying
CREATE INDEX IF NOT EXISTS idx_rec_interactions_org
  ON recommendation_interactions(org_id, interaction_at DESC);

CREATE INDEX IF NOT EXISTS idx_rec_interactions_type
  ON recommendation_interactions(recommendation_type, interaction_type);

CREATE INDEX IF NOT EXISTS idx_rec_interactions_pending_outcome
  ON recommendation_interactions(interaction_at)
  WHERE interaction_type = 'acted_upon' AND outcome_measured_at IS NULL;

-- ============================================================================
-- RECOMMENDATION EFFECTIVENESS AGGREGATE TABLE
-- ============================================================================
-- Pre-aggregated success rates for fast recommendation ranking

CREATE TABLE IF NOT EXISTS recommendation_effectiveness (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),

  -- Grouping dimensions
  recommendation_type TEXT NOT NULL,
  industry TEXT,  -- NULL means global
  platform TEXT,  -- NULL means cross-platform

  -- Effectiveness metrics
  total_shown INTEGER NOT NULL DEFAULT 0,
  total_clicked INTEGER NOT NULL DEFAULT 0,
  total_acted_upon INTEGER NOT NULL DEFAULT 0,
  total_measured INTEGER NOT NULL DEFAULT 0,
  total_successful INTEGER NOT NULL DEFAULT 0,

  -- Calculated rates
  click_rate NUMERIC(5,4),  -- clicked / shown
  action_rate NUMERIC(5,4),  -- acted_upon / clicked
  success_rate NUMERIC(5,4),  -- successful / measured

  -- Average impact when successful
  avg_metric_improvement NUMERIC(10,4),

  -- Confidence in the success rate (based on sample size)
  confidence_score NUMERIC(5,4),  -- Higher with more samples

  last_calculated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Unique index with COALESCE for nullable columns
CREATE UNIQUE INDEX IF NOT EXISTS idx_rec_effectiveness_unique
  ON recommendation_effectiveness(recommendation_type, COALESCE(industry, ''), COALESCE(platform, ''));

CREATE INDEX IF NOT EXISTS idx_rec_effectiveness_lookup
  ON recommendation_effectiveness(recommendation_type, industry, platform);

-- ============================================================================
-- FUNCTION: Calculate recommendation effectiveness
-- ============================================================================

CREATE OR REPLACE FUNCTION calculate_recommendation_effectiveness()
RETURNS INTEGER AS $$
DECLARE
  rows_updated INTEGER := 0;
BEGIN
  -- Aggregate by recommendation_type, industry, platform
  INSERT INTO recommendation_effectiveness (
    recommendation_type, industry, platform,
    total_shown, total_clicked, total_acted_upon, total_measured, total_successful,
    click_rate, action_rate, success_rate, avg_metric_improvement, confidence_score,
    last_calculated_at
  )
  SELECT
    ri.recommendation_type,
    u.industry,
    ri.platform,
    COUNT(*) FILTER (WHERE ri.interaction_type = 'viewed') as total_shown,
    COUNT(*) FILTER (WHERE ri.interaction_type = 'clicked') as total_clicked,
    COUNT(*) FILTER (WHERE ri.interaction_type = 'acted_upon') as total_acted_upon,
    COUNT(*) FILTER (WHERE ri.outcome_measured_at IS NOT NULL) as total_measured,
    COUNT(*) FILTER (WHERE ri.was_successful = true) as total_successful,
    -- Click rate
    CASE
      WHEN COUNT(*) FILTER (WHERE ri.interaction_type = 'viewed') > 0
      THEN COUNT(*) FILTER (WHERE ri.interaction_type = 'clicked')::numeric /
           COUNT(*) FILTER (WHERE ri.interaction_type = 'viewed')
      ELSE NULL
    END as click_rate,
    -- Action rate
    CASE
      WHEN COUNT(*) FILTER (WHERE ri.interaction_type = 'clicked') > 0
      THEN COUNT(*) FILTER (WHERE ri.interaction_type = 'acted_upon')::numeric /
           COUNT(*) FILTER (WHERE ri.interaction_type = 'clicked')
      ELSE NULL
    END as action_rate,
    -- Success rate
    CASE
      WHEN COUNT(*) FILTER (WHERE ri.outcome_measured_at IS NOT NULL) > 0
      THEN COUNT(*) FILTER (WHERE ri.was_successful = true)::numeric /
           COUNT(*) FILTER (WHERE ri.outcome_measured_at IS NOT NULL)
      ELSE NULL
    END as success_rate,
    -- Average improvement
    AVG(ri.metric_change_percent) FILTER (WHERE ri.was_successful = true) as avg_metric_improvement,
    -- Confidence score (sigmoid function of sample size, peaks at ~50 samples)
    1 - EXP(-COUNT(*) FILTER (WHERE ri.outcome_measured_at IS NOT NULL)::numeric / 20) as confidence_score,
    NOW() as last_calculated_at
  FROM recommendation_interactions ri
  JOIN orgs o ON ri.org_id = o.id
  LEFT JOIN user_onboarding_answers u ON o.id = u.org_id
  WHERE ri.interaction_at > NOW() - INTERVAL '90 days'
  GROUP BY ri.recommendation_type, u.industry, ri.platform
  ON CONFLICT (recommendation_type, COALESCE(industry, ''), COALESCE(platform, ''))
  DO UPDATE SET
    total_shown = EXCLUDED.total_shown,
    total_clicked = EXCLUDED.total_clicked,
    total_acted_upon = EXCLUDED.total_acted_upon,
    total_measured = EXCLUDED.total_measured,
    total_successful = EXCLUDED.total_successful,
    click_rate = EXCLUDED.click_rate,
    action_rate = EXCLUDED.action_rate,
    success_rate = EXCLUDED.success_rate,
    avg_metric_improvement = EXCLUDED.avg_metric_improvement,
    confidence_score = EXCLUDED.confidence_score,
    last_calculated_at = NOW();

  GET DIAGNOSTICS rows_updated = ROW_COUNT;
  RETURN rows_updated;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- COMMENTS
-- ============================================================================

COMMENT ON TABLE recommendation_interactions IS
  'Tracks all user interactions with recommendations for outcome measurement';

COMMENT ON TABLE recommendation_effectiveness IS
  'Pre-aggregated success rates by recommendation type, industry, and platform';

COMMENT ON COLUMN recommendation_interactions.was_successful IS
  'True if acting on the recommendation improved the target metric';

COMMENT ON COLUMN recommendation_effectiveness.confidence_score IS
  'Confidence in success_rate based on sample size (0-1 scale)';
