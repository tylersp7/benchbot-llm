-- This migration creates the user_dashboard_widgets table for storing user-defined dashboard widget configurations.

CREATE TABLE IF NOT EXISTS user_dashboard_widgets (
  id SERIAL PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  widget_name TEXT NOT NULL,
  widget_type TEXT NOT NULL,
  config JSONB NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (org_id, widget_name)
);

-- Add an index for efficient lookups by org_id
CREATE INDEX IF NOT EXISTS idx_user_dashboard_widgets_org_id ON user_dashboard_widgets(org_id);


-- Create a trigger to call the function before any update on the user_dashboard_widgets table
DROP TRIGGER IF EXISTS set_timestamp ON user_dashboard_widgets;
CREATE TRIGGER set_timestamp
BEFORE UPDATE ON user_dashboard_widgets
FOR EACH ROW
EXECUTE PROCEDURE trigger_set_timestamp();
