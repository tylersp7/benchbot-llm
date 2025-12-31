-- Migration 075: Seed Zero-Lead Guidance A/B Experiment
-- Creates the experiment record for guidance messaging A/B test
-- Note: This is a "draft" status - set to "running" when ready to activate

-- Insert experiment for each organization (uses a function to get all orgs)
-- For initial setup, we'll create a template experiment that can be cloned
-- or we can seed it per-org when they first request guidance

-- Create a function to seed the experiment for an org
CREATE OR REPLACE FUNCTION seed_guidance_experiment(p_org_id TEXT)
RETURNS UUID AS $$
DECLARE
  v_experiment_id UUID;
BEGIN
  -- Check if experiment already exists for this org
  SELECT id INTO v_experiment_id
  FROM ab_experiments
  WHERE org_id = p_org_id
    AND name = 'Zero Lead Guidance Messaging';

  IF v_experiment_id IS NOT NULL THEN
    RETURN v_experiment_id;
  END IF;

  -- Create new experiment
  INSERT INTO ab_experiments (
    org_id,
    name,
    description,
    hypothesis,
    primary_metric,
    secondary_metrics,
    control_name,
    variant_name,
    control_allocation,
    variant_allocation,
    confidence_level,
    minimum_detectable_effect,
    minimum_sample_size,
    status,
    tags,
    platform
  ) VALUES (
    p_org_id,
    'Zero Lead Guidance Messaging',
    'Testing different messaging approaches for zero-lead guidance to improve user action rates',
    'More actionable messaging will increase guidance action click-through rates by 15%',
    'conversion_rate',  -- Primary: action click-through rate
    ARRAY['time_to_first_lead', 'guidance_feedback_score', 'guidance_dismiss_rate'],
    'Control',
    'Actionable/Educational',  -- Combined variant (actionable + educational)
    34,  -- 34% control
    66,  -- 66% variant (33% actionable + 33% educational)
    0.95,  -- 95% confidence
    0.15,  -- 15% minimum detectable effect
    100,   -- Minimum 100 observations per variant
    'draft',  -- Start as draft, activate when ready
    ARRAY['guidance', 'messaging', 'a/b-test'],
    'dashboard'
  )
  RETURNING id INTO v_experiment_id;

  -- Log creation event
  INSERT INTO ab_experiment_events (
    experiment_id,
    org_id,
    event_type,
    event_data
  ) VALUES (
    v_experiment_id,
    p_org_id,
    'created',
    jsonb_build_object(
      'source', 'migration_075',
      'created_at', NOW()
    )
  );

  RETURN v_experiment_id;
END;
$$ LANGUAGE plpgsql;

-- Create index for faster experiment lookups by name
CREATE INDEX IF NOT EXISTS idx_ab_experiments_name
  ON ab_experiments (name)
  WHERE name = 'Zero Lead Guidance Messaging';

-- Add comment explaining the experiment
COMMENT ON FUNCTION seed_guidance_experiment(TEXT) IS
  'Seeds the Zero Lead Guidance A/B experiment for an organization. '
  'Call this function when an org first requests guidance or during onboarding. '
  'The experiment starts in draft status and must be activated via admin UI or API.';

-- Create a view for easy experiment status checking
CREATE OR REPLACE VIEW guidance_experiment_status AS
SELECT
  org_id,
  id AS experiment_id,
  status,
  winner,
  is_significant,
  p_value,
  lift_percentage,
  start_date,
  end_date,
  CASE
    WHEN status = 'draft' THEN 'Not started - activate to begin'
    WHEN status = 'running' AND NOT COALESCE(is_significant, false) THEN 'Running - collecting data'
    WHEN status = 'running' AND COALESCE(is_significant, false) THEN 'Running - significance reached'
    WHEN status = 'completed' THEN 'Completed - winner: ' || COALESCE(winner, 'inconclusive')
    ELSE status
  END AS status_description
FROM ab_experiments
WHERE name = 'Zero Lead Guidance Messaging';

COMMENT ON VIEW guidance_experiment_status IS
  'Quick status view for the Zero Lead Guidance A/B experiment across all organizations';
