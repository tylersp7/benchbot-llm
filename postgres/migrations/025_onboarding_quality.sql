-- Add quality metadata to onboarding answers for spec compliance with data quality gating
ALTER TABLE user_onboarding_answers
  ADD COLUMN IF NOT EXISTS quality_warnings TEXT[] DEFAULT '{}'::text[];

ALTER TABLE user_onboarding_answers
  ADD COLUMN IF NOT EXISTS has_forecast_data BOOLEAN DEFAULT FALSE;
