-- Migration: 074_reliability_warnings.sql
-- Description: Add reliability_warnings table for data quality tracking
-- Used by: /api/guidance/enhanced endpoint
-- Author: Claude Code
-- Date: 2025-12-30

-- Reliability warnings table
-- Tracks data quality issues that may affect forecasting reliability
CREATE TABLE IF NOT EXISTS reliability_warnings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id TEXT NOT NULL,
    code TEXT NOT NULL,
    message TEXT NOT NULL,
    level TEXT NOT NULL DEFAULT 'caution',
    source TEXT, -- optional: which system detected the issue
    resolved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    -- Constraints
    CONSTRAINT reliability_warnings_level_check
        CHECK (level IN ('critical', 'caution', 'info')),
    CONSTRAINT reliability_warnings_code_check
        CHECK (code IN (
            'TRACKING_SUSPECT',
            'DATA_GAP',
            'LOW_SAMPLE_SIZE',
            'HIGH_ANOMALY_RATE',
            'ZERO_CONVERSIONS',
            'STALE_DATA',
            'CONNECTION_ERROR',
            'SYNC_FAILURE'
        ))
);

-- Indexes for common queries
CREATE INDEX IF NOT EXISTS idx_reliability_warnings_org_active
    ON reliability_warnings(org_id, created_at DESC)
    WHERE resolved_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_reliability_warnings_code
    ON reliability_warnings(code);

CREATE INDEX IF NOT EXISTS idx_reliability_warnings_level
    ON reliability_warnings(level);

-- Enable RLS
ALTER TABLE IF EXISTS reliability_warnings ENABLE ROW LEVEL SECURITY;

-- RLS Policy: Users can only see their org's warnings
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'reliability_warnings'
          AND policyname = 'reliability_warnings_org_isolation'
    ) THEN
        EXECUTE $policy$
            CREATE POLICY reliability_warnings_org_isolation
                ON reliability_warnings
                FOR ALL
                USING (org_id = current_setting('app.current_org_id', true))
        $policy$;
    END IF;
END $$;

-- Add updated_at trigger
CREATE OR REPLACE FUNCTION update_reliability_warnings_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_trigger WHERE tgname = 'reliability_warnings_updated_at'
    ) THEN
        EXECUTE $trigger$
            CREATE TRIGGER reliability_warnings_updated_at
                BEFORE UPDATE ON reliability_warnings
                FOR EACH ROW
                EXECUTE FUNCTION update_reliability_warnings_updated_at()
        $trigger$;
    END IF;
END $$;

-- Grant permissions
GRANT SELECT, INSERT, UPDATE, DELETE ON reliability_warnings TO authenticated;

COMMENT ON TABLE reliability_warnings IS 'Tracks data quality and reliability issues affecting forecast accuracy';
COMMENT ON COLUMN reliability_warnings.code IS 'Standard warning code: TRACKING_SUSPECT, DATA_GAP, etc.';
COMMENT ON COLUMN reliability_warnings.level IS 'Severity: critical (blocks forecasts), caution (warns users), info (FYI)';
COMMENT ON COLUMN reliability_warnings.resolved_at IS 'When the issue was resolved (null if still active)';
