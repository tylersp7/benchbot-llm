-- RLS and policies for FLA core tables plus supporting indexes
-- Scope: data_sources, metric_mapping, geo_metrics, public_data_*,
-- analyst_notes, user_onboarding_answers, dashboard_configs.

-- Helpers: org membership check
-- auth.uid() is the Clerk user_id mirrored in user_profiles.

-- data_sources
ALTER TABLE data_sources ENABLE ROW LEVEL SECURITY;
CREATE POLICY data_sources_select ON data_sources
  FOR SELECT USING (
    auth.role() = 'service_role'
    OR EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.org_id = org_id AND m.user_id = auth.uid()
    )
  );
CREATE POLICY data_sources_insert ON data_sources
  FOR INSERT WITH CHECK (
    auth.role() = 'service_role'
    OR EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.org_id = org_id AND m.user_id = auth.uid()
    )
  );
CREATE POLICY data_sources_update ON data_sources
  FOR UPDATE USING (
    auth.role() = 'service_role'
    OR EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.org_id = org_id AND m.user_id = auth.uid()
    )
  ) WITH CHECK (true);
CREATE POLICY data_sources_delete ON data_sources
  FOR DELETE USING (
    auth.role() = 'service_role'
    OR EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.org_id = org_id AND m.user_id = auth.uid()
    )
  );
CREATE INDEX IF NOT EXISTS data_sources_org_status ON data_sources(org_id, status);

-- metric_mapping
ALTER TABLE metric_mapping ENABLE ROW LEVEL SECURITY;
CREATE POLICY metric_mapping_select ON metric_mapping
  FOR SELECT USING (
    auth.role() = 'service_role'
    OR EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.org_id = org_id AND m.user_id = auth.uid()
    )
  );
CREATE POLICY metric_mapping_insert ON metric_mapping
  FOR INSERT WITH CHECK (
    auth.role() = 'service_role'
    OR EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.org_id = org_id AND m.user_id = auth.uid()
    )
  );
CREATE POLICY metric_mapping_update ON metric_mapping
  FOR UPDATE USING (
    auth.role() = 'service_role'
    OR EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.org_id = org_id AND m.user_id = auth.uid()
    )
  ) WITH CHECK (true);
CREATE POLICY metric_mapping_delete ON metric_mapping
  FOR DELETE USING (
    auth.role() = 'service_role'
    OR EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.org_id = org_id AND m.user_id = auth.uid()
    )
  );

-- geo_metrics
ALTER TABLE geo_metrics ENABLE ROW LEVEL SECURITY;
CREATE POLICY geo_metrics_select ON geo_metrics
  FOR SELECT USING (
    auth.role() = 'service_role'
    OR EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.org_id = org_id AND m.user_id = auth.uid()
    )
  );
CREATE POLICY geo_metrics_insert ON geo_metrics
  FOR INSERT WITH CHECK (
    auth.role() = 'service_role'
    OR EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.org_id = org_id AND m.user_id = auth.uid()
    )
  );
CREATE POLICY geo_metrics_update ON geo_metrics
  FOR UPDATE USING (
    auth.role() = 'service_role'
    OR EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.org_id = org_id AND m.user_id = auth.uid()
    )
  ) WITH CHECK (true);
CREATE POLICY geo_metrics_delete ON geo_metrics
  FOR DELETE USING (
    auth.role() = 'service_role'
    OR EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.org_id = org_id AND m.user_id = auth.uid()
    )
  );
CREATE INDEX IF NOT EXISTS geo_metrics_org_metric_date ON geo_metrics(org_id, metric, date DESC);

-- public data (readable to all authenticated users; writes restricted to service_role)
ALTER TABLE public_data_categories ENABLE ROW LEVEL SECURITY;
CREATE POLICY public_data_categories_select ON public_data_categories
  FOR SELECT USING (true);
CREATE POLICY public_data_categories_write ON public_data_categories
  FOR ALL USING (auth.role() = 'service_role') WITH CHECK (auth.role() = 'service_role');

