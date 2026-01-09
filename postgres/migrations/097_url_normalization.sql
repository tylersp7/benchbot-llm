-- Add website_domain column to user_onboarding_answers
-- This stores the normalized domain extracted from website_url for analytics

ALTER TABLE user_onboarding_answers
  ADD COLUMN IF NOT EXISTS website_domain TEXT;

-- Index for analytics queries by domain
CREATE INDEX IF NOT EXISTS idx_user_onboarding_answers_website_domain
  ON user_onboarding_answers (website_domain)
  WHERE website_domain IS NOT NULL;

-- Backfill existing records by extracting domain from website_url
-- Uses regexp to remove protocol and www prefix
UPDATE user_onboarding_answers
SET website_domain = LOWER(
  REGEXP_REPLACE(
    REGEXP_REPLACE(
      REGEXP_REPLACE(website_url, '^https?://', ''),
      '^www\.', ''
    ),
    '/.*$', ''
  )
)
WHERE website_url IS NOT NULL
  AND website_domain IS NULL;

COMMENT ON COLUMN user_onboarding_answers.website_domain IS
  'Normalized domain extracted from website_url (e.g., example.com without www or protocol)';
