-- 032_add_geo_metrics_table.sql

DROP TABLE IF EXISTS public.geo_metrics;

CREATE TABLE IF NOT EXISTS public.geo_metrics (
  id BIGSERIAL PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES public.orgs (org_id) ON DELETE CASCADE,

  geo_level TEXT NOT NULL,    -- 'zip' | 'county' | 'state' | 'country'
  geo_code TEXT NOT NULL,     -- '85001', 'AZ', 'US'
  date DATE NOT NULL,

  metric_type TEXT NOT NULL,  -- 'spend' | 'conversions' | 'revenue' | etc.
  metric_value NUMERIC NOT NULL,

  source_channel TEXT,        -- 'google_ads' | 'meta' | 'shopify' | 'public'
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_geo_metrics_org_geo_date ON public.geo_metrics (org_id, geo_level, geo_code, date DESC);

-- Add RLS for geo_metrics table
ALTER TABLE public.geo_metrics ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Organizations can view their own geo_metrics" ON public.geo_metrics
  FOR SELECT USING (auth.uid()::text IN (
    SELECT user_id FROM public.memberships WHERE org_id = geo_metrics.org_id
  ));

CREATE POLICY "Organizations can insert their own geo_metrics" ON public.geo_metrics
  FOR INSERT WITH CHECK (auth.uid()::text IN (
    SELECT user_id FROM public.memberships WHERE org_id = geo_metrics.org_id
  ));

CREATE POLICY "Organizations can update their own geo_metrics" ON public.geo_metrics
  FOR UPDATE USING (auth.uid()::text IN (
    SELECT user_id FROM public.memberships WHERE org_id = geo_metrics.org_id
  ));

CREATE POLICY "Organizations can delete their own geo_metrics" ON public.geo_metrics
  FOR DELETE USING (auth.uid()::text IN (
    SELECT user_id FROM public.memberships WHERE org_id = geo_metrics.org_id
  ));
