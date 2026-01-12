-- Migration: Add missing columns to recommendations table
-- Purpose: Enable outcome tracking for recommendation effectiveness measurement
-- Related job: measure-recommendation-outcomes

-- Add missing columns to recommendations table
DO $$
BEGIN
  -- recommendation_type for categorizing recommendation actions
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'recommendations' AND column_name = 'recommendation_type') THEN
    ALTER TABLE recommendations ADD COLUMN recommendation_type TEXT;
  END IF;

  -- acted_at timestamp for when user took action on recommendation
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'recommendations' AND column_name = 'acted_at') THEN
    ALTER TABLE recommendations ADD COLUMN acted_at TIMESTAMPTZ;
  END IF;

  -- outcome_measured_at for when we measured the outcome
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'recommendations' AND column_name = 'outcome_measured_at') THEN
    ALTER TABLE recommendations ADD COLUMN outcome_measured_at TIMESTAMPTZ;
  END IF;

  -- outcome_success boolean for whether the recommendation improved metrics
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'recommendations' AND column_name = 'outcome_success') THEN
    ALTER TABLE recommendations ADD COLUMN outcome_success BOOLEAN;
  END IF;

  -- baseline_value for pre-action metric value
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'recommendations' AND column_name = 'baseline_value') THEN
    ALTER TABLE recommendations ADD COLUMN baseline_value NUMERIC;
  END IF;

  -- outcome_value for post-action metric value
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'recommendations' AND column_name = 'outcome_value') THEN
    ALTER TABLE recommendations ADD COLUMN outcome_value NUMERIC;
  END IF;

  -- change_percent for percentage change
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'recommendations' AND column_name = 'change_percent') THEN
    ALTER TABLE recommendations ADD COLUMN change_percent NUMERIC;
  END IF;
END $$;

-- Index for finding recommendations ready for outcome measurement
CREATE INDEX IF NOT EXISTS idx_recommendations_outcome_pending
  ON recommendations(acted_at)
  WHERE acted_at IS NOT NULL AND outcome_measured_at IS NULL;

-- Index for outcome analysis
CREATE INDEX IF NOT EXISTS idx_recommendations_outcomes
  ON recommendations(outcome_success, recommendation_type)
  WHERE outcome_measured_at IS NOT NULL;

-- Backfill recommendation_type from source_type if available
UPDATE recommendations
SET recommendation_type = COALESCE(source_type, 'default')
WHERE recommendation_type IS NULL;
