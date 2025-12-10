-- Migration: 040_report_schedules
-- Description: Table for managing automated email report delivery

CREATE TABLE IF NOT EXISTS report_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  frequency TEXT NOT NULL CHECK (frequency IN ('weekly', 'monthly')),
  day_of_week INT, -- 0-6 (Sun-Sat) for weekly
  day_of_month INT, -- 1-31 for monthly
  recipients TEXT[] NOT NULL, -- Array of email addresses
  format TEXT NOT NULL CHECK (format IN ('pdf', 'xlsx', 'pptx')) DEFAULT 'pdf',
  is_active BOOLEAN DEFAULT true,
  last_sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Index for cron job to quickly find due schedules
CREATE INDEX IF NOT EXISTS idx_report_schedules_active 
ON report_schedules (is_active, frequency, day_of_week);

-- RLS
ALTER TABLE report_schedules ENABLE ROW LEVEL SECURITY;

-- Trigger for updated_at
DROP TRIGGER IF EXISTS set_timestamp ON report_schedules;
CREATE TRIGGER set_timestamp
BEFORE UPDATE ON report_schedules
FOR EACH ROW
EXECUTE PROCEDURE trigger_set_timestamp();
