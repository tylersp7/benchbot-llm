-- Migration: 084_health_check_funnel_analytics
-- Description: Enhanced health check conversion funnel tracking
-- Created: 2024-12-31
--
-- Purpose:
-- Track the full journey from anonymous health check through to paid conversion
-- to understand which health check characteristics predict high-value customers.
-- This enables:
-- 1. Lead scoring based on health check attributes
-- 2. Optimizing health check questions for conversion
-- 3. Personalizing follow-up sequences based on predicted value

-- ============================================================================
-- EXTENDED FUNNEL COLUMNS ON public_health_checks
-- ============================================================================

ALTER TABLE public_health_checks
  ADD COLUMN IF NOT EXISTS first_login_at TIMESTAMPTZ DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS days_to_signup INTEGER GENERATED ALWAYS AS (
    CASE
      WHEN converted_at IS NOT NULL
      THEN EXTRACT(DAY FROM (converted_at - created_at))::INTEGER
      ELSE NULL
    END
  ) STORED,
  ADD COLUMN IF NOT EXISTS first_paid_at TIMESTAMPTZ DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS paid_tier TEXT DEFAULT NULL,  -- 'essentials', 'pro'
  ADD COLUMN IF NOT EXISTS first_month_revenue NUMERIC(18,2) DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS lifetime_value NUMERIC(18,2) DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS ltv_last_updated_at TIMESTAMPTZ DEFAULT NULL;

-- ============================================================================
-- HEALTH CHECK CONVERSION ANALYTICS TABLE
-- ============================================================================
-- Pre-aggregated conversion rates by health check attributes

CREATE TABLE IF NOT EXISTS health_check_conversion_analytics (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),

  -- Grouping dimensions
  industry TEXT NOT NULL,
  primary_goal TEXT NOT NULL,
  spend_bucket TEXT NOT NULL,  -- '<1k', '1k-5k', '5k-10k', '10k-25k', '25k-50k', '50k+'
  platform_mix TEXT NOT NULL,  -- 'google_only', 'meta_only', 'both'
  score_bucket TEXT NOT NULL,  -- '0-25', '26-50', '51-75', '76-100'

  -- Funnel metrics
  total_health_checks INTEGER NOT NULL DEFAULT 0,
  emails_captured INTEGER NOT NULL DEFAULT 0,
  signups INTEGER NOT NULL DEFAULT 0,
  first_logins INTEGER NOT NULL DEFAULT 0,
  paid_conversions INTEGER NOT NULL DEFAULT 0,

  -- Conversion rates
  email_capture_rate NUMERIC(5,4),  -- emails / total
  signup_rate NUMERIC(5,4),         -- signups / emails
  activation_rate NUMERIC(5,4),     -- logins / signups
  paid_conversion_rate NUMERIC(5,4), -- paid / signups

  -- Value metrics
  avg_days_to_signup NUMERIC(10,2),
  avg_days_to_paid NUMERIC(10,2),
  avg_first_month_revenue NUMERIC(18,2),
  avg_lifetime_value NUMERIC(18,2),

  -- Predictive score (0-100, higher = more valuable lead segment)
  segment_value_score INTEGER,

  last_calculated_at TIMESTAMPTZ DEFAULT NOW(),

  UNIQUE (industry, primary_goal, spend_bucket, platform_mix, score_bucket)
);

CREATE INDEX IF NOT EXISTS idx_hc_conv_analytics_lookup
  ON health_check_conversion_analytics(industry, primary_goal, spend_bucket);

CREATE INDEX IF NOT EXISTS idx_hc_conv_analytics_value
  ON health_check_conversion_analytics(segment_value_score DESC);

-- ============================================================================
-- HELPER FUNCTION: Map monthly spend to bucket
-- ============================================================================

CREATE OR REPLACE FUNCTION spend_to_bucket(spend NUMERIC) RETURNS TEXT AS $$
BEGIN
  IF spend < 1000 THEN RETURN '<1k';
  ELSIF spend < 5000 THEN RETURN '1k-5k';
  ELSIF spend < 10000 THEN RETURN '5k-10k';
  ELSIF spend < 25000 THEN RETURN '10k-25k';
  ELSIF spend < 50000 THEN RETURN '25k-50k';
  ELSE RETURN '50k+';
  END IF;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- ============================================================================
-- HELPER FUNCTION: Map platforms array to mix category
-- ============================================================================

