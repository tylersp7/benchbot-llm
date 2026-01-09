-- FunnelLift FLA core tables and views
-- Adds data source normalization scaffolding, public data overlays, geo metrics,
-- onboarding + dashboard config storage, analyst notes, and user/org feature flags.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

DROP TABLE IF EXISTS geo_metrics CASCADE;

CREATE TABLE IF NOT EXISTS data_sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  source_type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','connected','error','disconnected')),
  metadata_json JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (org_id, source_type)
);

CREATE TABLE IF NOT EXISTS metric_mapping (
  id BIGSERIAL PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  data_source_id UUID REFERENCES data_sources(id) ON DELETE CASCADE,
  upload_id UUID REFERENCES csv_uploads(id) ON DELETE SET NULL,
  mapping JSONB NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS metric_mapping_org ON metric_mapping(org_id, created_at DESC);

CREATE TABLE IF NOT EXISTS geo_metrics (
  id BIGSERIAL PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  geo_type TEXT NOT NULL CHECK (geo_type IN ('zip','county','state','national','global')),
  geo_code TEXT NOT NULL,
  metric TEXT NOT NULL,
  value NUMERIC(18,6) NOT NULL,
  date DATE NOT NULL,
  source_type TEXT,
  data_source_id UUID REFERENCES data_sources(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS geo_metrics_org_geo ON geo_metrics(org_id, geo_type, geo_code, date);

CREATE TABLE IF NOT EXISTS public_data_categories (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  source TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (name, source)
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'public_data_points'
  ) THEN
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'public_data_categories'
        AND column_name = 'id'
        AND data_type = 'uuid'
    ) THEN
      EXECUTE $ddl$
        CREATE TABLE public_data_points (
          id BIGSERIAL PRIMARY KEY,
          category_id UUID NOT NULL,
          geo TEXT NOT NULL,
          date DATE NOT NULL,
          value NUMERIC(18,6) NOT NULL,
          metadata JSONB DEFAULT '{}'::jsonb,
          created_at TIMESTAMPTZ DEFAULT now(),
          UNIQUE (category_id, geo, date)
        )
      $ddl$;
    ELSE
      EXECUTE $ddl$
        CREATE TABLE public_data_points (
          id BIGSERIAL PRIMARY KEY,
          category_id BIGINT NOT NULL,
          geo TEXT NOT NULL,
          date DATE NOT NULL,
          value NUMERIC(18,6) NOT NULL,
          metadata JSONB DEFAULT '{}'::jsonb,
          created_at TIMESTAMPTZ DEFAULT now(),
          UNIQUE (category_id, geo, date)
        )
      $ddl$;
    END IF;
  END IF;
END $$;

DO $$
DECLARE
  category_type TEXT;
  point_type TEXT;
BEGIN
  SELECT data_type INTO category_type
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name = 'public_data_categories'
    AND column_name = 'id';

  SELECT data_type INTO point_type
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name = 'public_data_points'
    AND column_name = 'category_id';

  IF category_type IS NOT NULL
     AND point_type IS NOT NULL
     AND category_type = point_type
     AND NOT EXISTS (
       SELECT 1 FROM information_schema.table_constraints
       WHERE table_schema = 'public'
         AND table_name = 'public_data_points'
         AND constraint_name = 'public_data_points_category_id_fkey'
     )
  THEN
    EXECUTE 'ALTER TABLE public_data_points ADD CONSTRAINT public_data_points_category_id_fkey FOREIGN KEY (category_id) REFERENCES public_data_categories(id) ON DELETE CASCADE';
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS analyst_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  report_id UUID REFERENCES reports(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  ai_model_version TEXT,
  mode TEXT DEFAULT 'pro' CHECK (mode IN ('essentials','pro','simplified')),
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS analyst_notes_org ON analyst_notes(org_id, created_at DESC);

CREATE TABLE IF NOT EXISTS user_onboarding_answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL REFERENCES user_profiles(user_id),
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  industry TEXT,
  geography JSONB,
  goals TEXT[],
  experience_level TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS dashboard_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  mode TEXT NOT NULL CHECK (mode IN ('essentials','pro','simplified')),
  config_json JSONB NOT NULL,
  data_sources TEXT[],
  industry TEXT,
  geo TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS dashboard_configs_org ON dashboard_configs(org_id, created_at DESC);

ALTER TABLE orgs ADD COLUMN IF NOT EXISTS default_user_mode TEXT CHECK (default_user_mode IN ('essentials','pro','simplified'));
ALTER TABLE orgs ADD COLUMN IF NOT EXISTS user_tier TEXT CHECK (user_tier IN ('agency','solo'));
ALTER TABLE orgs ADD COLUMN IF NOT EXISTS default_report_mode TEXT CHECK (default_report_mode IN ('simplified','advanced'));

ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS user_mode TEXT CHECK (user_mode IN ('essentials','pro','simplified'));
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS user_tier TEXT CHECK (user_tier IN ('agency','solo'));
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS report_mode TEXT CHECK (report_mode IN ('simplified','advanced'));

-- Unified metrics view over facts_daily for simplified querying
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'facts_daily'
  ) THEN
    CREATE OR REPLACE VIEW metrics_unified AS
    SELECT fd.org_id,
           fd.day AS date,
           'spend'::TEXT AS metric_name,
           fd.spend::NUMERIC AS metric_value,
           fd.source AS source,
           fd.account_id,
           fd.campaign_id,
           fd.upload_id
      FROM facts_daily fd
    UNION ALL
    SELECT fd.org_id, fd.day, 'impressions', fd.impressions::NUMERIC, fd.source, fd.account_id, fd.campaign_id, fd.upload_id
      FROM facts_daily fd
    UNION ALL
    SELECT fd.org_id, fd.day, 'clicks', fd.clicks::NUMERIC, fd.source, fd.account_id, fd.campaign_id, fd.upload_id
      FROM facts_daily fd
    UNION ALL
    SELECT fd.org_id, fd.day, 'leads', fd.leads::NUMERIC, fd.source, fd.account_id, fd.campaign_id, fd.upload_id
      FROM facts_daily fd
    UNION ALL
    SELECT fd.org_id, fd.day, 'conversions', fd.conversions::NUMERIC, fd.source, fd.account_id, fd.campaign_id, fd.upload_id
      FROM facts_daily fd
    UNION ALL
    SELECT fd.org_id, fd.day, 'revenue', COALESCE(fd.revenue, 0)::NUMERIC, fd.source, fd.account_id, fd.campaign_id, fd.upload_id
      FROM facts_daily fd;
  ELSE
    -- facts_daily was removed by later migrations; provide an empty-compatible view
    CREATE OR REPLACE VIEW metrics_unified AS
    SELECT NULL::text AS org_id,
           NULL::date AS date,
           NULL::text AS metric_name,
           NULL::numeric AS metric_value,
           NULL::text AS source,
           NULL::bigint AS account_id,
           NULL::bigint AS campaign_id,
           NULL::uuid AS upload_id
    WHERE FALSE;
  END IF;
END
$$;
