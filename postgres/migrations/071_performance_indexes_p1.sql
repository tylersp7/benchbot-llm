-- Migration: 071_performance_indexes_p1
-- Description: Add missing performance indexes for common query patterns
-- Priority: P1-9 (Performance, reliability)
--
-- Analysis based on API route query patterns:
-- - SSE streaming (dashboard-updates.ts)
-- - Smart alerts (smart-alerts.ts)
-- - Forecast recommendations
-- - Dashboard data fetching

-- =============================================================================
-- 1. NORMALIZED METRICS UNIFIED - Time-series queries
-- =============================================================================
-- Pattern: WHERE org_id = $1 AND date >= NOW() - INTERVAL 'N hours/days'
-- Used by: SSE streaming, dashboard data, forecasting

CREATE INDEX IF NOT EXISTS idx_normalized_metrics_unified_org_date
ON normalized_metrics_unified (org_id, date DESC);

-- Composite for metric filtering
-- Pattern: WHERE org_id = $1 AND metric_type = 'spend' AND date >= ...
CREATE INDEX IF NOT EXISTS idx_normalized_metrics_unified_org_type_date
ON normalized_metrics_unified (org_id, metric_type, date DESC);

-- Channel-based filtering for platform comparisons
CREATE INDEX IF NOT EXISTS idx_normalized_metrics_unified_org_channel_date
ON normalized_metrics_unified (org_id, channel, date DESC);

-- =============================================================================
-- 2. ALERTS TABLE - Active alerts queries
-- =============================================================================
-- Pattern: WHERE org_id = $1 AND dismissed = false ORDER BY created_at DESC
-- Pattern: WHERE org_id = $1 AND dismissed_at IS NULL AND created_at >= ...

CREATE INDEX IF NOT EXISTS idx_alerts_org_active
ON alerts (org_id, created_at DESC) WHERE dismissed = false;

-- Alternative for dismissed_at pattern
CREATE INDEX IF NOT EXISTS idx_alerts_org_undismissed
ON alerts (org_id, created_at DESC) WHERE dismissed_at IS NULL;

-- Type-based filtering
CREATE INDEX IF NOT EXISTS idx_alerts_org_type_created
ON alerts (org_id, alert_type, created_at DESC);

-- =============================================================================
-- 3. FORECAST SERIES - Recent forecasts
-- =============================================================================
-- Pattern: WHERE org_id = $1 AND created_at >= CURRENT_DATE - INTERVAL '1 day'
-- Used by: Smart alerts, dashboard widgets

CREATE INDEX IF NOT EXISTS idx_forecast_series_org_created
ON forecast_series (org_id, created_at DESC);

-- Platform-specific forecasts
CREATE INDEX IF NOT EXISTS idx_forecast_series_org_platform_created
ON forecast_series (org_id, platform, created_at DESC);

-- =============================================================================
-- 4. GOAL TARGETS - Goal progress queries
-- =============================================================================
-- Pattern: WHERE org_id = $1
CREATE INDEX IF NOT EXISTS idx_goal_targets_org
ON goal_targets (org_id);

-- =============================================================================
-- 5. REPORT HISTORY - Report listing
-- =============================================================================
-- Pattern: WHERE org_id = $1 ORDER BY created_at DESC
CREATE INDEX IF NOT EXISTS idx_report_history_org_created
ON report_history (org_id, created_at DESC);

-- =============================================================================
-- 6. ANALYST NOTES - Notes fetching
-- =============================================================================
-- Pattern: WHERE org_id = $1 ORDER BY created_at DESC
CREATE INDEX IF NOT EXISTS idx_analyst_notes_org_created
ON analyst_notes (org_id, created_at DESC);

-- =============================================================================
-- 7. REPORT SCHEDULES - Schedule listing
-- =============================================================================
-- Pattern: WHERE org_id = $1 ORDER BY created_at DESC
CREATE INDEX IF NOT EXISTS idx_report_schedules_org_created
ON report_schedules (org_id, created_at DESC);

-- Active schedules for cron processing
CREATE INDEX IF NOT EXISTS idx_report_schedules_active
ON report_schedules (next_run_at) WHERE enabled = true;

-- =============================================================================
-- 8. PLATFORM FORECASTS - Platform ranking
-- =============================================================================
-- Pattern: WHERE org_id = $1 AND platform = ANY($2)
CREATE INDEX IF NOT EXISTS idx_platform_forecasts_org_platform
ON platform_forecasts (org_id, platform, created_at DESC);

-- =============================================================================
-- 9. EXT_SIGNALS - External signal queries
-- =============================================================================
-- Pattern: WHERE org_id = $1 AND signal_type = $2 AND ts >= ...
CREATE INDEX IF NOT EXISTS idx_ext_signals_org_type_ts
ON ext_signals (org_id, signal_type, ts DESC);

-- =============================================================================
-- 10. COMPARISONS - Multi-client comparison queries
-- =============================================================================
-- Pattern: WHERE org_id = $1 ORDER BY is_default DESC, created_at DESC
CREATE INDEX IF NOT EXISTS idx_comparisons_org_default_created
ON comparisons (org_id, is_default DESC, created_at DESC);

-- =============================================================================
-- 11. AUDIO SUMMARIES - Audio summary lookup
-- =============================================================================
-- Pattern: WHERE org_id = $1 ORDER BY created_at DESC
CREATE INDEX IF NOT EXISTS idx_audio_summaries_org_created
ON audio_summaries (org_id, created_at DESC);

-- =============================================================================
-- 12. API USAGE LOGS - Billing/usage queries
-- =============================================================================
-- Pattern: WHERE org_id = $1 AND created_at >= CURRENT_DATE - INTERVAL '30 days'
CREATE INDEX IF NOT EXISTS idx_api_usage_logs_org_created
ON api_usage_logs (org_id, created_at DESC);

-- =============================================================================
-- COMMENTS
-- =============================================================================
COMMENT ON INDEX idx_normalized_metrics_unified_org_date IS 'Optimize time-series queries for dashboard and SSE streaming';
COMMENT ON INDEX idx_alerts_org_active IS 'Partial index for active (non-dismissed) alerts';
COMMENT ON INDEX idx_forecast_series_org_created IS 'Optimize recent forecast lookups';
COMMENT ON INDEX idx_report_schedules_active IS 'Partial index for cron processing of enabled schedules';
