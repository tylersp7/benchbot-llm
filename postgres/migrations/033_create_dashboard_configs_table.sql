-- 033_create_dashboard_configs_table.sql

CREATE TABLE IF NOT EXISTS public.dashboard_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id TEXT NOT NULL REFERENCES public.orgs (org_id) ON DELETE CASCADE,
  config JSONB NOT NULL, -- The JSON configuration for the dashboard
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Ensure only one dashboard config per organization (or per user if we make it user-specific)
CREATE UNIQUE INDEX idx_dashboard_configs_org_id ON public.dashboard_configs (org_id);

-- Add RLS for dashboard_configs table
ALTER TABLE public.dashboard_configs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Organizations can view their own dashboard_configs" ON public.dashboard_configs
  FOR SELECT USING (auth.uid()::text IN (
    SELECT user_id FROM public.memberships WHERE org_id = dashboard_configs.org_id
  ));

CREATE POLICY "Organizations can insert their own dashboard_configs" ON public.dashboard_configs
  FOR INSERT WITH CHECK (auth.uid()::text IN (
    SELECT user_id FROM public.memberships WHERE org_id = dashboard_configs.org_id
  ));

CREATE POLICY "Organizations can update their own dashboard_configs" ON public.dashboard_configs
  FOR UPDATE USING (auth.uid()::text IN (
    SELECT user_id FROM public.memberships WHERE org_id = dashboard_configs.org_id
  ));

CREATE POLICY "Organizations can delete their own dashboard_configs" ON public.dashboard_configs
  FOR DELETE USING (auth.uid()::text IN (
    SELECT user_id FROM public.memberships WHERE org_id = dashboard_configs.org_id
  ));
