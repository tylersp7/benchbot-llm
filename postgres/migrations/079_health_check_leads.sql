-- Migration: 079_health_check_leads
-- Description: Public health check tool for lead capture
-- Created: 2024-12-31

-- ============================================================================
-- PUBLIC HEALTH CHECKS TABLE
-- ============================================================================
-- Stores anonymous health check submissions with optional email capture.
-- This is a PUBLIC table - no org_id required, no RLS policies.

CREATE TABLE IF NOT EXISTS public_health_checks (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),

  -- Core inputs (required)
  monthly_ad_spend NUMERIC(18,2) NOT NULL,
  platforms TEXT[] NOT NULL,  -- ['google', 'meta', 'both']
  industry TEXT NOT NULL,      -- 'ecommerce', 'local_services', 'b2b', 'saas', 'other'
  primary_goal TEXT NOT NULL,  -- 'leads', 'purchases', 'calls', 'installs', 'awareness'

  -- Optional advanced metrics for better scoring
  metrics JSONB DEFAULT NULL,
  -- Expected shape: { cpa?: number, roas?: number, ctr?: number, cvr?: number }

  -- Computed results
  score INTEGER NOT NULL CHECK (score >= 0 AND score <= 100),
  confidence TEXT NOT NULL CHECK (confidence IN ('low', 'medium', 'high')),
  insights JSONB NOT NULL,
  -- Expected shape: [{ category: string, title: string, summary: string, details: string, sentiment: 'positive'|'neutral'|'negative' }]

  next_steps JSONB NOT NULL DEFAULT '[]'::jsonb,
  -- Expected shape: [{ action: string, priority: 'high'|'medium'|'low' }]

  -- Lead capture (optional)
  email TEXT DEFAULT NULL,
  subscribe_weekly BOOLEAN DEFAULT true,
  company_name TEXT DEFAULT NULL,

  -- Attribution tracking
  utm_source TEXT DEFAULT NULL,
  utm_medium TEXT DEFAULT NULL,
  utm_campaign TEXT DEFAULT NULL,
  utm_content TEXT DEFAULT NULL,
  referrer TEXT DEFAULT NULL,

  -- Conversion tracking
  converted_to_signup BOOLEAN DEFAULT false,
  converted_at TIMESTAMPTZ DEFAULT NULL,
  converted_org_id TEXT DEFAULT NULL REFERENCES orgs(org_id) ON DELETE SET NULL,

  -- Timestamps
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  email_captured_at TIMESTAMPTZ DEFAULT NULL
);

-- ============================================================================
-- INDEXES
-- ============================================================================

-- For looking up results by ID (primary key handles this, but explicit for clarity)
CREATE INDEX IF NOT EXISTS idx_health_checks_id ON public_health_checks(id);

-- For email follow-up campaigns
CREATE INDEX IF NOT EXISTS idx_health_checks_email ON public_health_checks(email)
  WHERE email IS NOT NULL;

-- For analytics by industry/goal
CREATE INDEX IF NOT EXISTS idx_health_checks_industry_goal
  ON public_health_checks(industry, primary_goal);

-- For conversion tracking
CREATE INDEX IF NOT EXISTS idx_health_checks_converted
  ON public_health_checks(converted_to_signup, created_at)
  WHERE converted_to_signup = true;

-- For weekly newsletter subscribers
CREATE INDEX IF NOT EXISTS idx_health_checks_subscribers
  ON public_health_checks(subscribe_weekly, email)
  WHERE subscribe_weekly = true AND email IS NOT NULL;

-- For UTM attribution analysis
CREATE INDEX IF NOT EXISTS idx_health_checks_utm
  ON public_health_checks(utm_source, utm_campaign, created_at)
  WHERE utm_source IS NOT NULL;

-- ============================================================================
-- HELPER FUNCTION: Link health check to converted org
-- ============================================================================

CREATE OR REPLACE FUNCTION link_health_check_to_org(
  p_email TEXT,
  p_org_id UUID
) RETURNS INTEGER AS $$
DECLARE
  v_updated INTEGER;
BEGIN
  UPDATE public_health_checks
  SET
    converted_to_signup = true,
    converted_at = now(),
    converted_org_id = p_org_id
  WHERE
    email = p_email
    AND converted_to_signup = false
    AND created_at > now() - INTERVAL '30 days';

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- COMMENTS
-- ============================================================================

COMMENT ON TABLE public_health_checks IS
  'Public ad spend health check submissions for lead capture. No auth required.';

COMMENT ON COLUMN public_health_checks.score IS
  'Overall health score 0-100 based on spend, platform mix, and goals';

COMMENT ON COLUMN public_health_checks.confidence IS
  'Confidence level in the score: low (no metrics), medium (partial), high (full metrics)';

COMMENT ON COLUMN public_health_checks.insights IS
  'Array of 3 insights generated from the health check analysis';

COMMENT ON COLUMN public_health_checks.converted_to_signup IS
  'Whether this lead converted to a paid signup within 30 days';
