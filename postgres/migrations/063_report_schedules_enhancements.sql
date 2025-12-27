-- Migration: 063_report_schedules_enhancements
-- Description: Enhance report_schedules with daily frequency, time of day, timezone, and name

-- Add name column for user-friendly schedule identification
ALTER TABLE report_schedules
ADD COLUMN IF NOT EXISTS name TEXT;

-- Add time_of_day for precise scheduling (e.g., '09:00', '14:30')
ALTER TABLE report_schedules
ADD COLUMN IF NOT EXISTS time_of_day TIME DEFAULT '09:00';

-- Add timezone for localized delivery (e.g., 'America/New_York', 'UTC')
ALTER TABLE report_schedules
ADD COLUMN IF NOT EXISTS timezone TEXT DEFAULT 'UTC';

-- Update frequency constraint to include 'daily'
-- First drop the old constraint, then add the new one
ALTER TABLE report_schedules
DROP CONSTRAINT IF EXISTS report_schedules_frequency_check;

ALTER TABLE report_schedules
ADD CONSTRAINT report_schedules_frequency_check
CHECK (frequency IN ('daily', 'weekly', 'monthly'));

-- Add index for cron to find schedules due at specific hour
CREATE INDEX IF NOT EXISTS idx_report_schedules_time
ON report_schedules (is_active, time_of_day, timezone) WHERE is_active = true;

-- Comments
COMMENT ON COLUMN report_schedules.name IS 'User-friendly name for the schedule (e.g., "Weekly Performance Report")';
COMMENT ON COLUMN report_schedules.time_of_day IS 'Time to send the report in local timezone (HH:MM format)';
COMMENT ON COLUMN report_schedules.timezone IS 'IANA timezone identifier for schedule timing';