CREATE OR REPLACE FUNCTION platforms_to_mix(platforms TEXT[]) RETURNS TEXT AS $$
BEGIN
  IF 'both' = ANY(platforms) THEN RETURN 'both';
  ELSIF 'google' = ANY(platforms) AND 'meta' = ANY(platforms) THEN RETURN 'both';
  ELSIF 'google' = ANY(platforms) THEN RETURN 'google_only';
  ELSIF 'meta' = ANY(platforms) THEN RETURN 'meta_only';
  ELSE RETURN 'other';
  END IF;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- ============================================================================
-- HELPER FUNCTION: Map score to bucket
-- ============================================================================

CREATE OR REPLACE FUNCTION score_to_bucket(score INTEGER) RETURNS TEXT AS $$
BEGIN
  IF score <= 25 THEN RETURN '0-25';
  ELSIF score <= 50 THEN RETURN '26-50';
  ELSIF score <= 75 THEN RETURN '51-75';
  ELSE RETURN '76-100';
  END IF;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- ============================================================================
-- FUNCTION: Calculate conversion analytics
-- ============================================================================

CREATE OR REPLACE FUNCTION calculate_health_check_conversion_analytics()
RETURNS INTEGER AS $$
DECLARE
  rows_updated INTEGER := 0;
BEGIN
  INSERT INTO health_check_conversion_analytics (
    industry, primary_goal, spend_bucket, platform_mix, score_bucket,
    total_health_checks, emails_captured, signups, first_logins, paid_conversions,
    email_capture_rate, signup_rate, activation_rate, paid_conversion_rate,
    avg_days_to_signup, avg_days_to_paid, avg_first_month_revenue, avg_lifetime_value,
    segment_value_score, last_calculated_at
  )
  SELECT
    h.industry,
    h.primary_goal,
    spend_to_bucket(h.monthly_ad_spend) as spend_bucket,
    platforms_to_mix(h.platforms) as platform_mix,
    score_to_bucket(h.score) as score_bucket,

    COUNT(*) as total_health_checks,
    COUNT(*) FILTER (WHERE h.email IS NOT NULL) as emails_captured,
    COUNT(*) FILTER (WHERE h.converted_to_signup = true) as signups,
    COUNT(*) FILTER (WHERE h.first_login_at IS NOT NULL) as first_logins,
    COUNT(*) FILTER (WHERE h.first_paid_at IS NOT NULL) as paid_conversions,

    -- Conversion rates
    CASE WHEN COUNT(*) > 0
      THEN COUNT(*) FILTER (WHERE h.email IS NOT NULL)::numeric / COUNT(*)
      ELSE NULL END as email_capture_rate,
    CASE WHEN COUNT(*) FILTER (WHERE h.email IS NOT NULL) > 0
      THEN COUNT(*) FILTER (WHERE h.converted_to_signup = true)::numeric /
           COUNT(*) FILTER (WHERE h.email IS NOT NULL)
      ELSE NULL END as signup_rate,
    CASE WHEN COUNT(*) FILTER (WHERE h.converted_to_signup = true) > 0
      THEN COUNT(*) FILTER (WHERE h.first_login_at IS NOT NULL)::numeric /
           COUNT(*) FILTER (WHERE h.converted_to_signup = true)
      ELSE NULL END as activation_rate,
    CASE WHEN COUNT(*) FILTER (WHERE h.converted_to_signup = true) > 0
      THEN COUNT(*) FILTER (WHERE h.first_paid_at IS NOT NULL)::numeric /
           COUNT(*) FILTER (WHERE h.converted_to_signup = true)
      ELSE NULL END as paid_conversion_rate,

    -- Value metrics
    AVG(h.days_to_signup) FILTER (WHERE h.converted_to_signup = true) as avg_days_to_signup,
    AVG(EXTRACT(DAY FROM (h.first_paid_at - h.converted_at)))
      FILTER (WHERE h.first_paid_at IS NOT NULL) as avg_days_to_paid,
    AVG(h.first_month_revenue) FILTER (WHERE h.first_month_revenue IS NOT NULL) as avg_first_month_revenue,
    AVG(h.lifetime_value) FILTER (WHERE h.lifetime_value IS NOT NULL) as avg_lifetime_value,

    -- Segment value score (weighted composite)
    CASE WHEN COUNT(*) >= 5 THEN  -- Minimum sample size
      LEAST(100, GREATEST(0,
        -- Paid conversion rate * 40
        COALESCE(
          COUNT(*) FILTER (WHERE h.first_paid_at IS NOT NULL)::numeric /
          NULLIF(COUNT(*) FILTER (WHERE h.converted_to_signup = true), 0) * 40,
          0
        ) +
        -- Email capture rate * 20
        COALESCE(
          COUNT(*) FILTER (WHERE h.email IS NOT NULL)::numeric / COUNT(*) * 20,
          0
        ) +
        -- Average LTV normalized * 40 (max $10k = 40 points)
        COALESCE(
          LEAST(40, AVG(h.lifetime_value) FILTER (WHERE h.lifetime_value IS NOT NULL) / 250),
          0
        )
      ))::INTEGER
      ELSE NULL
    END as segment_value_score,

    NOW() as last_calculated_at
  FROM public_health_checks h
  WHERE h.created_at > NOW() - INTERVAL '180 days'  -- Last 6 months
  GROUP BY h.industry, h.primary_goal,
           spend_to_bucket(h.monthly_ad_spend),
           platforms_to_mix(h.platforms),
           score_to_bucket(h.score)
  HAVING COUNT(*) >= 3  -- Minimum sample size
  ON CONFLICT (industry, primary_goal, spend_bucket, platform_mix, score_bucket)
  DO UPDATE SET
    total_health_checks = EXCLUDED.total_health_checks,
    emails_captured = EXCLUDED.emails_captured,
    signups = EXCLUDED.signups,
    first_logins = EXCLUDED.first_logins,
    paid_conversions = EXCLUDED.paid_conversions,
    email_capture_rate = EXCLUDED.email_capture_rate,
    signup_rate = EXCLUDED.signup_rate,
    activation_rate = EXCLUDED.activation_rate,
    paid_conversion_rate = EXCLUDED.paid_conversion_rate,
    avg_days_to_signup = EXCLUDED.avg_days_to_signup,
    avg_days_to_paid = EXCLUDED.avg_days_to_paid,
    avg_first_month_revenue = EXCLUDED.avg_first_month_revenue,
    avg_lifetime_value = EXCLUDED.avg_lifetime_value,
    segment_value_score = EXCLUDED.segment_value_score,
    last_calculated_at = NOW();

  GET DIAGNOSTICS rows_updated = ROW_COUNT;
  RETURN rows_updated;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- FUNCTION: Enhanced link with full funnel tracking
