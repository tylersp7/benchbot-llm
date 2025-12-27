-- Migration: 062_export_history
-- Description: Track history of exported/emailed reports for audit and re-download

CREATE TABLE IF NOT EXISTS export_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  schedule_id UUID REFERENCES report_schedules(id) ON DELETE SET NULL,
  report_id UUID REFERENCES reports(id) ON DELETE SET NULL,
  format TEXT NOT NULL CHECK (format IN ('pdf', 'xlsx', 'pptx', 'csv')),
  recipients TEXT[] NOT NULL DEFAULT '{}',
  status TEXT NOT NULL CHECK (status IN ('pending', 'generating', 'sent', 'failed')) DEFAULT 'pending',
  error_message TEXT,
  file_size_bytes BIGINT,
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Indexes for common queries
CREATE INDEX IF NOT EXISTS idx_export_history_org_id
ON export_history (org_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_export_history_schedule
ON export_history (schedule_id) WHERE schedule_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_export_history_status
ON export_history (status) WHERE status IN ('pending', 'generating');

-- RLS
ALTER TABLE export_history ENABLE ROW LEVEL SECURITY;

-- Comments
COMMENT ON TABLE export_history IS 'Audit log of all exported reports (scheduled and manual)';
COMMENT ON COLUMN export_history.schedule_id IS 'NULL for manual exports, references schedule for automated';
COMMENT ON COLUMN export_history.status IS 'pending->generating->sent/failed lifecycle';
