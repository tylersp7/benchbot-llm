-- Migration: 099_upgrade_events
-- Description: Track what triggers upgrade attempts for attribution
-- Created: 2025-01-09
--
-- Purpose:
-- When users hit tier limits or see upgrade CTAs, we track the trigger
-- so we can measure which features drive conversions. This enables:
-- 1. Understanding which limits motivate upgrades
-- 2. A/B testing different upgrade messaging
-- 3. Optimizing the free tier to maximize conversion

CREATE TABLE IF NOT EXISTS upgrade_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,

  -- What triggered the upgrade attempt
  trigger_feature TEXT NOT NULL,  -- 'locked_recommendation', 'data_source_limit', 'team_limit', 'forecast_limit', etc.
  trigger_context JSONB,          -- Additional context (e.g., which recommendation, how many sources)

  -- Tier transition
  from_tier TEXT NOT NULL,        -- Current tier when triggered
  to_tier TEXT,                   -- Target tier (null if just clicked CTA without selecting)

  -- Funnel tracking
  clicked_at TIMESTAMPTZ DEFAULT NOW(),     -- When upgrade CTA was clicked
  checkout_started_at TIMESTAMPTZ,          -- When Stripe checkout was initiated
  checkout_completed_at TIMESTAMPTZ,        -- When payment succeeded

  -- Attribution metadata
  page_url TEXT,                  -- Which page the user was on
  session_id TEXT,                -- For session-based analysis
  utm_source TEXT,                -- If they came from a campaign
  utm_medium TEXT,
  utm_campaign TEXT,

  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index for querying by org
CREATE INDEX IF NOT EXISTS idx_upgrade_events_org
  ON upgrade_events(org_id, clicked_at DESC);

-- Index for conversion funnel analysis
CREATE INDEX IF NOT EXISTS idx_upgrade_events_trigger
  ON upgrade_events(trigger_feature, clicked_at DESC);

-- Index for finding unconverted upgrade attempts
CREATE INDEX IF NOT EXISTS idx_upgrade_events_pending
  ON upgrade_events(clicked_at DESC)
  WHERE checkout_completed_at IS NULL;

-- ============================================================================
-- ANALYTICS VIEW: Upgrade funnel by trigger feature
-- ============================================================================

CREATE OR REPLACE VIEW upgrade_funnel_by_feature AS
SELECT
  trigger_feature,
  DATE_TRUNC('week', clicked_at) AS week,
  COUNT(*) AS cta_clicks,
  COUNT(checkout_started_at) AS checkouts_started,
  COUNT(checkout_completed_at) AS conversions,
  ROUND(
    COUNT(checkout_started_at)::NUMERIC / NULLIF(COUNT(*), 0) * 100, 1
  ) AS checkout_rate_pct,
  ROUND(
    COUNT(checkout_completed_at)::NUMERIC / NULLIF(COUNT(checkout_started_at), 0) * 100, 1
  ) AS conversion_rate_pct
FROM upgrade_events
GROUP BY trigger_feature, DATE_TRUNC('week', clicked_at)
ORDER BY week DESC, cta_clicks DESC;

-- ============================================================================
-- ANALYTICS VIEW: Upgrade funnel by from_tier
-- ============================================================================

CREATE OR REPLACE VIEW upgrade_funnel_by_tier AS
SELECT
  from_tier,
  to_tier,
  DATE_TRUNC('week', clicked_at) AS week,
  COUNT(*) AS attempts,
  COUNT(checkout_completed_at) AS conversions,
  ROUND(
    COUNT(checkout_completed_at)::NUMERIC / NULLIF(COUNT(*), 0) * 100, 1
  ) AS conversion_rate_pct
FROM upgrade_events
WHERE to_tier IS NOT NULL
GROUP BY from_tier, to_tier, DATE_TRUNC('week', clicked_at)
ORDER BY week DESC, attempts DESC;

COMMENT ON TABLE upgrade_events IS 'Tracks upgrade CTA clicks and conversion funnel for attribution';
COMMENT ON VIEW upgrade_funnel_by_feature IS 'Weekly upgrade funnel metrics grouped by trigger feature';
COMMENT ON VIEW upgrade_funnel_by_tier IS 'Weekly upgrade funnel metrics grouped by tier transition';
