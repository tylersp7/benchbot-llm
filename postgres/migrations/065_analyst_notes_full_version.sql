-- Migration 065: Analyst Notes Full Version
-- Adds rich text support, versioning, and collaboration features

-- Add rich text content column (JSONB for Tiptap/ProseMirror format)
ALTER TABLE analyst_notes
ADD COLUMN IF NOT EXISTS content_rich JSONB,
ADD COLUMN IF NOT EXISTS created_by TEXT,
ADD COLUMN IF NOT EXISTS last_edited_by TEXT,
ADD COLUMN IF NOT EXISTS is_pinned BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS tags TEXT[] DEFAULT '{}';

-- Create note versions table for version history
CREATE TABLE IF NOT EXISTS analyst_note_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  note_id UUID NOT NULL REFERENCES analyst_notes(id) ON DELETE CASCADE,
  org_id TEXT NOT NULL,
  version_number INTEGER NOT NULL,
  content TEXT,
  content_rich JSONB,
  edited_by TEXT,
  edit_summary TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(note_id, version_number)
);

CREATE INDEX IF NOT EXISTS idx_note_versions_note_id ON analyst_note_versions(note_id);
CREATE INDEX IF NOT EXISTS idx_note_versions_org_id ON analyst_note_versions(org_id);

-- Create note comments table for collaboration
CREATE TABLE IF NOT EXISTS analyst_note_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  note_id UUID NOT NULL REFERENCES analyst_notes(id) ON DELETE CASCADE,
  org_id TEXT NOT NULL,
  parent_comment_id UUID REFERENCES analyst_note_comments(id) ON DELETE CASCADE,
  author_id TEXT NOT NULL,
  author_name TEXT,
  content TEXT NOT NULL,
  is_resolved BOOLEAN DEFAULT FALSE,
  resolved_by TEXT,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_note_comments_note_id ON analyst_note_comments(note_id);
CREATE INDEX IF NOT EXISTS idx_note_comments_parent ON analyst_note_comments(parent_comment_id);
CREATE INDEX IF NOT EXISTS idx_note_comments_unresolved ON analyst_note_comments(note_id) WHERE is_resolved = FALSE;

-- Create mentions table for @mentions in notes and comments
CREATE TABLE IF NOT EXISTS analyst_note_mentions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  note_id UUID REFERENCES analyst_notes(id) ON DELETE CASCADE,
  comment_id UUID REFERENCES analyst_note_comments(id) ON DELETE CASCADE,
  org_id TEXT NOT NULL,
  mentioned_user_id TEXT NOT NULL,
  mentioned_by TEXT NOT NULL,
  is_read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (note_id IS NOT NULL OR comment_id IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_mentions_user ON analyst_note_mentions(mentioned_user_id, is_read);
CREATE INDEX IF NOT EXISTS idx_mentions_note ON analyst_note_mentions(note_id);

-- Enable RLS on new tables
ALTER TABLE analyst_note_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE analyst_note_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE analyst_note_mentions ENABLE ROW LEVEL SECURITY;

-- RLS policies for versions
DO $DO_BLOCK_VERSIONS$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'note_versions_select_policy' AND tablename = 'analyst_note_versions') THEN
    CREATE POLICY note_versions_select_policy ON analyst_note_versions
      FOR SELECT USING (org_id = current_setting('app.current_org_id', true));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'note_versions_insert_policy' AND tablename = 'analyst_note_versions') THEN
    CREATE POLICY note_versions_insert_policy ON analyst_note_versions
      FOR INSERT WITH CHECK (org_id = current_setting('app.current_org_id', true));
  END IF;
END $DO_BLOCK_VERSIONS$;

-- RLS policies for comments
DO $DO_BLOCK_COMMENTS$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'note_comments_select_policy' AND tablename = 'analyst_note_comments') THEN
    CREATE POLICY note_comments_select_policy ON analyst_note_comments
      FOR SELECT USING (org_id = current_setting('app.current_org_id', true));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'note_comments_insert_policy' AND tablename = 'analyst_note_comments') THEN
    CREATE POLICY note_comments_insert_policy ON analyst_note_comments
      FOR INSERT WITH CHECK (org_id = current_setting('app.current_org_id', true));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'note_comments_update_policy' AND tablename = 'analyst_note_comments') THEN
    CREATE POLICY note_comments_update_policy ON analyst_note_comments
      FOR UPDATE USING (org_id = current_setting('app.current_org_id', true));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'note_comments_delete_policy' AND tablename = 'analyst_note_comments') THEN
    CREATE POLICY note_comments_delete_policy ON analyst_note_comments
      FOR DELETE USING (org_id = current_setting('app.current_org_id', true));
  END IF;
END $DO_BLOCK_COMMENTS$;

-- RLS policies for mentions
DO $DO_BLOCK_MENTIONS$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'note_mentions_select_policy' AND tablename = 'analyst_note_mentions') THEN
    CREATE POLICY note_mentions_select_policy ON analyst_note_mentions
      FOR SELECT USING (org_id = current_setting('app.current_org_id', true));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'note_mentions_insert_policy' AND tablename = 'analyst_note_mentions') THEN
    CREATE POLICY note_mentions_insert_policy ON analyst_note_mentions
      FOR INSERT WITH CHECK (org_id = current_setting('app.current_org_id', true));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'note_mentions_update_policy' AND tablename = 'analyst_note_mentions') THEN
    CREATE POLICY note_mentions_update_policy ON analyst_note_mentions
      FOR UPDATE USING (org_id = current_setting('app.current_org_id', true));
  END IF;
END $DO_BLOCK_MENTIONS$;

-- Trigger for comment updated_at
CREATE OR REPLACE FUNCTION set_note_comments_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_note_comments_updated_at ON analyst_note_comments;
CREATE TRIGGER trg_note_comments_updated_at
  BEFORE UPDATE ON analyst_note_comments
  FOR EACH ROW
  EXECUTE FUNCTION set_note_comments_updated_at();
