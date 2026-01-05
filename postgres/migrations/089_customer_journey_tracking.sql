-- Migration: 089_customer_journey_tracking.sql
-- Description: Customer journey and touchpoint tracking for D1 Cross-Platform Attribution
-- Created: 2025-12-31

-- ============================================================================
-- ANONYMOUS VISITOR SESSIONS
-- ============================================================================
-- Track anonymous visitors before they become identified leads/customers
-- Uses fingerprint/cookie for session continuity

CREATE TABLE IF NOT EXISTS visitor_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,

  -- Anonymous identifier (from cookie/fingerprint)
  visitor_id TEXT NOT NULL,
  session_id TEXT NOT NULL,

  -- Session details
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at TIMESTAMPTZ,
  page_views INTEGER DEFAULT 1,

  -- Entry point
  landing_page TEXT,
  referrer TEXT,

  -- UTM tracking (captured from first pageview)
  utm_source TEXT,
  utm_medium TEXT,
  utm_campaign TEXT,
  utm_content TEXT,
  utm_term TEXT,

  -- Click IDs from ad platforms
  gclid TEXT,      -- Google Ads
  fbclid TEXT,     -- Meta/Facebook
  msclkid TEXT,    -- Microsoft Ads
  ttclid TEXT,     -- TikTok
  li_fat_id TEXT,  -- LinkedIn

  -- Device info
  device_type TEXT CHECK (device_type IN ('desktop', 'mobile', 'tablet')),
  browser TEXT,
  os TEXT,
  ip_country TEXT,
  ip_region TEXT,

  -- Identity stitching (filled when visitor becomes identified)
  lead_id UUID,
  customer_id TEXT,
  stitched_at TIMESTAMPTZ,

  created_at TIMESTAMPTZ DEFAULT now()
);

-- Indexes for visitor sessions
CREATE INDEX IF NOT EXISTS idx_visitor_sessions_org_visitor
  ON visitor_sessions(org_id, visitor_id, started_at DESC);

CREATE INDEX IF NOT EXISTS idx_visitor_sessions_lead
  ON visitor_sessions(lead_id) WHERE lead_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_visitor_sessions_gclid
  ON visitor_sessions(gclid) WHERE gclid IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_visitor_sessions_fbclid
  ON visitor_sessions(fbclid) WHERE fbclid IS NOT NULL;

-- ============================================================================
-- AD TOUCHPOINTS
-- ============================================================================
-- Individual ad impressions/clicks that form the customer journey

CREATE TABLE IF NOT EXISTS ad_touchpoints (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,

  -- Link to session
  session_id UUID REFERENCES visitor_sessions(id) ON DELETE SET NULL,
  visitor_id TEXT NOT NULL,

  -- Touchpoint details
  touchpoint_type TEXT NOT NULL CHECK (touchpoint_type IN ('impression', 'click', 'view_through')),
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- Platform details
  platform TEXT NOT NULL,  -- google_ads, meta_ads, linkedin_ads, tiktok_ads, etc.
  campaign_id TEXT,
  campaign_name TEXT,
  ad_group_id TEXT,
  ad_group_name TEXT,
  ad_id TEXT,
  ad_name TEXT,
  keyword TEXT,
  match_type TEXT,

  -- Cost data (if available from platform)
  cost NUMERIC(18,4),

  -- Click ID for platform reconciliation
  click_id TEXT,

  -- Conversion window tracking
  expires_at TIMESTAMPTZ,  -- When this touchpoint is no longer attributable

  created_at TIMESTAMPTZ DEFAULT now()
);

-- Indexes for touchpoints
CREATE INDEX IF NOT EXISTS idx_ad_touchpoints_org_visitor
  ON ad_touchpoints(org_id, visitor_id, occurred_at DESC);

CREATE INDEX IF NOT EXISTS idx_ad_touchpoints_session
  ON ad_touchpoints(session_id) WHERE session_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_ad_touchpoints_platform
  ON ad_touchpoints(org_id, platform, occurred_at DESC);

