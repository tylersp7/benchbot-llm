-- Migration: 070_multi_client_comparisons
-- Description: Support for multi-client comparison views and saved configurations

-- Saved comparison configurations
CREATE TABLE IF NOT EXISTS comparison_configs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,

    -- Configuration
    name TEXT NOT NULL,
    description TEXT,
    account_ids BIGINT[] NOT NULL, -- References to dim_accounts.id
    metrics TEXT[] NOT NULL DEFAULT ARRAY['spend', 'leads', 'cost_per_lead', 'roas'],

    -- Display settings
    date_range_preset TEXT DEFAULT '7d', -- '7d', '30d', '90d', 'custom'
    chart_type TEXT DEFAULT 'bar', -- 'bar', 'line', 'table'
    normalize_data BOOLEAN DEFAULT false, -- Normalize for fair comparison

    -- Metadata
    is_default BOOLEAN DEFAULT false,
    created_by TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT valid_chart_type CHECK (chart_type IN ('bar', 'line', 'table')),
    CONSTRAINT valid_date_range CHECK (date_range_preset IN ('7d', '30d', '90d', 'custom', 'mtd', 'ytd'))
);

-- Index for fetching org's comparison configs
CREATE INDEX IF NOT EXISTS idx_comparison_configs_org
ON comparison_configs(org_id, created_at DESC);

-- Ensure only one default per org
CREATE UNIQUE INDEX IF NOT EXISTS idx_comparison_configs_default
ON comparison_configs(org_id)
WHERE is_default = true;

-- Comparison snapshots for historical tracking
CREATE TABLE IF NOT EXISTS comparison_snapshots (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
    config_id UUID REFERENCES comparison_configs(id) ON DELETE SET NULL,

    -- Snapshot data
    snapshot_date DATE NOT NULL DEFAULT CURRENT_DATE,
    data JSONB NOT NULL, -- Frozen comparison data

    -- Metadata
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index for fetching snapshots
CREATE INDEX IF NOT EXISTS idx_comparison_snapshots_config
ON comparison_snapshots(config_id, snapshot_date DESC);

-- Update trigger for comparison_configs
CREATE OR REPLACE FUNCTION update_comparison_configs_timestamp()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS comparison_configs_updated ON comparison_configs;
CREATE TRIGGER comparison_configs_updated
    BEFORE UPDATE ON comparison_configs
    FOR EACH ROW
    EXECUTE FUNCTION update_comparison_configs_timestamp();

-- Comments
COMMENT ON TABLE comparison_configs IS 'Saved multi-client comparison configurations';
COMMENT ON TABLE comparison_snapshots IS 'Historical snapshots of comparison data';
