-- Migration 101: Create _keepalive table for database activity
-- Purpose: Prevent free-tier database providers (Supabase, etc.) from
-- shutting down due to inactivity. A daily cron job upserts a timestamp.

CREATE TABLE IF NOT EXISTS _keepalive (
  id INTEGER PRIMARY KEY DEFAULT 1,
  last_ping TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ping_count INTEGER NOT NULL DEFAULT 1,
  CONSTRAINT single_row CHECK (id = 1)
);

-- Insert initial row (will be upserted by cron)
INSERT INTO _keepalive (id, last_ping, ping_count)
VALUES (1, NOW(), 1)
ON CONFLICT (id) DO NOTHING;

-- Index for fast lookups (though with single row, mostly for completeness)
CREATE INDEX IF NOT EXISTS idx_keepalive_last_ping ON _keepalive(last_ping);

COMMENT ON TABLE _keepalive IS 'Single-row table updated daily by cron to prevent free-tier database shutdown due to inactivity';
