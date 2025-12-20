-- Migration 054: Simplified Onboarding & Forecasting Tables
-- Per FunnelLIFT Simplified Onboarding and Dashboard Spec

-- Add new columns to user_onboarding_answers for simplified onboarding
ALTER TABLE user_onboarding_answers
ADD COLUMN IF NOT EXISTS website_url TEXT;

ALTER TABLE user_onboarding_answers
ADD COLUMN IF NOT EXISTS budget_range TEXT CHECK (budget_range IN ('under_500', '500_2k', '2k_10k', '10k_plus'));

ALTER TABLE user_onboarding_answers
ADD COLUMN IF NOT EXISTS primary_goal TEXT CHECK (primary_goal IN ('leads', 'sales', 'calls', 'store_visits', 'awareness'));

ALTER TABLE user_onboarding_answers
ADD COLUMN IF NOT EXISTS top_services TEXT;

ALTER TABLE user_onboarding_answers
ADD COLUMN IF NOT EXISTS competitors TEXT[];

ALTER TABLE user_onboarding_answers
ADD COLUMN IF NOT EXISTS success_measure TEXT;

-- Update mode check constraint to include 'simplified'
-- First drop the old constraint if it exists
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'user_onboarding_answers_mode_check') THEN
    ALTER TABLE user_onboarding_answers DROP CONSTRAINT user_onboarding_answers_mode_check;
  END IF;
END $$;

-- Add new constraint that includes 'simplified'
ALTER TABLE user_onboarding_answers
ADD CONSTRAINT user_onboarding_answers_mode_check CHECK (mode IN ('essentials', 'pro', 'simplified', 'simple'));

-- Also update dashboard_configs mode constraint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'dashboard_configs_mode_check') THEN
    ALTER TABLE dashboard_configs DROP CONSTRAINT dashboard_configs_mode_check;
  END IF;
END $$;

ALTER TABLE dashboard_configs
ADD CONSTRAINT dashboard_configs_mode_check CHECK (mode IN ('essentials', 'pro', 'simplified', 'simple'));

