-- Migration: 018_pagerduty_to_zenduty
-- Description: Rename PagerDuty column to Zenduty (now platform-level, column deprecated)
-- Created: 2025-10-28
-- Related to: Enhanced Observability - Cost Optimization
--
-- NOTE: After this migration, Zenduty is configured via ZENDUTY_WEBHOOK_URL environment
-- variable at the platform level, not per-org. This column is kept for backward compatibility
-- but is no longer used by the application code.

-- ============================================================================
-- Rename PagerDuty column to Zenduty
-- ============================================================================

-- Rename the column from alert_pagerduty_routing_key to alert_zenduty_webhook_url
ALTER TABLE org_settings
  RENAME COLUMN alert_pagerduty_routing_key TO alert_zenduty_webhook_url;

-- Update the comment to reflect Zenduty integration
COMMENT ON COLUMN org_settings.alert_zenduty_webhook_url IS 'Zenduty webhook URL for incident creation via Generic Integration API (format: https://events.zenduty.com/integration/{account_id}/generic/{integration-key}/)';

-- ============================================================================
-- Migration Notes
-- ============================================================================
-- This migration renames the PagerDuty column to Zenduty for cost optimization.
-- Zenduty provides similar incident management capabilities at a lower cost point.
--
-- Zenduty Integration Format:
-- - Webhook URL: https://events.zenduty.com/integration/{account_id}/generic/{integration-key}/
-- - Required fields: message, alert_type
-- - Supported alert types: critical, warning, info, error, acknowledged, resolved
--
-- Migration is backward-compatible:
-- - Existing data is preserved (column rename only)
-- - Application code updated to use Zenduty API format
-- - No data transformation required
