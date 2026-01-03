-- Migration: 071_performance_indexes_p1
-- Description: Add missing performance indexes for common query patterns
-- Priority: P1-9 (Performance, reliability)
-- Note: All indexes are wrapped in conditional blocks to handle missing tables gracefully

-- Helper function to safely create an index if table exists
DO $$
DECLARE
  create_index_sql TEXT;
BEGIN
  -- 1. NORMALIZED METRICS UNIFIED
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'normalized_metrics_unified' AND table_schema = 'public') THEN
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_normalized_metrics_unified_org_date ON normalized_metrics_unified (org_id, date DESC)';
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_normalized_metrics_unified_org_type_date ON normalized_metrics_unified (org_id, metric_type, date DESC)';
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_normalized_metrics_unified_org_channel_date ON normalized_metrics_unified (org_id, channel, date DESC)';
  END IF;

  -- 2. ALERTS TABLE
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'alerts' AND table_schema = 'public') THEN
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_alerts_org_active ON alerts (org_id, created_at DESC) WHERE dismissed = false';
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_alerts_org_undismissed ON alerts (org_id, created_at DESC) WHERE dismissed_at IS NULL';
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_alerts_org_type_created ON alerts (org_id, alert_type, created_at DESC)';
  END IF;

  -- 3. FORECAST SERIES
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'forecast_series' AND table_schema = 'public') THEN
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_forecast_series_org_created ON forecast_series (org_id, created_at DESC)';
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_forecast_series_org_platform_created ON forecast_series (org_id, platform, created_at DESC)';
  END IF;

  -- 4. GOAL TARGETS
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'goal_targets' AND table_schema = 'public') THEN
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_goal_targets_org ON goal_targets (org_id)';
  END IF;

  -- 5. REPORT HISTORY
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'report_history' AND table_schema = 'public') THEN
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_report_history_org_created ON report_history (org_id, created_at DESC)';
  END IF;

  -- 6. ANALYST NOTES
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'analyst_notes' AND table_schema = 'public') THEN
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_analyst_notes_org_created ON analyst_notes (org_id, created_at DESC)';
  END IF;

  -- 7. REPORT SCHEDULES
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'report_schedules' AND table_schema = 'public') THEN
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_report_schedules_org_created ON report_schedules (org_id, created_at DESC)';
    -- Only create enabled index if column exists
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'report_schedules' AND column_name = 'enabled') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_report_schedules_active ON report_schedules (next_run_at) WHERE enabled = true';
    END IF;
  END IF;

  -- 8. PLATFORM FORECASTS
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'platform_forecasts' AND table_schema = 'public') THEN
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_platform_forecasts_org_platform ON platform_forecasts (org_id, platform, created_at DESC)';
  END IF;

  -- 9. EXT_SIGNALS
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'ext_signals' AND table_schema = 'public') THEN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ext_signals' AND column_name = 'signal_type') THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_ext_signals_org_type_ts ON ext_signals (org_id, signal_type, ts DESC)';
    END IF;
  END IF;

  -- 10. COMPARISONS
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'comparisons' AND table_schema = 'public') THEN
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_comparisons_org_default_created ON comparisons (org_id, is_default DESC, created_at DESC)';
  END IF;

  -- 11. AUDIO SUMMARIES
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'audio_summaries' AND table_schema = 'public') THEN
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_audio_summaries_org_created ON audio_summaries (org_id, created_at DESC)';
  END IF;

  -- 12. API USAGE LOGS
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'api_usage_logs' AND table_schema = 'public') THEN
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_api_usage_logs_org_created ON api_usage_logs (org_id, created_at DESC)';
  END IF;
END $$;
