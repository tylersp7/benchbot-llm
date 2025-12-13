-- Migration 053: Add missing columns to user_onboarding_answers
-- The table was created by 019_fla_core.sql without these columns,
-- and 047_onboarding_and_dashboard_configs.sql couldn't add them
-- because CREATE TABLE IF NOT EXISTS doesn't modify existing tables.

-- Add answers column (stores raw form answers as JSON)
ALTER TABLE user_onboarding_answers
ADD COLUMN IF NOT EXISTS answers JSONB NOT NULL DEFAULT '{}'::jsonb;

-- Add mode column (simple/pro)
ALTER TABLE user_onboarding_answers
ADD COLUMN IF NOT EXISTS mode TEXT;

-- Add quality_warnings column
ALTER TABLE user_onboarding_answers
ADD COLUMN IF NOT EXISTS quality_warnings TEXT[] DEFAULT '{}';

-- Add has_forecast_data column
ALTER TABLE user_onboarding_answers
ADD COLUMN IF NOT EXISTS has_forecast_data BOOLEAN DEFAULT false;

-- Add updated_at column for tracking changes
ALTER TABLE user_onboarding_answers
ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();

-- Create trigger for updated_at if it doesn't exist
DROP TRIGGER IF EXISTS trg_onboarding_answers_updated_at ON user_onboarding_answers;
CREATE TRIGGER trg_onboarding_answers_updated_at
  BEFORE UPDATE ON user_onboarding_answers
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

-- Add unique constraint on (org_id, user_id) for upsert support
-- This allows ON CONFLICT (org_id, user_id) in INSERT statements
CREATE UNIQUE INDEX IF NOT EXISTS user_onboarding_answers_org_user_unique
  ON user_onboarding_answers(org_id, user_id);
