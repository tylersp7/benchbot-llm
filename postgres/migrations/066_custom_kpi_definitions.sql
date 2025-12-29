-- Migration 066: Custom KPI Definitions
-- Allows orgs to define custom KPIs with formulas and validation

CREATE TABLE IF NOT EXISTS custom_kpi_definitions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id TEXT NOT NULL,
  name TEXT NOT NULL,
  display_name TEXT NOT NULL,
  description TEXT,

  -- Formula definition
  formula TEXT NOT NULL, -- e.g., "(revenue - cost) / cost * 100"
  formula_variables JSONB NOT NULL DEFAULT '[]', -- Variables used in formula

  -- Display settings
  format_type TEXT NOT NULL DEFAULT 'number' CHECK (format_type IN ('number', 'currency', 'percentage', 'ratio')),
  decimal_places INTEGER DEFAULT 2,
  prefix TEXT, -- e.g., "$"
  suffix TEXT, -- e.g., "%"

  -- Aggregation settings
  aggregation_method TEXT NOT NULL DEFAULT 'sum' CHECK (aggregation_method IN ('sum', 'average', 'weighted_average', 'last', 'first', 'min', 'max')),
  time_granularity TEXT DEFAULT 'daily' CHECK (time_granularity IN ('daily', 'weekly', 'monthly', 'quarterly', 'yearly')),

  -- Validation and status
  is_valid BOOLEAN DEFAULT TRUE,
  validation_error TEXT,
  is_active BOOLEAN DEFAULT TRUE,

  -- Metadata
  category TEXT, -- e.g., "performance", "financial", "engagement"
  tags TEXT[] DEFAULT '{}',
  color TEXT, -- Hex color for charts

  -- Audit
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Unique constraint on org + name
CREATE UNIQUE INDEX IF NOT EXISTS idx_custom_kpi_org_name
  ON custom_kpi_definitions(org_id, name);

CREATE INDEX IF NOT EXISTS idx_custom_kpi_org_active
  ON custom_kpi_definitions(org_id) WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_custom_kpi_category
  ON custom_kpi_definitions(org_id, category);

-- Track which base metrics a custom KPI depends on
CREATE TABLE IF NOT EXISTS custom_kpi_dependencies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kpi_id UUID NOT NULL REFERENCES custom_kpi_definitions(id) ON DELETE CASCADE,
  org_id TEXT NOT NULL,
  metric_name TEXT NOT NULL, -- e.g., "revenue", "cost", "clicks"
  metric_source TEXT, -- e.g., "shopify", "google_ads"
  is_required BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_kpi_deps_kpi ON custom_kpi_dependencies(kpi_id);
CREATE INDEX IF NOT EXISTS idx_kpi_deps_metric ON custom_kpi_dependencies(metric_name);

-- Computed KPI values cache for performance
CREATE TABLE IF NOT EXISTS custom_kpi_values (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kpi_id UUID NOT NULL REFERENCES custom_kpi_definitions(id) ON DELETE CASCADE,
  org_id TEXT NOT NULL,
  date DATE NOT NULL,
  value NUMERIC,
  raw_inputs JSONB, -- The input values used for calculation
  computed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(kpi_id, date)
);

CREATE INDEX IF NOT EXISTS idx_kpi_values_lookup ON custom_kpi_values(kpi_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_kpi_values_org_date ON custom_kpi_values(org_id, date DESC);

-- Enable RLS
ALTER TABLE custom_kpi_definitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE custom_kpi_dependencies ENABLE ROW LEVEL SECURITY;
ALTER TABLE custom_kpi_values ENABLE ROW LEVEL SECURITY;

-- RLS Policies for custom_kpi_definitions
DO $DO_BLOCK_KPI_DEFS$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'kpi_defs_select_policy' AND tablename = 'custom_kpi_definitions') THEN
    CREATE POLICY kpi_defs_select_policy ON custom_kpi_definitions
      FOR SELECT USING (org_id = current_setting('app.current_org_id', true));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'kpi_defs_insert_policy' AND tablename = 'custom_kpi_definitions') THEN
    CREATE POLICY kpi_defs_insert_policy ON custom_kpi_definitions
      FOR INSERT WITH CHECK (org_id = current_setting('app.current_org_id', true));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'kpi_defs_update_policy' AND tablename = 'custom_kpi_definitions') THEN
    CREATE POLICY kpi_defs_update_policy ON custom_kpi_definitions
      FOR UPDATE USING (org_id = current_setting('app.current_org_id', true))
      WITH CHECK (org_id = current_setting('app.current_org_id', true));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'kpi_defs_delete_policy' AND tablename = 'custom_kpi_definitions') THEN
    CREATE POLICY kpi_defs_delete_policy ON custom_kpi_definitions
      FOR DELETE USING (org_id = current_setting('app.current_org_id', true));
  END IF;
END $DO_BLOCK_KPI_DEFS$;

-- RLS Policies for custom_kpi_dependencies
DO $DO_BLOCK_KPI_DEPS$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'kpi_deps_select_policy' AND tablename = 'custom_kpi_dependencies') THEN
    CREATE POLICY kpi_deps_select_policy ON custom_kpi_dependencies
      FOR SELECT USING (org_id = current_setting('app.current_org_id', true));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'kpi_deps_insert_policy' AND tablename = 'custom_kpi_dependencies') THEN
    CREATE POLICY kpi_deps_insert_policy ON custom_kpi_dependencies
      FOR INSERT WITH CHECK (org_id = current_setting('app.current_org_id', true));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'kpi_deps_delete_policy' AND tablename = 'custom_kpi_dependencies') THEN
    CREATE POLICY kpi_deps_delete_policy ON custom_kpi_dependencies
      FOR DELETE USING (org_id = current_setting('app.current_org_id', true));
  END IF;
END $DO_BLOCK_KPI_DEPS$;

-- RLS Policies for custom_kpi_values
DO $DO_BLOCK_KPI_VALUES$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'kpi_values_select_policy' AND tablename = 'custom_kpi_values') THEN
    CREATE POLICY kpi_values_select_policy ON custom_kpi_values
      FOR SELECT USING (org_id = current_setting('app.current_org_id', true));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'kpi_values_insert_policy' AND tablename = 'custom_kpi_values') THEN
    CREATE POLICY kpi_values_insert_policy ON custom_kpi_values
      FOR INSERT WITH CHECK (org_id = current_setting('app.current_org_id', true));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'kpi_values_delete_policy' AND tablename = 'custom_kpi_values') THEN
    CREATE POLICY kpi_values_delete_policy ON custom_kpi_values
      FOR DELETE USING (org_id = current_setting('app.current_org_id', true));
  END IF;
END $DO_BLOCK_KPI_VALUES$;

-- Trigger for updated_at
CREATE OR REPLACE FUNCTION set_custom_kpi_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_custom_kpi_updated_at ON custom_kpi_definitions;
CREATE TRIGGER trg_custom_kpi_updated_at
  BEFORE UPDATE ON custom_kpi_definitions
  FOR EACH ROW
  EXECUTE FUNCTION set_custom_kpi_updated_at();
