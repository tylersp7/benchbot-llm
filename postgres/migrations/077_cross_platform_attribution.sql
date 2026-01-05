-- Migration: 077_cross_platform_attribution.sql
-- Description: Cross-platform attribution tables for statistical attribution models
-- Created: 2025-12-31

-- Store computed attribution results
CREATE TABLE IF NOT EXISTS attribution_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id TEXT NOT NULL,
  model_name TEXT NOT NULL CHECK (model_name IN (
    'proportional_spend',
    'proportional_clicks',
    'proportional_composite',
    'platform_reported',
    'linear'
  )),
  date_range_start DATE NOT NULL,
  date_range_end DATE NOT NULL,
  computed_at TIMESTAMPTZ DEFAULT now(),
  total_conversions NUMERIC(18,4) NOT NULL DEFAULT 0,
  total_revenue NUMERIC(18,4) DEFAULT 0,
  platforms_json JSONB NOT NULL DEFAULT '[]',
  -- platforms_json schema: [{
  --   platform: string,
  --   attributedConversions: number,
  --   attributionShare: number (0-1),
  --   platformReportedConversions: number,
  --   spend: number,
  --   cpa: number,
  --   roas: number,
  --   confidence: number (0-1),
  --   methodologyNotes: string
  -- }]
  methodology TEXT,
  confidence_score NUMERIC(5,4) DEFAULT 0,
  warnings JSONB DEFAULT '[]',
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Index for fast lookups by org and model
CREATE INDEX IF NOT EXISTS idx_attribution_results_lookup
  ON attribution_results(org_id, model_name, date_range_end DESC);

-- Index for recent results
CREATE INDEX IF NOT EXISTS idx_attribution_results_recent
  ON attribution_results(org_id, computed_at DESC);

-- Store overlap estimates between platforms
-- Used to estimate double-counting of conversions
CREATE TABLE IF NOT EXISTS attribution_overlap_estimates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id TEXT NOT NULL,
  platform_a TEXT NOT NULL,
  platform_b TEXT NOT NULL,
  date_range_start DATE NOT NULL,
  date_range_end DATE NOT NULL,
  overlap_coefficient NUMERIC(5,4) CHECK (overlap_coefficient >= 0 AND overlap_coefficient <= 1),
  estimation_method TEXT CHECK (estimation_method IN ('statistical', 'industry_average', 'user_defined')),
  confidence NUMERIC(5,4) DEFAULT 0.5,
  computed_at TIMESTAMPTZ DEFAULT now(),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Unique constraint to prevent duplicate overlap estimates
CREATE UNIQUE INDEX IF NOT EXISTS idx_attribution_overlap_unique
  ON attribution_overlap_estimates(org_id, platform_a, platform_b, date_range_end);

-- Index for lookup by platform pair
CREATE INDEX IF NOT EXISTS idx_attribution_overlap_platforms
  ON attribution_overlap_estimates(org_id, platform_a, platform_b);

-- Add RLS policies
ALTER TABLE IF EXISTS attribution_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS attribution_overlap_estimates ENABLE ROW LEVEL SECURITY;

-- Allow authenticated users to read/write their org's attribution data
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'attribution_results'
      AND policyname = 'attribution_results_org_isolation'
  ) THEN
    EXECUTE $policy$
      CREATE POLICY attribution_results_org_isolation ON attribution_results
        FOR ALL USING (org_id = current_setting('app.current_org_id', true))
    $policy$;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'attribution_overlap_estimates'
      AND policyname = 'attribution_overlap_org_isolation'
  ) THEN
    EXECUTE $policy$
      CREATE POLICY attribution_overlap_org_isolation ON attribution_overlap_estimates
        FOR ALL USING (org_id = current_setting('app.current_org_id', true))
    $policy$;
  END IF;
END $$;

-- Comment on tables
COMMENT ON TABLE attribution_results IS 'Stores computed cross-platform attribution results using statistical models';
COMMENT ON TABLE attribution_overlap_estimates IS 'Stores estimated conversion overlap coefficients between platform pairs';
