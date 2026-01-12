-- Migration: Create stripe_subscriptions table and health check analytics
-- Purpose: Store Stripe subscription data for LTV calculations and health check analytics
-- Related job: calculate-health-check-analytics

-- ============================================================================
-- stripe_subscriptions table for subscription tracking
-- ============================================================================
CREATE TABLE IF NOT EXISTS stripe_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  stripe_subscription_id TEXT UNIQUE NOT NULL,
  customer_id TEXT NOT NULL,
  status JSONB DEFAULT '{}',
  plan_id TEXT,
  plan_name TEXT,
  plan_amount INTEGER,
  plan_currency TEXT DEFAULT 'usd',
  current_period_start TIMESTAMPTZ,
  current_period_end TIMESTAMPTZ,
  cancel_at TIMESTAMPTZ,
  canceled_at TIMESTAMPTZ,
  trial_start TIMESTAMPTZ,
  trial_end TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for subscription lookups
CREATE INDEX IF NOT EXISTS idx_stripe_subscriptions_customer
  ON stripe_subscriptions(customer_id);

CREATE INDEX IF NOT EXISTS idx_stripe_subscriptions_status
  ON stripe_subscriptions((status->>'status'));

-- ============================================================================
-- health_check_conversion_analytics table
-- ============================================================================
CREATE TABLE IF NOT EXISTS health_check_conversion_analytics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  segment_key TEXT NOT NULL UNIQUE,
  total_health_checks INTEGER DEFAULT 0,
  converted_count INTEGER DEFAULT 0,
  conversion_rate NUMERIC,
  avg_time_to_conversion_hours NUMERIC,
  avg_lifetime_value NUMERIC,
  calculated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================================
-- Add LTV columns to public_health_checks if not present
-- ============================================================================
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'public_health_checks' AND column_name = 'lifetime_value') THEN
    ALTER TABLE public_health_checks ADD COLUMN lifetime_value NUMERIC;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'public_health_checks' AND column_name = 'ltv_last_updated_at') THEN
    ALTER TABLE public_health_checks ADD COLUMN ltv_last_updated_at TIMESTAMPTZ;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'public_health_checks' AND column_name = 'converted_org_id') THEN
    ALTER TABLE public_health_checks ADD COLUMN converted_org_id TEXT REFERENCES orgs(org_id);
  END IF;
END $$;

-- ============================================================================
-- calculate_health_check_conversion_analytics function
-- ============================================================================
CREATE OR REPLACE FUNCTION calculate_health_check_conversion_analytics()
RETURNS INTEGER AS $$
DECLARE
  rows_updated INTEGER := 0;
BEGIN
  -- Calculate conversion analytics by segment
  INSERT INTO health_check_conversion_analytics
    (segment_key, total_health_checks, converted_count, conversion_rate, avg_time_to_conversion_hours, avg_lifetime_value, calculated_at)
  SELECT
    COALESCE(segment, 'unknown') as segment_key,
    COUNT(*) as total_health_checks,
    COUNT(converted_org_id) as converted_count,
    CASE WHEN COUNT(*) > 0 THEN COUNT(converted_org_id)::NUMERIC / COUNT(*)::NUMERIC ELSE 0 END as conversion_rate,
    AVG(EXTRACT(EPOCH FROM (converted_at - created_at)) / 3600) FILTER (WHERE converted_at IS NOT NULL) as avg_time_to_conversion_hours,
    AVG(lifetime_value) FILTER (WHERE lifetime_value IS NOT NULL) as avg_lifetime_value,
    NOW()
  FROM public_health_checks
  GROUP BY COALESCE(segment, 'unknown')
  ON CONFLICT (segment_key)
  DO UPDATE SET
    total_health_checks = EXCLUDED.total_health_checks,
    converted_count = EXCLUDED.converted_count,
    conversion_rate = EXCLUDED.conversion_rate,
    avg_time_to_conversion_hours = EXCLUDED.avg_time_to_conversion_hours,
    avg_lifetime_value = EXCLUDED.avg_lifetime_value,
    calculated_at = NOW();

  GET DIAGNOSTICS rows_updated = ROW_COUNT;
  RETURN rows_updated;
END;
$$ LANGUAGE plpgsql;

-- Add segment and converted_at columns to public_health_checks if not present
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'public_health_checks' AND column_name = 'segment') THEN
    ALTER TABLE public_health_checks ADD COLUMN segment TEXT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'public_health_checks' AND column_name = 'converted_at') THEN
    ALTER TABLE public_health_checks ADD COLUMN converted_at TIMESTAMPTZ;
  END IF;
END $$;

-- Updated at trigger for stripe_subscriptions
CREATE OR REPLACE FUNCTION update_stripe_subscriptions_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_stripe_subscriptions_updated_at ON stripe_subscriptions;
CREATE TRIGGER trigger_stripe_subscriptions_updated_at
  BEFORE UPDATE ON stripe_subscriptions
  FOR EACH ROW
  EXECUTE FUNCTION update_stripe_subscriptions_updated_at();
