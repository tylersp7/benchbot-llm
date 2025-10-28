-- Migration: 015_forecast_accuracy_alerts
-- Description: Add forecast_accuracy_alerts table for automated alerting on forecast degradation
-- Created: 2025-10-27
-- Related to: BenchBot_Forecast_Enhancements_Spec.md (Enhanced Observability)

-- ============================================================================
-- forecast_accuracy_alerts: Track accuracy degradation alerts and notifications
-- ============================================================================
CREATE TABLE IF NOT EXISTS forecast_accuracy_alerts (
  id TEXT PRIMARY KEY,  -- format: {orgId}:{metric}:{model}:{timestamp}
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  severity TEXT NOT NULL CHECK (severity IN ('warning', 'critical')),
  metric TEXT NOT NULL,  -- 'Leads', 'Conversions', 'Spend', etc.
  message TEXT NOT NULL,
  degradation_percent FLOAT NOT NULL,  -- percentage degradation from baseline
  notified BOOLEAN DEFAULT FALSE,
  notified_at TIMESTAMPTZ,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Indexes for efficient querying and alerting
CREATE INDEX IF NOT EXISTS idx_forecast_accuracy_alerts_org
  ON forecast_accuracy_alerts (org_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_forecast_accuracy_alerts_unresolved
  ON forecast_accuracy_alerts (org_id, resolved_at)
  WHERE resolved_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_forecast_accuracy_alerts_unnotified
  ON forecast_accuracy_alerts (org_id, notified)
  WHERE notified = FALSE;

CREATE INDEX IF NOT EXISTS idx_forecast_accuracy_alerts_severity
  ON forecast_accuracy_alerts (org_id, severity, created_at DESC);

COMMENT ON TABLE forecast_accuracy_alerts IS 'Tracks forecast accuracy degradation alerts and notification status';
COMMENT ON COLUMN forecast_accuracy_alerts.id IS 'Composite key: {orgId}:{metric}:{model}:{timestamp}';
COMMENT ON COLUMN forecast_accuracy_alerts.severity IS 'Alert severity: warning (>20% degradation), critical (>40% degradation)';
COMMENT ON COLUMN forecast_accuracy_alerts.degradation_percent IS 'Percentage increase in MAE compared to baseline (recent 7 days vs prior 30-7 days)';
COMMENT ON COLUMN forecast_accuracy_alerts.notified IS 'True if notification was sent via email/webhook';
COMMENT ON COLUMN forecast_accuracy_alerts.resolved_at IS 'Timestamp when accuracy returned to acceptable levels (NULL if unresolved)';

-- ============================================================================
-- Grant permissions (org-scoped security)
-- ============================================================================
-- This table follows BenchBot's org-scoped security model
-- All queries MUST filter by org_id

-- Note: Actual row-level security policies should be defined if using Postgres RLS
-- For now, application-level security via requireAccess() enforces org-scoping