-- ============================================================================

CREATE OR REPLACE FUNCTION link_health_check_to_org_v2(
  p_email TEXT,
  p_org_id UUID,
  p_is_login BOOLEAN DEFAULT false
) RETURNS INTEGER AS $$
DECLARE
  v_updated INTEGER;
BEGIN
  IF p_is_login THEN
    -- Just recording a login, not initial conversion
    UPDATE public_health_checks
    SET first_login_at = COALESCE(first_login_at, NOW())
    WHERE converted_org_id = p_org_id
      AND first_login_at IS NULL;
  ELSE
    -- Initial signup conversion
    UPDATE public_health_checks
    SET
      converted_to_signup = true,
      converted_at = NOW(),
      converted_org_id = p_org_id
    WHERE
      email = p_email
      AND converted_to_signup = false
      AND created_at > NOW() - INTERVAL '30 days';
  END IF;

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- FUNCTION: Record paid conversion
-- ============================================================================

CREATE OR REPLACE FUNCTION record_health_check_paid_conversion(
  p_org_id UUID,
  p_tier TEXT,
  p_revenue NUMERIC
) RETURNS INTEGER AS $$
DECLARE
  v_updated INTEGER;
BEGIN
  UPDATE public_health_checks
  SET
    first_paid_at = NOW(),
    paid_tier = p_tier,
    first_month_revenue = p_revenue
  WHERE
    converted_org_id = p_org_id
    AND first_paid_at IS NULL;

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- COMMENTS
-- ============================================================================

COMMENT ON TABLE health_check_conversion_analytics IS
  'Pre-aggregated conversion rates by health check attributes for lead scoring';

COMMENT ON COLUMN health_check_conversion_analytics.segment_value_score IS
  'Predictive score 0-100 for lead value based on conversion and LTV data';

COMMENT ON COLUMN public_health_checks.days_to_signup IS
  'Generated column: days between health check and signup';

