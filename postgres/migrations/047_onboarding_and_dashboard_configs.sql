-- Migration 047: Onboarding answers + dashboard configs

CREATE TABLE IF NOT EXISTS user_onboarding_answers (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  org_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  industry TEXT,
  geography JSONB,
  goals TEXT[] DEFAULT '{}',
  experience_level TEXT,
  mode TEXT,
  quality_warnings TEXT[] DEFAULT '{}',
  has_forecast_data BOOLEAN DEFAULT false,
  answers JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(org_id, user_id)
);

CREATE TABLE IF NOT EXISTS dashboard_configs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  org_id TEXT NOT NULL,
  user_id TEXT,
  layout JSONB NOT NULL DEFAULT '[]'::jsonb,
  theme TEXT DEFAULT 'light',
  mode TEXT CHECK (mode IN ('simple','pro')) DEFAULT 'simple',
  config_json JSONB DEFAULT '{}'::jsonb,
  data_sources TEXT[] DEFAULT '{}',
  industry TEXT,
  geo TEXT,
  source TEXT DEFAULT 'auto',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_onboarding_answers_org_user ON user_onboarding_answers(org_id, user_id);
CREATE INDEX IF NOT EXISTS idx_dashboard_configs_org ON dashboard_configs(org_id, created_at DESC);

ALTER TABLE user_onboarding_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE dashboard_configs ENABLE ROW LEVEL SECURITY;

DO $DO_BLOCK_POLICY_ONBOARDING$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'onboarding_answers_select' AND tablename = 'user_onboarding_answers') THEN
    CREATE POLICY onboarding_answers_select ON user_onboarding_answers
      FOR SELECT USING (org_id = current_setting('app.current_org_id', true));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'onboarding_answers_upsert' AND tablename = 'user_onboarding_answers') THEN
    CREATE POLICY onboarding_answers_upsert ON user_onboarding_answers
      FOR INSERT WITH CHECK (org_id = current_setting('app.current_org_id', true));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'onboarding_answers_update' AND tablename = 'user_onboarding_answers') THEN
    CREATE POLICY onboarding_answers_update ON user_onboarding_answers
      FOR UPDATE USING (org_id = current_setting('app.current_org_id', true))
      WITH CHECK (org_id = current_setting('app.current_org_id', true));
  END IF;
END $DO_BLOCK_POLICY_ONBOARDING$;

DO $DO_BLOCK_POLICY_DASHBOARD$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'dashboard_configs_select' AND tablename = 'dashboard_configs') THEN
    CREATE POLICY dashboard_configs_select ON dashboard_configs
      FOR SELECT USING (org_id = current_setting('app.current_org_id', true));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'dashboard_configs_upsert' AND tablename = 'dashboard_configs') THEN
    CREATE POLICY dashboard_configs_upsert ON dashboard_configs
      FOR INSERT WITH CHECK (org_id = current_setting('app.current_org_id', true));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'dashboard_configs_update' AND tablename = 'dashboard_configs') THEN
    CREATE POLICY dashboard_configs_update ON dashboard_configs
      FOR UPDATE USING (org_id = current_setting('app.current_org_id', true))
      WITH CHECK (org_id = current_setting('app.current_org_id', true));
  END IF;
END $DO_BLOCK_POLICY_DASHBOARD$;

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_onboarding_answers_updated_at ON user_onboarding_answers;
CREATE TRIGGER trg_onboarding_answers_updated_at
  BEFORE UPDATE ON user_onboarding_answers
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_dashboard_configs_updated_at ON dashboard_configs;
CREATE TRIGGER trg_dashboard_configs_updated_at
  BEFORE UPDATE ON dashboard_configs
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();
