-- Reinstate and harden indexes for dashboard widget storage
-- Ensures org-scoped lookups remain efficient after previous cleanup.

-- Restore org index on legacy user_dashboard_widgets
CREATE INDEX IF NOT EXISTS idx_user_dashboard_widgets_org_id
  ON user_dashboard_widgets(org_id);

-- Add a helper index on widget_id for position lookups (org+widget unique still enforced)
CREATE INDEX IF NOT EXISTS idx_user_widget_positions_widget_id
  ON user_widget_positions(widget_id);