CREATE INDEX IF NOT EXISTS idx_ad_touchpoints_click_id
  ON ad_touchpoints(click_id) WHERE click_id IS NOT NULL;

-- ============================================================================
-- CUSTOMER JOURNEYS
-- ============================================================================
-- Reconstructed paths from first touch to conversion

CREATE TABLE IF NOT EXISTS customer_journeys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,

  -- Visitor/customer identification
  visitor_id TEXT NOT NULL,
  lead_id UUID,
  customer_id TEXT,

  -- Journey timeline
  first_touch_at TIMESTAMPTZ NOT NULL,
  conversion_at TIMESTAMPTZ,
  journey_duration_hours NUMERIC(10,2),

  -- Touchpoint summary
  total_touchpoints INTEGER DEFAULT 0,
  total_sessions INTEGER DEFAULT 0,
  platforms_involved TEXT[],

  -- Attribution touchpoints (filled after attribution calculation)
  first_touch_id UUID REFERENCES ad_touchpoints(id),
  last_touch_id UUID REFERENCES ad_touchpoints(id),

  -- Conversion details
  conversion_type TEXT CHECK (conversion_type IN ('lead', 'purchase', 'signup', 'call', 'form_submit', 'other')),
  conversion_value NUMERIC(18,4),

  -- Journey status
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'converted', 'abandoned', 'stale')),

  -- Journey path (ordered list of touchpoint summaries)
  journey_path JSONB DEFAULT '[]',
  -- Schema: [{ platform: string, campaign: string, touchpoint_type: string, occurred_at: string }]

  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Indexes for journeys
CREATE INDEX IF NOT EXISTS idx_customer_journeys_org_visitor
  ON customer_journeys(org_id, visitor_id);

CREATE INDEX IF NOT EXISTS idx_customer_journeys_status
  ON customer_journeys(org_id, status, first_touch_at DESC);

CREATE INDEX IF NOT EXISTS idx_customer_journeys_converted
  ON customer_journeys(org_id, conversion_at DESC)
  WHERE status = 'converted';

CREATE INDEX IF NOT EXISTS idx_customer_journeys_lead
  ON customer_journeys(lead_id) WHERE lead_id IS NOT NULL;

-- ============================================================================
-- TOUCH ATTRIBUTION RESULTS
-- ============================================================================
-- Store attribution calculations for each touchpoint in a converted journey

CREATE TABLE IF NOT EXISTS touch_attribution (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,

  -- Links
  journey_id UUID NOT NULL REFERENCES customer_journeys(id) ON DELETE CASCADE,
  touchpoint_id UUID NOT NULL REFERENCES ad_touchpoints(id) ON DELETE CASCADE,

  -- Attribution model used
  model TEXT NOT NULL CHECK (model IN (
    'first_touch',
    'last_touch',
    'linear',
    'time_decay',
    'position_based',
    'data_driven'
  )),

  -- Attribution values
  credit_share NUMERIC(5,4) NOT NULL CHECK (credit_share >= 0 AND credit_share <= 1),
  attributed_value NUMERIC(18,4),

  -- Position in journey
  position_in_journey INTEGER NOT NULL,
  total_journey_touchpoints INTEGER NOT NULL,
  days_to_conversion NUMERIC(10,2),

  -- Computed at
  computed_at TIMESTAMPTZ DEFAULT now()
);

-- Indexes for touch attribution
CREATE INDEX IF NOT EXISTS idx_touch_attribution_journey
  ON touch_attribution(journey_id);

CREATE INDEX IF NOT EXISTS idx_touch_attribution_touchpoint
  ON touch_attribution(touchpoint_id);

CREATE INDEX IF NOT EXISTS idx_touch_attribution_model
  ON touch_attribution(org_id, model, computed_at DESC);

-- Unique constraint: one attribution per touchpoint per model per journey
CREATE UNIQUE INDEX IF NOT EXISTS idx_touch_attribution_unique
  ON touch_attribution(journey_id, touchpoint_id, model);

-- ============================================================================
-- IDENTITY STITCHING LOG
-- ============================================================================
-- Track when anonymous visitors are identified

