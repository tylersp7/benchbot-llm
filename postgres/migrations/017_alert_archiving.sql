-- Migration: 017_alert_archiving
-- Description: Add archiving support to forecast_accuracy_alerts table
-- Created: 2025-10-27
-- Related to: Alert cleanup/archiving with retention policy

-- ============================================================================
-- Add archived_at column for soft delete functionality
-- ============================================================================

ALTER TABLE forecast_accuracy_alerts
ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ DEFAULT NULL;

-- ============================================================================
-- Create index for efficient cleanup queries
-- ============================================================================

-- Index for finding archived alerts to hard delete
CREATE INDEX IF NOT EXISTS idx_forecast_accuracy_alerts_archived
  ON forecast_accuracy_alerts (archived_at)
  WHERE archived_at IS NOT NULL;

-- Index for finding old resolved alerts to archive
CREATE INDEX IF NOT EXISTS idx_forecast_accuracy_alerts_resolved_unarchived
  ON forecast_accuracy_alerts (resolved_at)
  WHERE resolved_at IS NOT NULL AND archived_at IS NULL;

-- ============================================================================
-- Update existing queries to exclude archived alerts by default
-- ============================================================================

COMMENT ON COLUMN forecast_accuracy_alerts.archived_at IS 'Timestamp when alert was archived (soft delete). Archived alerts are excluded from active queries.';

-- ============================================================================
-- Retention Policy Documentation
-- ============================================================================

/*
RETENTION POLICY:
- Unresolved alerts: Kept indefinitely until resolved
- Resolved alerts: Kept for 90 days (default), then archived
- Archived alerts: Soft deleted (archived_at set), kept for 365 days
- Old archived alerts: Hard deleted after 365 days

CLEANUP SCHEDULE:
- Cron job: /api/cron/cleanup-alerts
- Recommended: Weekly (Sunday 3:00 AM UTC)
- Configurable via ?retention=<days> query parameter

QUERYING:
- Active alerts: WHERE archived_at IS NULL
- Archived alerts: WHERE archived_at IS NOT NULL
- All alerts (audit): No WHERE clause on archived_at
*/
