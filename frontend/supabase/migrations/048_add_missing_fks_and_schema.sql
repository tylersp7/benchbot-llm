-- Migration 048: Add missing foreign keys and schema elements

-- Add missing columns to orgs table
ALTER TABLE orgs ADD COLUMN IF NOT EXISTS email_preferences JSONB DEFAULT '{"weekly_summary": true, "performance_alerts": true, "forecast_updates": true, "product_updates": false}'::jsonb;
ALTER TABLE orgs ADD COLUMN IF NOT EXISTS subscription_tier TEXT DEFAULT 'essentials' CHECK (subscription_tier IN ('essentials', 'pro', 'enterprise'));

-- Create email_send_log table
CREATE TABLE IF NOT EXISTS email_send_log (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  org_id TEXT NOT NULL,
  email_type TEXT NOT NULL,
  recipient TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('sent', 'failed', 'bounced')),
  error_message TEXT,
  sent_at TIMESTAMPTZ DEFAULT now(),
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_email_send_log_org_type ON email_send_log(org_id, email_type, sent_at DESC);

-- Add foreign key constraints that were missing

-- normalized_metrics_unified → providers
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint 
    WHERE conname = 'normalized_metrics_unified_source_provider_id_fkey'
  ) THEN
    ALTER TABLE normalized_metrics_unified 
    ADD CONSTRAINT normalized_metrics_unified_source_provider_id_fkey 
    FOREIGN KEY (source_provider_id) REFERENCES providers(id) ON DELETE SET NULL;
  END IF;
END $$;

-- user_onboarding_answers → orgs
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint 
    WHERE conname = 'user_onboarding_answers_org_id_fkey'
  ) THEN
    ALTER TABLE user_onboarding_answers 
    ADD CONSTRAINT user_onboarding_answers_org_id_fkey 
    FOREIGN KEY (org_id) REFERENCES orgs(org_id) ON DELETE CASCADE;
  END IF;
END $$;

-- dashboard_configs → orgs
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint 
    WHERE conname = 'dashboard_configs_org_id_fkey'
  ) THEN
    ALTER TABLE dashboard_configs 
    ADD CONSTRAINT dashboard_configs_org_id_fkey 
    FOREIGN KEY (org_id) REFERENCES orgs(org_id) ON DELETE CASCADE;
  END IF;
END $$;

-- user_alert_preferences → orgs
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint 
    WHERE conname = 'user_alert_preferences_org_id_fkey'
  ) THEN
    ALTER TABLE user_alert_preferences 
    ADD CONSTRAINT user_alert_preferences_org_id_fkey 
    FOREIGN KEY (org_id) REFERENCES orgs(org_id) ON DELETE CASCADE;
  END IF;
END $$;

-- analyst_notes → orgs
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint 
    WHERE conname = 'analyst_notes_org_id_fkey'
  ) THEN
    ALTER TABLE analyst_notes 
    ADD CONSTRAINT analyst_notes_org_id_fkey 
    FOREIGN KEY (org_id) REFERENCES orgs(org_id) ON DELETE CASCADE;
  END IF;
END $$;

-- Enable RLS on email_send_log
ALTER TABLE email_send_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY email_send_log_select ON email_send_log
  FOR SELECT USING (org_id = current_setting('app.current_org_id', true));

CREATE POLICY email_send_log_insert ON email_send_log
  FOR INSERT WITH CHECK (org_id = current_setting('app.current_org_id', true));
