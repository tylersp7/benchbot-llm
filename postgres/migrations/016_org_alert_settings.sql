-- Migration: 016_org_alert_settings
-- Description: Add org_settings table for alert notification configuration
-- Created: 2025-10-27
-- Related to: Enhanced Observability - Automated Alert Checks

-- Drop table to ensure clean slate with all columns, in case of prior partial migration
DROP TABLE IF EXISTS org_settings CASCADE;

-- ============================================================================
-- org_settings: Organization-level configuration for alerts and notifications
-- ============================================================================
CREATE TABLE IF NOT EXISTS org_settings (
  org_id TEXT PRIMARY KEY REFERENCES orgs(org_id) ON DELETE CASCADE,

  -- Alert notification configuration
  alert_email TEXT,                     -- Email address for alert notifications
  alert_webhook_url TEXT,               -- Generic webhook URL for alerts
  alert_slack_webhook_url TEXT,         -- Slack incoming webhook URL
  alert_pagerduty_routing_key TEXT,     -- PagerDuty routing key for incidents

  -- Alert threshold configuration (per org customization)
  alert_threshold_percent INT DEFAULT 20,  -- % degradation before alerting (default: 20%)
  alert_enabled BOOLEAN DEFAULT true,      -- Enable/disable all alerting for this org

  -- Notification preferences
  notify_on_warning BOOLEAN DEFAULT true,   -- Send notifications for warning-level alerts
  notify_on_critical BOOLEAN DEFAULT true,  -- Send notifications for critical alerts

  -- Metadata
  updated_at TIMESTAMPTZ DEFAULT now(),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Indexes for efficient querying
CREATE INDEX IF NOT EXISTS idx_org_settings_alert_enabled
  ON org_settings (org_id, alert_enabled)
  WHERE alert_enabled = true;

-- Create a trigger to call the function before any update on the org_settings table
DROP TRIGGER IF EXISTS org_settings_updated_at ON org_settings;
CREATE TRIGGER org_settings_updated_at
BEFORE UPDATE ON org_settings
FOR EACH ROW
EXECUTE PROCEDURE trigger_set_timestamp();

COMMENT ON TABLE org_settings IS 'Organization-level configuration for alert notifications and thresholds';
COMMENT ON COLUMN org_settings.alert_email IS 'Email address to receive alert notifications (via Resend)';
COMMENT ON COLUMN org_settings.alert_webhook_url IS 'Generic webhook URL for custom alert integrations';
COMMENT ON COLUMN org_settings.alert_slack_webhook_url IS 'Slack incoming webhook URL for rich alert messages';
COMMENT ON COLUMN org_settings.alert_pagerduty_routing_key IS 'PagerDuty routing key for incident creation via Events API v2';
COMMENT ON COLUMN org_settings.alert_threshold_percent IS 'Percentage degradation threshold before triggering alerts (default: 20%)';
COMMENT ON COLUMN org_settings.alert_enabled IS 'Master switch to enable/disable all alerting for this organization';

-- ============================================================================
-- Grant permissions (org-scoped security)
-- ============================================================================
-- This table follows BenchBot's org-scoped security model
-- All queries MUST filter by org_id
-- Only ADMIN+ roles can modify these settings

-- Note: Actual row-level security policies should be defined if using Postgres RLS
-- For now, application-level security via requireAccess() enforces org-scoping
