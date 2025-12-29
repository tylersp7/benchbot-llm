-- Migration 067: A/B Testing Framework
-- Enables experiment tracking with statistical significance testing

-- Main experiments table
CREATE TABLE IF NOT EXISTS ab_experiments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,

  -- Experiment configuration
  hypothesis TEXT,
  primary_metric TEXT NOT NULL, -- e.g., "conversion_rate", "revenue", "ctr"
  secondary_metrics TEXT[] DEFAULT '{}',

  -- Variants
  control_name TEXT NOT NULL DEFAULT 'Control',
  variant_name TEXT NOT NULL DEFAULT 'Variant',

  -- Traffic allocation (0-100 percentage)
  control_allocation INTEGER NOT NULL DEFAULT 50,
  variant_allocation INTEGER NOT NULL DEFAULT 50,

  -- Statistical settings
  confidence_level NUMERIC NOT NULL DEFAULT 0.95, -- 95% confidence
  minimum_detectable_effect NUMERIC, -- e.g., 0.05 for 5% lift
  minimum_sample_size INTEGER,

  -- Timing
  start_date TIMESTAMPTZ,
  end_date TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'running', 'paused', 'completed', 'archived')),

  -- Results (cached for quick access)
  winner TEXT CHECK (winner IN ('control', 'variant', 'inconclusive', NULL)),
  is_significant BOOLEAN,
  p_value NUMERIC,
  lift_percentage NUMERIC,
  confidence_interval_low NUMERIC,
  confidence_interval_high NUMERIC,

  -- Metadata
  tags TEXT[] DEFAULT '{}',
  platform TEXT, -- e.g., "google_ads", "facebook", "landing_page"
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_ab_experiments_org_name
  ON ab_experiments(org_id, name);

CREATE INDEX IF NOT EXISTS idx_ab_experiments_org_status
  ON ab_experiments(org_id, status);

CREATE INDEX IF NOT EXISTS idx_ab_experiments_dates
  ON ab_experiments(org_id, start_date, end_date);

-- Daily observations/metrics for each variant
CREATE TABLE IF NOT EXISTS ab_experiment_observations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  experiment_id UUID NOT NULL REFERENCES ab_experiments(id) ON DELETE CASCADE,
  org_id TEXT NOT NULL,
  date DATE NOT NULL,
  variant TEXT NOT NULL CHECK (variant IN ('control', 'variant')),

  -- Core metrics
  visitors INTEGER NOT NULL DEFAULT 0,
  conversions INTEGER NOT NULL DEFAULT 0,
  revenue NUMERIC DEFAULT 0,

  -- Computed metrics (can be calculated from above)
  conversion_rate NUMERIC GENERATED ALWAYS AS (
    CASE WHEN visitors > 0 THEN conversions::numeric / visitors ELSE 0 END
  ) STORED,
  revenue_per_visitor NUMERIC GENERATED ALWAYS AS (
    CASE WHEN visitors > 0 THEN revenue / visitors ELSE 0 END
  ) STORED,

  -- Additional metrics storage (JSONB for flexibility)
  additional_metrics JSONB DEFAULT '{}',

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(experiment_id, date, variant)
);

CREATE INDEX IF NOT EXISTS idx_ab_observations_lookup
  ON ab_experiment_observations(experiment_id, variant, date DESC);

CREATE INDEX IF NOT EXISTS idx_ab_observations_org
  ON ab_experiment_observations(org_id, date DESC);

-- Experiment events/changelog
CREATE TABLE IF NOT EXISTS ab_experiment_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  experiment_id UUID NOT NULL REFERENCES ab_experiments(id) ON DELETE CASCADE,
  org_id TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN (
    'created', 'started', 'paused', 'resumed', 'completed', 'archived',
    'allocation_changed', 'metric_changed', 'winner_declared', 'note_added'
  )),
  event_data JSONB DEFAULT '{}',
  user_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ab_events_experiment
  ON ab_experiment_events(experiment_id, created_at DESC);

-- Enable RLS
ALTER TABLE ab_experiments ENABLE ROW LEVEL SECURITY;
ALTER TABLE ab_experiment_observations ENABLE ROW LEVEL SECURITY;
ALTER TABLE ab_experiment_events ENABLE ROW LEVEL SECURITY;

-- RLS Policies for ab_experiments
DO $DO_BLOCK_AB_EXPERIMENTS$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'ab_experiments_select_policy' AND tablename = 'ab_experiments') THEN
    CREATE POLICY ab_experiments_select_policy ON ab_experiments
      FOR SELECT USING (org_id = current_setting('app.current_org_id', true));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'ab_experiments_insert_policy' AND tablename = 'ab_experiments') THEN
    CREATE POLICY ab_experiments_insert_policy ON ab_experiments
      FOR INSERT WITH CHECK (org_id = current_setting('app.current_org_id', true));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'ab_experiments_update_policy' AND tablename = 'ab_experiments') THEN
    CREATE POLICY ab_experiments_update_policy ON ab_experiments
      FOR UPDATE USING (org_id = current_setting('app.current_org_id', true))
      WITH CHECK (org_id = current_setting('app.current_org_id', true));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'ab_experiments_delete_policy' AND tablename = 'ab_experiments') THEN
    CREATE POLICY ab_experiments_delete_policy ON ab_experiments
      FOR DELETE USING (org_id = current_setting('app.current_org_id', true));
  END IF;
END $DO_BLOCK_AB_EXPERIMENTS$;

-- RLS Policies for ab_experiment_observations
DO $DO_BLOCK_AB_OBSERVATIONS$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'ab_observations_select_policy' AND tablename = 'ab_experiment_observations') THEN
    CREATE POLICY ab_observations_select_policy ON ab_experiment_observations
      FOR SELECT USING (org_id = current_setting('app.current_org_id', true));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'ab_observations_insert_policy' AND tablename = 'ab_experiment_observations') THEN
    CREATE POLICY ab_observations_insert_policy ON ab_experiment_observations
      FOR INSERT WITH CHECK (org_id = current_setting('app.current_org_id', true));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'ab_observations_update_policy' AND tablename = 'ab_experiment_observations') THEN
    CREATE POLICY ab_observations_update_policy ON ab_experiment_observations
      FOR UPDATE USING (org_id = current_setting('app.current_org_id', true));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'ab_observations_delete_policy' AND tablename = 'ab_experiment_observations') THEN
    CREATE POLICY ab_observations_delete_policy ON ab_experiment_observations
      FOR DELETE USING (org_id = current_setting('app.current_org_id', true));
  END IF;
END $DO_BLOCK_AB_OBSERVATIONS$;

-- RLS Policies for ab_experiment_events
DO $DO_BLOCK_AB_EVENTS$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'ab_events_select_policy' AND tablename = 'ab_experiment_events') THEN
    CREATE POLICY ab_events_select_policy ON ab_experiment_events
      FOR SELECT USING (org_id = current_setting('app.current_org_id', true));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'ab_events_insert_policy' AND tablename = 'ab_experiment_events') THEN
    CREATE POLICY ab_events_insert_policy ON ab_experiment_events
      FOR INSERT WITH CHECK (org_id = current_setting('app.current_org_id', true));
  END IF;
END $DO_BLOCK_AB_EVENTS$;

-- Trigger for experiments updated_at
CREATE OR REPLACE FUNCTION set_ab_experiments_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_ab_experiments_updated_at ON ab_experiments;
CREATE TRIGGER trg_ab_experiments_updated_at
  BEFORE UPDATE ON ab_experiments
  FOR EACH ROW
  EXECUTE FUNCTION set_ab_experiments_updated_at();