-- Forecast Snapshots: Stores weekly forecast snapshots for accuracy tracking
CREATE TABLE IF NOT EXISTS forecast_snapshots (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  org_id TEXT NOT NULL,
  metric_key TEXT NOT NULL,
  source_type TEXT NOT NULL,
  forecast_horizon_days INTEGER NOT NULL DEFAULT 7,
  generated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  forecast_start_date DATE NOT NULL,
  forecast_end_date DATE NOT NULL,
  forecast_values_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  confidence_score NUMERIC(5,2) CHECK (confidence_score >= 0 AND confidence_score <= 100),
  readiness_flags_json JSONB DEFAULT '{}'::jsonb,
  model_version TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_forecast_snapshots_org_metric ON forecast_snapshots(org_id, metric_key, generated_at DESC);
CREATE INDEX IF NOT EXISTS idx_forecast_snapshots_lookup ON forecast_snapshots(org_id, source_type, forecast_start_date);

-- Forecast Accuracy: Tracks forecast vs actual for confidence adjustment
CREATE TABLE IF NOT EXISTS forecast_accuracy (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  org_id TEXT NOT NULL,
  metric_key TEXT NOT NULL,
  source_type TEXT NOT NULL,
  horizon_days INTEGER NOT NULL,
  forecast_snapshot_id UUID REFERENCES forecast_snapshots(id) ON DELETE SET NULL,
  forecast_generated_at TIMESTAMPTZ NOT NULL,
  actual_window_start DATE NOT NULL,
  actual_window_end DATE NOT NULL,
  predicted_value NUMERIC,
  actual_value NUMERIC,
  error_absolute NUMERIC,
  error_percentage NUMERIC,
  error_metrics_json JSONB DEFAULT '{}'::jsonb,
  computed_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_forecast_accuracy_org_metric ON forecast_accuracy(org_id, metric_key, computed_at DESC);
CREATE INDEX IF NOT EXISTS idx_forecast_accuracy_recent ON forecast_accuracy(org_id, source_type, actual_window_end DESC);

-- External Signals: Stores public data signals (Google Trends, BLS, etc.)
CREATE TABLE IF NOT EXISTS external_signals (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  org_id TEXT NOT NULL,
  signal_type TEXT NOT NULL CHECK (signal_type IN ('google_trends', 'bls', 'census', 'fred', 'seasonality')),
  category TEXT,
  region TEXT,
  signal_date DATE NOT NULL,
  signal_value NUMERIC,
  signal_metadata_json JSONB DEFAULT '{}'::jsonb,
  fetched_at TIMESTAMPTZ DEFAULT now(),
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_external_signals_org_type ON external_signals(org_id, signal_type, signal_date DESC);
CREATE INDEX IF NOT EXISTS idx_external_signals_category ON external_signals(category, signal_date DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_external_signals_unique ON external_signals(org_id, signal_type, category, region, signal_date);

-- Recommendations: Stores generated recommendations per org
CREATE TABLE IF NOT EXISTS recommendations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  org_id TEXT NOT NULL,
  title TEXT NOT NULL,
  action_text TEXT NOT NULL,
  reason_text TEXT,
  supporting_signals JSONB DEFAULT '[]'::jsonb,
  confidence TEXT CHECK (confidence IN ('low', 'medium', 'high')),
  data_limitations TEXT[],
  expected_impact_range JSONB,
  source_type TEXT,
  priority INTEGER DEFAULT 50,
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'dismissed', 'completed')),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_recommendations_org_status ON recommendations(org_id, status, priority DESC);

-- RLS policies for new tables
ALTER TABLE forecast_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE forecast_accuracy ENABLE ROW LEVEL SECURITY;
ALTER TABLE external_signals ENABLE ROW LEVEL SECURITY;
ALTER TABLE recommendations ENABLE ROW LEVEL SECURITY;

DO $DO_BLOCK_POLICIES$
BEGIN
  -- Forecast Snapshots policies
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'forecast_snapshots_select' AND tablename = 'forecast_snapshots') THEN
    CREATE POLICY forecast_snapshots_select ON forecast_snapshots
      FOR SELECT USING (org_id = current_setting('app.current_org_id', true));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'forecast_snapshots_insert' AND tablename = 'forecast_snapshots') THEN
    CREATE POLICY forecast_snapshots_insert ON forecast_snapshots
      FOR INSERT WITH CHECK (org_id = current_setting('app.current_org_id', true));
  END IF;

  -- Forecast Accuracy policies
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'forecast_accuracy_select' AND tablename = 'forecast_accuracy') THEN
    CREATE POLICY forecast_accuracy_select ON forecast_accuracy
      FOR SELECT USING (org_id = current_setting('app.current_org_id', true));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'forecast_accuracy_insert' AND tablename = 'forecast_accuracy') THEN
    CREATE POLICY forecast_accuracy_insert ON forecast_accuracy
      FOR INSERT WITH CHECK (org_id = current_setting('app.current_org_id', true));
  END IF;

  -- External Signals policies
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'external_signals_select' AND tablename = 'external_signals') THEN
    CREATE POLICY external_signals_select ON external_signals
      FOR SELECT USING (org_id = current_setting('app.current_org_id', true));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'external_signals_insert' AND tablename = 'external_signals') THEN
    CREATE POLICY external_signals_insert ON external_signals
      FOR INSERT WITH CHECK (org_id = current_setting('app.current_org_id', true));
  END IF;

  -- Recommendations policies
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'recommendations_select' AND tablename = 'recommendations') THEN
    CREATE POLICY recommendations_select ON recommendations
      FOR SELECT USING (org_id = current_setting('app.current_org_id', true));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'recommendations_insert' AND tablename = 'recommendations') THEN
    CREATE POLICY recommendations_insert ON recommendations
      FOR INSERT WITH CHECK (org_id = current_setting('app.current_org_id', true));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'recommendations_update' AND tablename = 'recommendations') THEN
    CREATE POLICY recommendations_update ON recommendations
      FOR UPDATE USING (org_id = current_setting('app.current_org_id', true))
      WITH CHECK (org_id = current_setting('app.current_org_id', true));
  END IF;
END $DO_BLOCK_POLICIES$;

-- Trigger for recommendations updated_at
DROP TRIGGER IF EXISTS trg_recommendations_updated_at ON recommendations;
CREATE TRIGGER trg_recommendations_updated_at
  BEFORE UPDATE ON recommendations
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();
