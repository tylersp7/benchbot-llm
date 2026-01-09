-- Migration: 098_activation_metrics
-- Description: Track time-to-first-insight activation metrics per org
-- Created: 2025-01-09
--
-- Purpose:
-- Measures how quickly users progress through the activation funnel:
-- 1. Org created (already tracked in orgs.created_at)
-- 2. First data source connected
-- 3. First sync completed
-- 4. First recommendation viewed
--
-- The time_to_first_insight_seconds measures the duration from org creation
-- to when the user first views a recommendation (the "aha moment").

CREATE TABLE IF NOT EXISTS activation_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id TEXT NOT NULL UNIQUE REFERENCES orgs(org_id) ON DELETE CASCADE,

  -- Milestone timestamps
  first_connection_at TIMESTAMPTZ,      -- When first data source was connected
  first_sync_at TIMESTAMPTZ,            -- When first successful sync completed
  first_recommendation_viewed_at TIMESTAMPTZ,  -- When first recommendation was viewed

  -- Calculated metrics (updated on each milestone)
  time_to_first_connection_seconds INTEGER,  -- org created -> first connection
  time_to_first_sync_seconds INTEGER,        -- org created -> first sync
  time_to_first_insight_seconds INTEGER,     -- org created -> first rec viewed

  -- Metadata
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index for querying orgs without activation metrics
CREATE INDEX IF NOT EXISTS idx_activation_metrics_org
  ON activation_metrics(org_id);

-- Index for analytics queries
CREATE INDEX IF NOT EXISTS idx_activation_metrics_insight_time
  ON activation_metrics(time_to_first_insight_seconds)
  WHERE time_to_first_insight_seconds IS NOT NULL;

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_activation_metrics_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to auto-update timestamp
DROP TRIGGER IF EXISTS activation_metrics_updated_at ON activation_metrics;
CREATE TRIGGER activation_metrics_updated_at
  BEFORE UPDATE ON activation_metrics
  FOR EACH ROW
  EXECUTE FUNCTION update_activation_metrics_timestamp();

-- ============================================================================
-- HELPER FUNCTION: Record activation milestone
-- ============================================================================
-- Upserts the activation metrics row and records a milestone if not already set.
-- Also calculates time-to-milestone based on org creation time.

CREATE OR REPLACE FUNCTION record_activation_milestone(
  p_org_id TEXT,
  p_milestone TEXT  -- 'connection', 'sync', or 'recommendation_viewed'
)
RETURNS void AS $$
DECLARE
  v_org_created_at TIMESTAMPTZ;
  v_now TIMESTAMPTZ := NOW();
  v_seconds INTEGER;
BEGIN
  -- Get org creation time
  SELECT created_at INTO v_org_created_at
  FROM orgs
  WHERE org_id = p_org_id;

  IF v_org_created_at IS NULL THEN
    RAISE WARNING 'Org % not found', p_org_id;
    RETURN;
  END IF;

  -- Calculate seconds since org creation
  v_seconds := EXTRACT(EPOCH FROM (v_now - v_org_created_at))::INTEGER;

  -- Upsert based on milestone type
  IF p_milestone = 'connection' THEN
    INSERT INTO activation_metrics (org_id, first_connection_at, time_to_first_connection_seconds)
    VALUES (p_org_id, v_now, v_seconds)
    ON CONFLICT (org_id) DO UPDATE
    SET first_connection_at = COALESCE(activation_metrics.first_connection_at, v_now),
        time_to_first_connection_seconds = COALESCE(activation_metrics.time_to_first_connection_seconds, v_seconds);

  ELSIF p_milestone = 'sync' THEN
    INSERT INTO activation_metrics (org_id, first_sync_at, time_to_first_sync_seconds)
    VALUES (p_org_id, v_now, v_seconds)
    ON CONFLICT (org_id) DO UPDATE
    SET first_sync_at = COALESCE(activation_metrics.first_sync_at, v_now),
        time_to_first_sync_seconds = COALESCE(activation_metrics.time_to_first_sync_seconds, v_seconds);

  ELSIF p_milestone = 'recommendation_viewed' THEN
    INSERT INTO activation_metrics (org_id, first_recommendation_viewed_at, time_to_first_insight_seconds)
    VALUES (p_org_id, v_now, v_seconds)
    ON CONFLICT (org_id) DO UPDATE
    SET first_recommendation_viewed_at = COALESCE(activation_metrics.first_recommendation_viewed_at, v_now),
        time_to_first_insight_seconds = COALESCE(activation_metrics.time_to_first_insight_seconds, v_seconds);
  ELSE
    RAISE WARNING 'Unknown milestone type: %', p_milestone;
  END IF;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- ANALYTICS VIEW: Activation funnel summary
-- ============================================================================

CREATE OR REPLACE VIEW activation_funnel_summary AS
SELECT
  DATE_TRUNC('week', o.created_at) AS cohort_week,
  COUNT(DISTINCT o.org_id) AS orgs_created,
  COUNT(DISTINCT am.org_id) FILTER (WHERE am.first_connection_at IS NOT NULL) AS connected,
  COUNT(DISTINCT am.org_id) FILTER (WHERE am.first_sync_at IS NOT NULL) AS synced,
  COUNT(DISTINCT am.org_id) FILTER (WHERE am.first_recommendation_viewed_at IS NOT NULL) AS viewed_recommendation,

  -- Conversion rates
  ROUND(
    COUNT(DISTINCT am.org_id) FILTER (WHERE am.first_connection_at IS NOT NULL)::NUMERIC /
    NULLIF(COUNT(DISTINCT o.org_id), 0) * 100, 1
  ) AS connection_rate_pct,
  ROUND(
    COUNT(DISTINCT am.org_id) FILTER (WHERE am.first_recommendation_viewed_at IS NOT NULL)::NUMERIC /
    NULLIF(COUNT(DISTINCT o.org_id), 0) * 100, 1
  ) AS activation_rate_pct,

  -- Median times (approximate using percentile)
  PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY am.time_to_first_connection_seconds)
    FILTER (WHERE am.time_to_first_connection_seconds IS NOT NULL) AS median_time_to_connection_sec,
  PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY am.time_to_first_insight_seconds)
    FILTER (WHERE am.time_to_first_insight_seconds IS NOT NULL) AS median_time_to_insight_sec

FROM orgs o
LEFT JOIN activation_metrics am ON am.org_id = o.org_id
GROUP BY DATE_TRUNC('week', o.created_at)
ORDER BY cohort_week DESC;

COMMENT ON TABLE activation_metrics IS 'Tracks activation milestones and time-to-insight per org';
COMMENT ON VIEW activation_funnel_summary IS 'Weekly cohort activation funnel with conversion rates and median times';
