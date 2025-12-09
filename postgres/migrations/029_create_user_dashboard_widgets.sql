-- This migration creates the user_dashboard_widgets table for storing user-defined dashboard widget configurations.

CREATE TABLE IF NOT EXISTS user_dashboard_widgets (
  id SERIAL PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  widget_name TEXT NOT NULL,
  widget_type TEXT NOT NULL,
  config JSONB NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (org_id, widget_name)
);

-- Add an index for efficient lookups by org_id
CREATE INDEX IF NOT EXISTS idx_user_dashboard_widgets_org_id ON user_dashboard_widgets(org_id);

-- Create a function to automatically update the updated_at timestamp
-- This reuses the function created in previous migrations.
-- If the function doesn't exist, this will create it.
CREATE OR REPLACE FUNCTION trigger_set_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create a trigger to call the function before any update on the user_dashboard_widgets table
CREATE TRIGGER set_timestamp
BEFORE UPDATE ON user_dashboard_widgets
FOR EACH ROW
EXECUTE PROCEDURE trigger_set_timestamp();
