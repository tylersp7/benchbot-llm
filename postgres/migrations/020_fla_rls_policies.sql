-- RLS and policies for FLA core tables plus supporting indexes
-- Scope: data_sources, metric_mapping, geo_metrics, public_data_*,
-- analyst_notes, user_onboarding_answers, dashboard_configs.

-- Helpers: org membership check
-- auth.uid() is the Clerk user_id mirrored in user_profiles.

-- data_sources
ALTER TABLE data_sources ENABLE ROW LEVEL SECURITY;

-- metric_mapping
ALTER TABLE metric_mapping ENABLE ROW LEVEL SECURITY;

-- geo_metrics
ALTER TABLE geo_metrics ENABLE ROW LEVEL SECURITY;

-- public data (readable to all authenticated users; writes restricted to service_role)
ALTER TABLE public_data_categories ENABLE ROW LEVEL SECURITY;

ALTER TABLE public_data_points ENABLE ROW LEVEL SECURITY;

-- analyst_notes
ALTER TABLE analyst_notes ENABLE ROW LEVEL SECURITY;

-- user_onboarding_answers
ALTER TABLE user_onboarding_answers ENABLE ROW LEVEL SECURITY;

-- dashboard_configs
ALTER TABLE dashboard_configs ENABLE ROW LEVEL SECURITY;