ALTER TABLE public_data_points ENABLE ROW LEVEL SECURITY;
CREATE POLICY public_data_points_select ON public_data_points
  FOR SELECT USING (true);
CREATE POLICY public_data_points_write ON public_data_points
  FOR ALL USING (auth.role() = 'service_role') WITH CHECK (auth.role() = 'service_role');
CREATE INDEX IF NOT EXISTS public_data_points_geo_date ON public_data_points(geo, date);

-- analyst_notes
ALTER TABLE analyst_notes ENABLE ROW LEVEL SECURITY;
CREATE POLICY analyst_notes_select ON analyst_notes
  FOR SELECT USING (
    auth.role() = 'service_role'
    OR EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.org_id = org_id AND m.user_id = auth.uid()
    )
  );
CREATE POLICY analyst_notes_insert ON analyst_notes
  FOR INSERT WITH CHECK (
    auth.role() = 'service_role'
    OR EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.org_id = org_id AND m.user_id = auth.uid()
    )
  );
CREATE POLICY analyst_notes_update ON analyst_notes
  FOR UPDATE USING (
    auth.role() = 'service_role'
    OR EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.org_id = org_id AND m.user_id = auth.uid()
    )
  ) WITH CHECK (true);
CREATE POLICY analyst_notes_delete ON analyst_notes
  FOR DELETE USING (
    auth.role() = 'service_role'
    OR EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.org_id = org_id AND m.user_id = auth.uid()
    )
  );
CREATE INDEX IF NOT EXISTS analyst_notes_org_created ON analyst_notes(org_id, created_at DESC);

-- user_onboarding_answers
ALTER TABLE user_onboarding_answers ENABLE ROW LEVEL SECURITY;
CREATE POLICY user_onboarding_answers_select ON user_onboarding_answers
  FOR SELECT USING (
    auth.role() = 'service_role'
    OR auth.uid() = user_id
    OR EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.org_id = org_id AND m.user_id = auth.uid()
    )
  );
CREATE POLICY user_onboarding_answers_insert ON user_onboarding_answers
  FOR INSERT WITH CHECK (
    auth.role() = 'service_role'
    OR auth.uid() = user_id
    OR EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.org_id = org_id AND m.user_id = auth.uid()
    )
  );
CREATE POLICY user_onboarding_answers_update ON user_onboarding_answers
  FOR UPDATE USING (
    auth.role() = 'service_role'
    OR auth.uid() = user_id
    OR EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.org_id = org_id AND m.user_id = auth.uid()
    )
  ) WITH CHECK (true);
CREATE POLICY user_onboarding_answers_delete ON user_onboarding_answers
  FOR DELETE USING (
    auth.role() = 'service_role'
    OR auth.uid() = user_id
    OR EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.org_id = org_id AND m.user_id = auth.uid()
    )
  );

-- dashboard_configs
ALTER TABLE dashboard_configs ENABLE ROW LEVEL SECURITY;
CREATE POLICY dashboard_configs_select ON dashboard_configs
  FOR SELECT USING (
    auth.role() = 'service_role'
    OR EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.org_id = org_id AND m.user_id = auth.uid()
    )
  );
CREATE POLICY dashboard_configs_insert ON dashboard_configs
  FOR INSERT WITH CHECK (
    auth.role() = 'service_role'
    OR EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.org_id = org_id AND m.user_id = auth.uid()
    )
  );
CREATE POLICY dashboard_configs_update ON dashboard_configs
  FOR UPDATE USING (
    auth.role() = 'service_role'
    OR EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.org_id = org_id AND m.user_id = auth.uid()
    )
  ) WITH CHECK (true);
CREATE POLICY dashboard_configs_delete ON dashboard_configs
  FOR DELETE USING (
    auth.role() = 'service_role'
    OR EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.org_id = org_id AND m.user_id = auth.uid()
    )
  );
CREATE INDEX IF NOT EXISTS dashboard_configs_org_updated ON dashboard_configs(org_id, updated_at DESC);