CREATE TABLE IF NOT EXISTS identity_stitches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,

  -- Before and after
  visitor_id TEXT NOT NULL,
  identified_as TEXT NOT NULL,  -- email, customer_id, etc.
  identification_type TEXT NOT NULL CHECK (identification_type IN ('email', 'customer_id', 'phone', 'crm_sync')),

  -- What was stitched
  sessions_stitched INTEGER DEFAULT 0,
  touchpoints_stitched INTEGER DEFAULT 0,
  journeys_updated INTEGER DEFAULT 0,

  -- Context
  stitched_at TIMESTAMPTZ DEFAULT now(),
  stitch_source TEXT  -- 'form_submit', 'login', 'crm_sync', 'checkout'
);

CREATE INDEX IF NOT EXISTS idx_identity_stitches_org
  ON identity_stitches(org_id, stitched_at DESC);

CREATE INDEX IF NOT EXISTS idx_identity_stitches_visitor
  ON identity_stitches(org_id, visitor_id);

-- ============================================================================
-- HELPER FUNCTIONS
-- ============================================================================

-- Function to stitch anonymous visitor to identified user
CREATE OR REPLACE FUNCTION stitch_visitor_identity(
  p_org_id TEXT,
  p_visitor_id TEXT,
  p_identifier TEXT,
  p_id_type TEXT,
  p_source TEXT DEFAULT 'form_submit'
) RETURNS UUID AS $$
DECLARE
  v_sessions_count INTEGER;
  v_touchpoints_count INTEGER;
  v_journeys_count INTEGER;
  v_stitch_id UUID;
BEGIN
  -- Update sessions
  UPDATE visitor_sessions
  SET customer_id = p_identifier, stitched_at = now()
  WHERE org_id = p_org_id AND visitor_id = p_visitor_id AND stitched_at IS NULL;
  GET DIAGNOSTICS v_sessions_count = ROW_COUNT;

  -- Update journeys
  UPDATE customer_journeys
  SET customer_id = p_identifier, updated_at = now()
  WHERE org_id = p_org_id AND visitor_id = p_visitor_id AND customer_id IS NULL;
  GET DIAGNOSTICS v_journeys_count = ROW_COUNT;

  -- Count touchpoints
  SELECT COUNT(*) INTO v_touchpoints_count
  FROM ad_touchpoints
  WHERE org_id = p_org_id AND visitor_id = p_visitor_id;

  -- Log the stitch
  INSERT INTO identity_stitches (
    org_id, visitor_id, identified_as, identification_type,
    sessions_stitched, touchpoints_stitched, journeys_updated, stitch_source
  ) VALUES (
    p_org_id, p_visitor_id, p_identifier, p_id_type,
    v_sessions_count, v_touchpoints_count, v_journeys_count, p_source
  ) RETURNING id INTO v_stitch_id;

  RETURN v_stitch_id;
END;
$$ LANGUAGE plpgsql;

-- Function to reconstruct journey from touchpoints
CREATE OR REPLACE FUNCTION rebuild_customer_journey(
  p_org_id TEXT,
  p_visitor_id TEXT
) RETURNS UUID AS $$
DECLARE
  v_journey_id UUID;
  v_first_touch TIMESTAMPTZ;
  v_last_touch TIMESTAMPTZ;
  v_platforms TEXT[];
  v_touchpoint_count INTEGER;
  v_session_count INTEGER;
  v_first_touchpoint_id UUID;
  v_last_touchpoint_id UUID;
  v_path JSONB;
