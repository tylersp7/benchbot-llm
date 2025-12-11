-- Migration 045: Alert Preferences Table
-- Adds user_alert_preferences table for managing notification preferences

-- Create user_alert_preferences table
CREATE TABLE IF NOT EXISTS user_alert_preferences (
  preference_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  anomaly_alerts BOOLEAN DEFAULT true,
  forecast_alerts BOOLEAN DEFAULT true,
  threshold_alerts BOOLEAN DEFAULT true,
  email_notifications BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(org_id, user_id)
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_alert_prefs_org_user ON user_alert_preferences(org_id, user_id);

-- Add RLS policies
ALTER TABLE user_alert_preferences ENABLE ROW LEVEL SECURITY;

-- Users can read their own preferences
CREATE POLICY user_alert_preferences_select_policy ON user_alert_preferences
  FOR SELECT
  USING (auth.uid()::text = user_id);

-- Users can insert/update their own preferences
CREATE POLICY user_alert_preferences_insert_policy ON user_alert_preferences
  FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

CREATE POLICY user_alert_preferences_update_policy ON user_alert_preferences
  FOR UPDATE
  USING (auth.uid()::text = user_id)
  WITH CHECK (auth.uid()::text = user_id);

-- Add updated_at trigger
CREATE OR REPLACE FUNCTION update_alert_preferences_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER alert_preferences_update_timestamp
  BEFORE UPDATE ON user_alert_preferences
  FOR EACH ROW
  EXECUTE FUNCTION update_alert_preferences_timestamp();

-- Add dismissed_at column to alerts table if it exists
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'alerts'
  ) THEN
    ALTER TABLE alerts ADD COLUMN IF NOT EXISTS dismissed_at TIMESTAMP;
    CREATE INDEX IF NOT EXISTS idx_alerts_dismissed ON alerts(org_id, dismissed, created_at DESC);
  ELSE
    RAISE NOTICE 'alerts table not found; skipping dismissed_at column and index';
  END IF;
END
$$;
