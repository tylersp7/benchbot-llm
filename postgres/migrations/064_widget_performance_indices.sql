-- Migration: 064_widget_performance_indices
-- Description: Add optional performance indices for widget queries
-- Note: These indices optimize frequent dashboard widget queries

-- Index on widget_type for filtering by widget category
-- Useful for: "Get all kpi_cards for org", widget type analytics
CREATE INDEX IF NOT EXISTS idx_user_dashboard_widgets_type
ON user_dashboard_widgets (widget_type);

-- Composite index for recent widgets by org (most common query pattern)
-- Useful for: "Get latest widgets for org", widget gallery sorting
CREATE INDEX IF NOT EXISTS idx_user_dashboard_widgets_org_updated
ON user_dashboard_widgets (org_id, updated_at DESC);

-- Index for dashboard_configs updated_at (config versioning queries)
CREATE INDEX IF NOT EXISTS idx_dashboard_configs_updated
ON dashboard_configs (updated_at DESC);

-- Partial index for active export history (cron job optimization)
-- Only indexes non-terminal statuses that cron needs to process
CREATE INDEX IF NOT EXISTS idx_export_history_pending_jobs
ON export_history (created_at) WHERE status IN ('pending', 'generating');

-- Comments
COMMENT ON INDEX idx_user_dashboard_widgets_type IS 'Filter widgets by type (kpi_card, line_chart, etc.)';
COMMENT ON INDEX idx_user_dashboard_widgets_org_updated IS 'Fetch recent widgets for org dashboard';
COMMENT ON INDEX idx_dashboard_configs_updated IS 'Track config changes over time';
COMMENT ON INDEX idx_export_history_pending_jobs IS 'Optimize cron job queries for pending exports';
