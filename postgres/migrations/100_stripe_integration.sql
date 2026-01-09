-- Migration: 100_stripe_integration
-- Description: Add Stripe billing infrastructure
-- Created: 2025-01-09
--
-- Purpose:
-- Store Stripe customer and subscription information for billing integration.
-- Tracks subscription lifecycle, plan changes, and payment status.

-- ============================================================================
-- Add Stripe IDs to orgs table
-- ============================================================================

ALTER TABLE orgs ADD COLUMN IF NOT EXISTS stripe_customer_id TEXT UNIQUE;
ALTER TABLE orgs ADD COLUMN IF NOT EXISTS stripe_subscription_id TEXT UNIQUE;

-- Index for quick lookups by Stripe IDs
CREATE INDEX IF NOT EXISTS idx_orgs_stripe_customer_id ON orgs(stripe_customer_id) WHERE stripe_customer_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_orgs_stripe_subscription_id ON orgs(stripe_subscription_id) WHERE stripe_subscription_id IS NOT NULL;

-- ============================================================================
-- Subscriptions table for detailed tracking
-- ============================================================================

CREATE TABLE IF NOT EXISTS org_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,

  -- Plan info
  plan_id TEXT NOT NULL,  -- 'free', 'essentials_monthly', 'essentials_yearly', 'pro_monthly', 'pro_yearly', 'enterprise'
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'past_due', 'canceled', 'incomplete', 'trialing', 'paused')),

  -- Billing period
  current_period_start TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  current_period_end TIMESTAMPTZ NOT NULL DEFAULT NOW() + INTERVAL '30 days',
  cancel_at_period_end BOOLEAN DEFAULT false,

  -- Stripe references
  stripe_customer_id TEXT,
  stripe_subscription_id TEXT,
  stripe_price_id TEXT,

  -- Timestamps
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Unique constraint: one active subscription per org
CREATE UNIQUE INDEX IF NOT EXISTS idx_org_subscriptions_active
  ON org_subscriptions(org_id)
  WHERE status IN ('active', 'trialing', 'past_due');

-- Index for lookups by Stripe subscription ID
CREATE INDEX IF NOT EXISTS idx_org_subscriptions_stripe_sub
  ON org_subscriptions(stripe_subscription_id)
  WHERE stripe_subscription_id IS NOT NULL;

-- ============================================================================
-- Invoices table for tracking payment history
-- ============================================================================

CREATE TABLE IF NOT EXISTS org_invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,

  -- Stripe invoice reference
  stripe_invoice_id TEXT UNIQUE NOT NULL,
  stripe_customer_id TEXT,

  -- Invoice details
  amount_due INTEGER NOT NULL,  -- In cents
  amount_paid INTEGER NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'usd',
  status TEXT NOT NULL CHECK (status IN ('draft', 'open', 'paid', 'void', 'uncollectible')),

  -- URLs
  hosted_invoice_url TEXT,
  invoice_pdf TEXT,

  -- Dates
  invoice_date TIMESTAMPTZ,
  due_date TIMESTAMPTZ,
  paid_at TIMESTAMPTZ,

  -- Period this invoice covers
  period_start TIMESTAMPTZ,
  period_end TIMESTAMPTZ,

  -- Timestamps
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index for org invoice history
CREATE INDEX IF NOT EXISTS idx_org_invoices_org_date
  ON org_invoices(org_id, invoice_date DESC);

-- ============================================================================
-- Webhook events table for idempotency and debugging
-- ============================================================================

CREATE TABLE IF NOT EXISTS stripe_webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  stripe_event_id TEXT UNIQUE NOT NULL,
  event_type TEXT NOT NULL,
  processed_at TIMESTAMPTZ DEFAULT NOW(),
  payload JSONB,
  error TEXT
);

-- Index for lookups and cleanup
CREATE INDEX IF NOT EXISTS idx_stripe_webhook_events_type
  ON stripe_webhook_events(event_type, processed_at DESC);

-- TTL index for cleanup (keep 90 days)
CREATE INDEX IF NOT EXISTS idx_stripe_webhook_events_processed
  ON stripe_webhook_events(processed_at);

-- ============================================================================
-- Function: Sync org tier from subscription
-- ============================================================================

CREATE OR REPLACE FUNCTION sync_org_tier_from_subscription()
RETURNS TRIGGER AS $$
DECLARE
  v_tier TEXT;
BEGIN
  -- Map plan_id to tier
  CASE
    WHEN NEW.plan_id = 'free' THEN v_tier := 'free';
    WHEN NEW.plan_id LIKE 'essentials%' THEN v_tier := 'essentials';
    WHEN NEW.plan_id LIKE 'pro%' THEN v_tier := 'pro';
    WHEN NEW.plan_id = 'enterprise' THEN v_tier := 'enterprise';
    ELSE v_tier := 'free';
  END CASE;

  -- Only update tier if subscription is active/trialing
  IF NEW.status IN ('active', 'trialing') THEN
    UPDATE orgs
    SET subscription_tier = v_tier,
        stripe_customer_id = COALESCE(NEW.stripe_customer_id, orgs.stripe_customer_id),
        stripe_subscription_id = COALESCE(NEW.stripe_subscription_id, orgs.stripe_subscription_id)
    WHERE org_id = NEW.org_id;
  -- Downgrade to free if subscription canceled/incomplete
  ELSIF NEW.status IN ('canceled', 'incomplete', 'paused') THEN
    UPDATE orgs
    SET subscription_tier = 'free'
    WHERE org_id = NEW.org_id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to sync tier on subscription changes
DROP TRIGGER IF EXISTS trg_sync_org_tier ON org_subscriptions;
CREATE TRIGGER trg_sync_org_tier
  AFTER INSERT OR UPDATE ON org_subscriptions
  FOR EACH ROW
  EXECUTE FUNCTION sync_org_tier_from_subscription();

-- ============================================================================
-- Initialize free subscriptions for existing orgs without subscriptions
-- ============================================================================

INSERT INTO org_subscriptions (org_id, plan_id, status, current_period_start, current_period_end)
SELECT
  org_id,
  'free',
  'active',
  NOW(),
  NOW() + INTERVAL '100 years'  -- Free tier doesn't expire
FROM orgs
WHERE NOT EXISTS (
  SELECT 1 FROM org_subscriptions WHERE org_subscriptions.org_id = orgs.org_id
)
ON CONFLICT DO NOTHING;

-- ============================================================================
-- Comments
-- ============================================================================

COMMENT ON TABLE org_subscriptions IS 'Tracks subscription state and billing periods for each org';
COMMENT ON TABLE org_invoices IS 'Stores invoice history from Stripe for org billing history';
COMMENT ON TABLE stripe_webhook_events IS 'Idempotency table for processing Stripe webhooks';
COMMENT ON FUNCTION sync_org_tier_from_subscription() IS 'Automatically syncs org subscription_tier when subscription changes';
