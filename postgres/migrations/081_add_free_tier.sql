-- Migration: Add 'free' tier to subscription_tier constraint
-- Phase 4 of FunnelLIFT Competitive Enhancement Roadmap

-- Drop and recreate the constraint to include 'free' tier
ALTER TABLE orgs DROP CONSTRAINT IF EXISTS orgs_subscription_tier_check;
ALTER TABLE orgs ADD CONSTRAINT orgs_subscription_tier_check
  CHECK (subscription_tier IN ('free', 'essentials', 'pro', 'enterprise'));

-- Set default tier to 'free' for new orgs
ALTER TABLE orgs ALTER COLUMN subscription_tier SET DEFAULT 'free';

-- Add tier limits table for feature gating
CREATE TABLE IF NOT EXISTS tier_limits (
  tier TEXT PRIMARY KEY CHECK (tier IN ('free', 'essentials', 'pro', 'enterprise')),
  max_data_sources INTEGER NOT NULL,
  max_team_members INTEGER NOT NULL,
  max_recommendations_unlocked INTEGER NOT NULL,
  forecast_days INTEGER NOT NULL,
  can_access_simulator BOOLEAN NOT NULL DEFAULT false,
  can_export_reports BOOLEAN NOT NULL DEFAULT false,
  can_use_api BOOLEAN NOT NULL DEFAULT false,
  can_white_label BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Insert tier limit definitions
INSERT INTO tier_limits (tier, max_data_sources, max_team_members, max_recommendations_unlocked, forecast_days, can_access_simulator, can_export_reports, can_use_api, can_white_label)
VALUES
  ('free', 1, 1, 1, 7, false, false, false, false),
  ('essentials', 5, 5, 3, 30, true, true, false, false),
  ('pro', -1, -1, -1, 90, true, true, true, true),  -- -1 = unlimited
  ('enterprise', -1, -1, -1, 180, true, true, true, true)
ON CONFLICT (tier) DO UPDATE SET
  max_data_sources = EXCLUDED.max_data_sources,
  max_team_members = EXCLUDED.max_team_members,
  max_recommendations_unlocked = EXCLUDED.max_recommendations_unlocked,
  forecast_days = EXCLUDED.forecast_days,
  can_access_simulator = EXCLUDED.can_access_simulator,
  can_export_reports = EXCLUDED.can_export_reports,
  can_use_api = EXCLUDED.can_use_api,
  can_white_label = EXCLUDED.can_white_label,
  updated_at = now();

-- Add index for tier lookup
CREATE INDEX IF NOT EXISTS idx_orgs_subscription_tier ON orgs(subscription_tier);
