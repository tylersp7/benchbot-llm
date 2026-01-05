-- Migration 092: Drop orphan FK constraints that may cause onboarding failures
-- These constraints may have been added manually and cause issues when
-- Clerk webhooks haven't synced org/user data before onboarding completion.

-- Drop user_onboarding_answers_user_id_fkey if it exists
-- (This constraint shouldn't exist per our migrations, but may have been added manually)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'user_onboarding_answers_user_id_fkey'
  ) THEN
    ALTER TABLE user_onboarding_answers
    DROP CONSTRAINT user_onboarding_answers_user_id_fkey;
    RAISE NOTICE 'Dropped user_onboarding_answers_user_id_fkey constraint';
  END IF;
END $$;

-- Note: We keep user_onboarding_answers_org_id_fkey as the defensive code
-- in the API ensures the org exists before inserting.