BEGIN
  -- Get journey stats
  SELECT
    MIN(occurred_at),
    MAX(occurred_at),
    ARRAY_AGG(DISTINCT platform),
    COUNT(*),
    MIN(id),
    MAX(id)
  INTO
    v_first_touch,
    v_last_touch,
    v_platforms,
    v_touchpoint_count,
    v_first_touchpoint_id,
    v_last_touchpoint_id
  FROM ad_touchpoints
  WHERE org_id = p_org_id AND visitor_id = p_visitor_id;

  -- Get session count
  SELECT COUNT(DISTINCT session_id) INTO v_session_count
  FROM visitor_sessions
  WHERE org_id = p_org_id AND visitor_id = p_visitor_id;

  -- Build journey path
  SELECT jsonb_agg(
    jsonb_build_object(
      'platform', platform,
      'campaign', campaign_name,
      'touchpoint_type', touchpoint_type,
      'occurred_at', occurred_at
    ) ORDER BY occurred_at
  ) INTO v_path
  FROM ad_touchpoints
  WHERE org_id = p_org_id AND visitor_id = p_visitor_id;

  -- Upsert journey
  INSERT INTO customer_journeys (
    org_id, visitor_id, first_touch_at, total_touchpoints,
    total_sessions, platforms_involved, first_touch_id, last_touch_id,
    journey_path, updated_at
  ) VALUES (
    p_org_id, p_visitor_id, v_first_touch, v_touchpoint_count,
    v_session_count, v_platforms, v_first_touchpoint_id, v_last_touchpoint_id,
    COALESCE(v_path, '[]'::jsonb), now()
  )
  ON CONFLICT (org_id, visitor_id) DO UPDATE SET
    total_touchpoints = EXCLUDED.total_touchpoints,
    total_sessions = EXCLUDED.total_sessions,
    platforms_involved = EXCLUDED.platforms_involved,
    last_touch_id = EXCLUDED.last_touch_id,
    journey_path = EXCLUDED.journey_path,
    updated_at = now()
  RETURNING id INTO v_journey_id;

  RETURN v_journey_id;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- RLS POLICIES
-- ============================================================================

ALTER TABLE IF EXISTS visitor_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS ad_touchpoints ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS customer_journeys ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS touch_attribution ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS identity_stitches ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'visitor_sessions'
      AND policyname = 'visitor_sessions_org_isolation'
  ) THEN
    EXECUTE $policy$
      CREATE POLICY visitor_sessions_org_isolation ON visitor_sessions
        FOR ALL USING (org_id = current_setting('app.current_org_id', true))
    $policy$;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'ad_touchpoints'
      AND policyname = 'ad_touchpoints_org_isolation'
  ) THEN
    EXECUTE $policy$
      CREATE POLICY ad_touchpoints_org_isolation ON ad_touchpoints
        FOR ALL USING (org_id = current_setting('app.current_org_id', true))
    $policy$;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'customer_journeys'
      AND policyname = 'customer_journeys_org_isolation'
  ) THEN
    EXECUTE $policy$
      CREATE POLICY customer_journeys_org_isolation ON customer_journeys
        FOR ALL USING (org_id = current_setting('app.current_org_id', true))
    $policy$;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'touch_attribution'
      AND policyname = 'touch_attribution_org_isolation'
  ) THEN
    EXECUTE $policy$
      CREATE POLICY touch_attribution_org_isolation ON touch_attribution
        FOR ALL USING (org_id = current_setting('app.current_org_id', true))
    $policy$;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'identity_stitches'
      AND policyname = 'identity_stitches_org_isolation'
  ) THEN
    EXECUTE $policy$
      CREATE POLICY identity_stitches_org_isolation ON identity_stitches
        FOR ALL USING (org_id = current_setting('app.current_org_id', true))
    $policy$;
  END IF;
END $$;

-- ============================================================================
-- COMMENTS
-- ============================================================================

COMMENT ON TABLE visitor_sessions IS 'Anonymous visitor sessions before identity stitching';
COMMENT ON TABLE ad_touchpoints IS 'Individual ad impressions/clicks forming customer journeys';
COMMENT ON TABLE customer_journeys IS 'Reconstructed paths from first touch to conversion';
COMMENT ON TABLE touch_attribution IS 'Per-touchpoint attribution credits for converted journeys';
COMMENT ON TABLE identity_stitches IS 'Log of when anonymous visitors are identified';

COMMENT ON FUNCTION stitch_visitor_identity IS 'Link anonymous visitor to identified user and update all related records';
COMMENT ON FUNCTION rebuild_customer_journey IS 'Reconstruct customer journey from touchpoints';
