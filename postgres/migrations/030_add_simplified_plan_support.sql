-- Add plan_tier to distinguish between user plans and set a sensible default.
ALTER TABLE public.orgs
ADD COLUMN plan_tier TEXT NOT NULL DEFAULT 'essentials';

-- Add a JSONB column to store structured answers from the new onboarding flow.
ALTER TABLE public.orgs
ADD COLUMN onboarding_answers JSONB;

-- Add an index to efficiently query for orgs on a specific plan.
CREATE INDEX idx_orgs_plan_tier ON public.orgs(plan_tier);
