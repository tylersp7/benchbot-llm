-- Migration 046: Analyst Notes
-- Adds analyst_notes table with RLS for org scoping

CREATE TABLE IF NOT EXISTS analyst_notes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  org_id TEXT NOT NULL,
  report_id TEXT,
  title TEXT,
  note TEXT NOT NULL,
  tone TEXT CHECK (tone IN ('simple', 'pro')) DEFAULT 'simple',
  generated_by TEXT DEFAULT 'system',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_analyst_notes_org_report ON analyst_notes(org_id, report_id, created_at DESC);

ALTER TABLE analyst_notes ENABLE ROW LEVEL SECURITY;

DO $DO_BLOCK_POLICY_ANALYST_NOTES$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'analyst_notes_select_policy' AND tablename = 'analyst_notes') THEN
    CREATE POLICY analyst_notes_select_policy ON analyst_notes
      FOR SELECT USING (org_id = current_setting('app.current_org_id', true));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'analyst_notes_insert_policy' AND tablename = 'analyst_notes') THEN
    CREATE POLICY analyst_notes_insert_policy ON analyst_notes
      FOR INSERT WITH CHECK (org_id = current_setting('app.current_org_id', true));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'analyst_notes_update_policy' AND tablename = 'analyst_notes') THEN
    CREATE POLICY analyst_notes_update_policy ON analyst_notes
      FOR UPDATE USING (org_id = current_setting('app.current_org_id', true))
      WITH CHECK (org_id = current_setting('app.current_org_id', true));
  END IF;
END $DO_BLOCK_POLICY_ANALYST_NOTES$;

CREATE OR REPLACE FUNCTION set_analyst_notes_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_analyst_notes_updated_at ON analyst_notes;
CREATE TRIGGER trg_analyst_notes_updated_at
  BEFORE UPDATE ON analyst_notes
  FOR EACH ROW
  EXECUTE FUNCTION set_analyst_notes_updated_at();
