-- 044_widget_positions_and_config.sql
-- Migration for Phase 2.4: Database Schema Additions
-- Adds user_widget_positions, user_dashboard_config, and dashboard_widgets tables

-- 1. User Widget Positions Table
-- Stores layout positions for widgets on the dashboard
CREATE TABLE IF NOT EXISTS user_widget_positions (
  id SERIAL PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  widget_id INTEGER NOT NULL,
  row INTEGER NOT NULL DEFAULT 0,
  col INTEGER NOT NULL DEFAULT 0,
  width INTEGER NOT NULL DEFAULT 400,
  height INTEGER NOT NULL DEFAULT 300,
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (org_id, widget_id)
);

-- Index for efficient position lookups
CREATE INDEX IF NOT EXISTS idx_user_widget_positions_org_id 
  ON user_widget_positions(org_id);

-- 2. User Dashboard Config Table
-- Stores dashboard configuration per organization
CREATE TABLE IF NOT EXISTS user_dashboard_config (
  id SERIAL PRIMARY KEY,
  org_id TEXT NOT NULL UNIQUE REFERENCES orgs(org_id) ON DELETE CASCADE,
  mode TEXT NOT NULL DEFAULT 'essentials' CHECK (mode IN ('essentials', 'pro')),
  config JSONB NOT NULL DEFAULT '{}',
  theme TEXT DEFAULT 'default',
  layout TEXT DEFAULT 'grid' CHECK (layout IN ('grid', 'stack')),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index for config lookups
CREATE INDEX IF NOT EXISTS idx_user_dashboard_config_org_id 
  ON user_dashboard_config(org_id);

-- 3. Dashboard Widgets Table (enhanced from migration 029)
-- Stores custom widget definitions
CREATE TABLE IF NOT EXISTS dashboard_widgets (
  id SERIAL PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  widget_name TEXT NOT NULL,
  widget_type TEXT NOT NULL,
  config JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT unique_widget_per_org UNIQUE (org_id, widget_name)
);

-- Index for widget lookups
CREATE INDEX IF NOT EXISTS idx_dashboard_widgets_org_id 
  ON dashboard_widgets(org_id);

CREATE INDEX IF NOT EXISTS idx_dashboard_widgets_type 
  ON dashboard_widgets(widget_type);

-- 4. Update triggers for timestamp management
DROP TRIGGER IF EXISTS set_timestamp ON user_widget_positions;
CREATE TRIGGER set_timestamp
BEFORE UPDATE ON user_widget_positions
FOR EACH ROW
EXECUTE PROCEDURE trigger_set_timestamp();

DROP TRIGGER IF EXISTS set_timestamp ON user_dashboard_config;
CREATE TRIGGER set_timestamp
BEFORE UPDATE ON user_dashboard_config
FOR EACH ROW
EXECUTE PROCEDURE trigger_set_timestamp();

DROP TRIGGER IF EXISTS set_timestamp ON dashboard_widgets;
CREATE TRIGGER set_timestamp
BEFORE UPDATE ON dashboard_widgets
FOR EACH ROW
EXECUTE PROCEDURE trigger_set_timestamp();

-- 5. Row-Level Security (RLS) policies
ALTER TABLE user_widget_positions ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_dashboard_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE dashboard_widgets ENABLE ROW LEVEL SECURITY;

-- RLS policies for user_widget_positions
CREATE POLICY user_widget_positions_org_isolation ON user_widget_positions
  FOR ALL
  USING (org_id = current_setting('app.current_org_id', TRUE));

-- RLS policies for user_dashboard_config
CREATE POLICY user_dashboard_config_org_isolation ON user_dashboard_config
  FOR ALL
  USING (org_id = current_setting('app.current_org_id', TRUE));

-- RLS policies for dashboard_widgets
CREATE POLICY dashboard_widgets_org_isolation ON dashboard_widgets
  FOR ALL
  USING (org_id = current_setting('app.current_org_id', TRUE));

-- 6. Comments for documentation
COMMENT ON TABLE user_widget_positions IS 'Stores widget layout positions and sizes for each organization';
COMMENT ON TABLE user_dashboard_config IS 'Stores dashboard configuration (mode, theme, layout) per organization';
COMMENT ON TABLE dashboard_widgets IS 'Stores custom widget definitions created by organizations';

COMMENT ON COLUMN user_widget_positions.row IS 'Row position in grid layout (0-indexed)';
COMMENT ON COLUMN user_widget_positions.col IS 'Column position in grid layout (0-indexed)';
COMMENT ON COLUMN user_widget_positions.width IS 'Widget width in pixels';
COMMENT ON COLUMN user_widget_positions.height IS 'Widget height in pixels';

COMMENT ON COLUMN user_dashboard_config.mode IS 'Dashboard mode: essentials (simplified) or pro (advanced)';
COMMENT ON COLUMN user_dashboard_config.theme IS 'Dashboard theme: default, dark, light, custom';
COMMENT ON COLUMN user_dashboard_config.layout IS 'Layout type: grid (flexible) or stack (vertical)';
