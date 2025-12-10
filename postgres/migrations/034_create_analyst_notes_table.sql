-- 034_create_analyst_notes_table.sql

CREATE TABLE IF NOT EXISTS public.analyst_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id TEXT NOT NULL REFERENCES public.orgs (org_id) ON DELETE CASCADE,
  report_id TEXT, -- Optional: link to a specific report if applicable
  content TEXT NOT NULL,
  ai_model_version TEXT, -- e.g., 'gpt-4o-mini'
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_analyst_notes_org_id ON public.analyst_notes (org_id);
CREATE INDEX IF NOT EXISTS idx_analyst_notes_report_id ON public.analyst_notes (report_id);

-- Add RLS for analyst_notes table
ALTER TABLE public.analyst_notes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Organizations can view their own analyst_notes" ON public.analyst_notes
  FOR SELECT USING (auth.uid()::text IN (
    SELECT user_id FROM public.memberships WHERE org_id = analyst_notes.org_id
  ));

CREATE POLICY "Organizations can insert their own analyst_notes" ON public.analyst_notes
  FOR INSERT WITH CHECK (auth.uid()::text IN (
    SELECT user_id FROM public.memberships WHERE org_id = analyst_notes.org_id
  ));

CREATE POLICY "Organizations can update their own analyst_notes" ON public.analyst_notes
  FOR UPDATE USING (auth.uid()::text IN (
    SELECT user_id FROM public.memberships WHERE org_id = analyst_notes.org_id
  ));

CREATE POLICY "Organizations can delete their own analyst_notes" ON public.analyst_notes
  FOR DELETE USING (auth.uid()::text IN (
    SELECT user_id FROM public.memberships WHERE org_id = analyst_notes.org_id
  ));
