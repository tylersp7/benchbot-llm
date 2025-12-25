-- Migration 060: Platform Forecasting & Ranking Tables
-- Per FunnelLift Forecasting Recommendation Enhancements Spec
-- Enables per-platform forecasting, weighted ranking, and industry benchmark comparisons

-- =============================================================================
-- Table 1: platform_forecast_runs
-- Stores per-platform forecast runs, extending the existing forecast pattern
-- with platform granularity for cross-platform comparison
-- =============================================================================
CREATE TABLE IF NOT EXISTS platform_forecast_runs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  org_id TEXT NOT NULL,
  platform TEXT NOT NULL CHECK (platform IN (
    'google_ads', 'meta_ads', 'linkedin_ads', 'tiktok_ads',
    'microsoft_ads', 'amazon_ads', 'pinterest_ads', 'snapchat_ads', 'reddit_ads'
  )),
  metric TEXT NOT NULL CHECK (metric IN ('spend', 'conversions', 'roas', 'cpa', 'ctr', 'cpc')),
  horizon_days INTEGER NOT NULL CHECK (horizon_days IN (7, 14, 30, 90)),
  issued_at TIMESTAMPTZ DEFAULT now(),
  target_start DATE NOT NULL,
  target_end DATE NOT NULL,
  model_used TEXT NOT NULL,
  confidence NUMERIC(5,4) CHECK (confidence >= 0 AND confidence <= 1),
  forecast_json JSONB NOT NULL DEFAULT '{"p10": [], "p50": [], "p90": []}'::jsonb,
  explainability_json JSONB DEFAULT '{}'::jsonb,
  external_signals_applied BOOLEAN DEFAULT false,
  signal_adjustment_factor NUMERIC(5,4) DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Unique constraint: one forecast per org/platform/metric/time window
CREATE UNIQUE INDEX IF NOT EXISTS idx_platform_forecast_runs_unique
  ON platform_forecast_runs(org_id, platform, metric, target_start, issued_at);

-- Fast lookup for recent forecasts by org/platform
CREATE INDEX IF NOT EXISTS idx_platform_forecast_runs_lookup
  ON platform_forecast_runs(org_id, platform, issued_at DESC);

-- Query pattern: get all platform forecasts for comparison
CREATE INDEX IF NOT EXISTS idx_platform_forecast_runs_org_recent
  ON platform_forecast_runs(org_id, issued_at DESC);

-- =============================================================================
-- Table 2: platform_rankings
-- Stores ranked platform comparison snapshots with scoring methodology
-- Enables historical tracking of platform performance over time
-- =============================================================================
CREATE TABLE IF NOT EXISTS platform_rankings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  org_id TEXT NOT NULL,
  metric TEXT NOT NULL CHECK (metric IN ('conversions', 'roas', 'efficiency')),
  issued_at TIMESTAMPTZ DEFAULT now(),
  rankings_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  -- rankings_json schema: [{
  --   platform: string,
  --   score: number (0-1),
  --   rank: number (1 = best),
  --   reason: string,
  --   forecast: { conversions: number, roas: number, spend: number },
  --   confidence: number,
  --   industry_delta: string ("+18%" or "-5%"),
  --   flags: ['validated' | 'industry_only' | 'insufficient_data']
  -- }]
  methodology TEXT DEFAULT 'weighted_performance',
  data_window_days INTEGER DEFAULT 30,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Unique constraint: one ranking per org/metric/timestamp
CREATE UNIQUE INDEX IF NOT EXISTS idx_platform_rankings_unique
  ON platform_rankings(org_id, metric, issued_at);

-- Fast lookup for latest ranking
CREATE INDEX IF NOT EXISTS idx_platform_rankings_latest
  ON platform_rankings(org_id, metric, issued_at DESC);

-- =============================================================================
-- Table 3: industry_benchmarks_by_platform
-- Platform-specific industry benchmarks extending the existing industry_benchmarks
-- table with platform dimension for accurate cross-platform comparison
-- =============================================================================
CREATE TABLE IF NOT EXISTS industry_benchmarks_by_platform (
  id SERIAL PRIMARY KEY,
  industry TEXT NOT NULL CHECK (industry IN (
    'ecommerce', 'b2b_saas', 'real_estate', 'healthcare', 'professional_services',
    'home_services', 'finance', 'education', 'travel', 'automotive', 'retail', 'other'
  )),
  geo TEXT NOT NULL DEFAULT 'US',
  platform TEXT NOT NULL CHECK (platform IN (
    'google_ads', 'meta_ads', 'linkedin_ads', 'tiktok_ads',
    'microsoft_ads', 'amazon_ads', 'pinterest_ads', 'snapchat_ads', 'reddit_ads'
  )),
  metric_type TEXT NOT NULL CHECK (metric_type IN ('cpa', 'roas', 'ctr', 'cvr', 'cpc', 'cpm')),
  p25 DOUBLE PRECISION,
  p50 DOUBLE PRECISION,
  p75 DOUBLE PRECISION,
  p90 DOUBLE PRECISION,
  sample_size INTEGER DEFAULT 0,
  source TEXT DEFAULT 'seeded',
  updated_at TIMESTAMPTZ DEFAULT now(),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Unique constraint: one benchmark per industry/geo/platform/metric
CREATE UNIQUE INDEX IF NOT EXISTS idx_industry_benchmarks_by_platform_unique
  ON industry_benchmarks_by_platform(industry, geo, platform, metric_type);

-- Fast lookup by industry and platform
CREATE INDEX IF NOT EXISTS idx_industry_benchmarks_by_platform_lookup
  ON industry_benchmarks_by_platform(industry, platform, metric_type);

-- Update trigger for benchmarks
DROP TRIGGER IF EXISTS set_timestamp_industry_benchmarks_by_platform ON industry_benchmarks_by_platform;
CREATE TRIGGER set_timestamp_industry_benchmarks_by_platform
  BEFORE UPDATE ON industry_benchmarks_by_platform
  FOR EACH ROW
  EXECUTE PROCEDURE trigger_set_timestamp();

-- =============================================================================
-- Row Level Security Policies
-- =============================================================================
ALTER TABLE platform_forecast_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform_rankings ENABLE ROW LEVEL SECURITY;
-- Note: industry_benchmarks_by_platform is global data, no RLS needed

DO $DO_BLOCK_POLICIES$
BEGIN
  -- Platform Forecast Runs policies
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'platform_forecast_runs_select' AND tablename = 'platform_forecast_runs') THEN
    CREATE POLICY platform_forecast_runs_select ON platform_forecast_runs
      FOR SELECT USING (org_id = current_setting('app.current_org_id', true));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'platform_forecast_runs_insert' AND tablename = 'platform_forecast_runs') THEN
    CREATE POLICY platform_forecast_runs_insert ON platform_forecast_runs
      FOR INSERT WITH CHECK (org_id = current_setting('app.current_org_id', true));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'platform_forecast_runs_delete' AND tablename = 'platform_forecast_runs') THEN
    CREATE POLICY platform_forecast_runs_delete ON platform_forecast_runs
      FOR DELETE USING (org_id = current_setting('app.current_org_id', true));
  END IF;

  -- Platform Rankings policies
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'platform_rankings_select' AND tablename = 'platform_rankings') THEN
    CREATE POLICY platform_rankings_select ON platform_rankings
      FOR SELECT USING (org_id = current_setting('app.current_org_id', true));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'platform_rankings_insert' AND tablename = 'platform_rankings') THEN
    CREATE POLICY platform_rankings_insert ON platform_rankings
      FOR INSERT WITH CHECK (org_id = current_setting('app.current_org_id', true));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'platform_rankings_delete' AND tablename = 'platform_rankings') THEN
    CREATE POLICY platform_rankings_delete ON platform_rankings
      FOR DELETE USING (org_id = current_setting('app.current_org_id', true));
  END IF;
END $DO_BLOCK_POLICIES$;

-- =============================================================================
-- Seed Data: Industry Benchmarks by Platform
-- Based on 2024/2025 industry averages from SEMrush, Similarweb, WordStream
-- =============================================================================

-- Ecommerce benchmarks (largest category)
INSERT INTO industry_benchmarks_by_platform (industry, geo, platform, metric_type, p25, p50, p75, p90, sample_size, source)
VALUES
  -- Google Ads - Ecommerce
  ('ecommerce', 'US', 'google_ads', 'cpa', 28.00, 45.00, 65.00, 95.00, 5000, 'seeded'),
  ('ecommerce', 'US', 'google_ads', 'roas', 2.00, 3.50, 5.00, 7.50, 5000, 'seeded'),
  ('ecommerce', 'US', 'google_ads', 'ctr', 0.015, 0.025, 0.035, 0.050, 5000, 'seeded'),
  ('ecommerce', 'US', 'google_ads', 'cvr', 0.015, 0.025, 0.040, 0.060, 5000, 'seeded'),
  ('ecommerce', 'US', 'google_ads', 'cpc', 0.80, 1.20, 1.80, 2.50, 5000, 'seeded'),

  -- Meta Ads - Ecommerce
  ('ecommerce', 'US', 'meta_ads', 'cpa', 22.00, 38.00, 55.00, 85.00, 4500, 'seeded'),
  ('ecommerce', 'US', 'meta_ads', 'roas', 2.50, 4.00, 6.00, 9.00, 4500, 'seeded'),
  ('ecommerce', 'US', 'meta_ads', 'ctr', 0.008, 0.012, 0.018, 0.025, 4500, 'seeded'),
  ('ecommerce', 'US', 'meta_ads', 'cvr', 0.020, 0.035, 0.050, 0.075, 4500, 'seeded'),
  ('ecommerce', 'US', 'meta_ads', 'cpc', 0.50, 0.85, 1.20, 1.80, 4500, 'seeded'),

  -- TikTok Ads - Ecommerce
  ('ecommerce', 'US', 'tiktok_ads', 'cpa', 18.00, 32.00, 48.00, 75.00, 2000, 'seeded'),
  ('ecommerce', 'US', 'tiktok_ads', 'roas', 2.80, 4.50, 7.00, 10.00, 2000, 'seeded'),
  ('ecommerce', 'US', 'tiktok_ads', 'ctr', 0.010, 0.015, 0.022, 0.035, 2000, 'seeded'),
  ('ecommerce', 'US', 'tiktok_ads', 'cvr', 0.018, 0.030, 0.045, 0.065, 2000, 'seeded'),
  ('ecommerce', 'US', 'tiktok_ads', 'cpc', 0.30, 0.55, 0.85, 1.30, 2000, 'seeded'),

  -- Amazon Ads - Ecommerce
  ('ecommerce', 'US', 'amazon_ads', 'cpa', 15.00, 28.00, 42.00, 65.00, 3000, 'seeded'),
  ('ecommerce', 'US', 'amazon_ads', 'roas', 3.50, 5.50, 8.00, 12.00, 3000, 'seeded'),
  ('ecommerce', 'US', 'amazon_ads', 'ctr', 0.003, 0.005, 0.008, 0.012, 3000, 'seeded'),
  ('ecommerce', 'US', 'amazon_ads', 'cvr', 0.080, 0.120, 0.150, 0.200, 3000, 'seeded'),
  ('ecommerce', 'US', 'amazon_ads', 'cpc', 0.60, 0.95, 1.40, 2.00, 3000, 'seeded'),

  -- LinkedIn Ads - Ecommerce (less common but included)
  ('ecommerce', 'US', 'linkedin_ads', 'cpa', 85.00, 140.00, 200.00, 300.00, 500, 'seeded'),
  ('ecommerce', 'US', 'linkedin_ads', 'roas', 0.80, 1.50, 2.50, 4.00, 500, 'seeded'),
  ('ecommerce', 'US', 'linkedin_ads', 'ctr', 0.003, 0.005, 0.008, 0.012, 500, 'seeded'),
  ('ecommerce', 'US', 'linkedin_ads', 'cvr', 0.008, 0.015, 0.025, 0.040, 500, 'seeded'),
  ('ecommerce', 'US', 'linkedin_ads', 'cpc', 4.50, 6.50, 9.00, 12.00, 500, 'seeded'),

  -- Microsoft Ads - Ecommerce
  ('ecommerce', 'US', 'microsoft_ads', 'cpa', 32.00, 50.00, 72.00, 105.00, 2500, 'seeded'),
  ('ecommerce', 'US', 'microsoft_ads', 'roas', 1.80, 3.00, 4.50, 6.50, 2500, 'seeded'),
  ('ecommerce', 'US', 'microsoft_ads', 'ctr', 0.020, 0.030, 0.042, 0.058, 2500, 'seeded'),
  ('ecommerce', 'US', 'microsoft_ads', 'cvr', 0.012, 0.022, 0.035, 0.050, 2500, 'seeded'),
  ('ecommerce', 'US', 'microsoft_ads', 'cpc', 0.70, 1.10, 1.60, 2.20, 2500, 'seeded')
ON CONFLICT (industry, geo, platform, metric_type) DO UPDATE SET
  p25 = EXCLUDED.p25,
  p50 = EXCLUDED.p50,
  p75 = EXCLUDED.p75,
  p90 = EXCLUDED.p90,
  sample_size = EXCLUDED.sample_size,
  source = EXCLUDED.source,
  updated_at = now();

-- B2B SaaS benchmarks
INSERT INTO industry_benchmarks_by_platform (industry, geo, platform, metric_type, p25, p50, p75, p90, sample_size, source)
VALUES
  -- Google Ads - B2B SaaS
  ('b2b_saas', 'US', 'google_ads', 'cpa', 80.00, 150.00, 250.00, 400.00, 3000, 'seeded'),
  ('b2b_saas', 'US', 'google_ads', 'roas', 1.50, 3.00, 5.00, 8.00, 3000, 'seeded'),
  ('b2b_saas', 'US', 'google_ads', 'ctr', 0.020, 0.035, 0.050, 0.070, 3000, 'seeded'),
  ('b2b_saas', 'US', 'google_ads', 'cvr', 0.015, 0.030, 0.050, 0.080, 3000, 'seeded'),
  ('b2b_saas', 'US', 'google_ads', 'cpc', 2.50, 4.50, 7.00, 10.00, 3000, 'seeded'),

  -- Meta Ads - B2B SaaS
  ('b2b_saas', 'US', 'meta_ads', 'cpa', 95.00, 180.00, 280.00, 450.00, 2500, 'seeded'),
  ('b2b_saas', 'US', 'meta_ads', 'roas', 1.20, 2.50, 4.00, 6.50, 2500, 'seeded'),
  ('b2b_saas', 'US', 'meta_ads', 'ctr', 0.006, 0.010, 0.015, 0.022, 2500, 'seeded'),
  ('b2b_saas', 'US', 'meta_ads', 'cvr', 0.010, 0.020, 0.035, 0.055, 2500, 'seeded'),
  ('b2b_saas', 'US', 'meta_ads', 'cpc', 1.80, 3.00, 4.50, 6.50, 2500, 'seeded'),

  -- LinkedIn Ads - B2B SaaS (primary platform for B2B)
  ('b2b_saas', 'US', 'linkedin_ads', 'cpa', 120.00, 200.00, 320.00, 500.00, 4000, 'seeded'),
  ('b2b_saas', 'US', 'linkedin_ads', 'roas', 1.50, 3.00, 5.50, 9.00, 4000, 'seeded'),
  ('b2b_saas', 'US', 'linkedin_ads', 'ctr', 0.004, 0.006, 0.010, 0.015, 4000, 'seeded'),
  ('b2b_saas', 'US', 'linkedin_ads', 'cvr', 0.025, 0.045, 0.070, 0.100, 4000, 'seeded'),
  ('b2b_saas', 'US', 'linkedin_ads', 'cpc', 5.00, 8.00, 12.00, 16.00, 4000, 'seeded'),

  -- Microsoft Ads - B2B SaaS
  ('b2b_saas', 'US', 'microsoft_ads', 'cpa', 70.00, 130.00, 210.00, 350.00, 2000, 'seeded'),
  ('b2b_saas', 'US', 'microsoft_ads', 'roas', 1.80, 3.50, 5.50, 8.50, 2000, 'seeded'),
  ('b2b_saas', 'US', 'microsoft_ads', 'ctr', 0.025, 0.040, 0.055, 0.075, 2000, 'seeded'),
  ('b2b_saas', 'US', 'microsoft_ads', 'cvr', 0.018, 0.035, 0.055, 0.085, 2000, 'seeded'),
  ('b2b_saas', 'US', 'microsoft_ads', 'cpc', 2.20, 4.00, 6.00, 8.50, 2000, 'seeded')
ON CONFLICT (industry, geo, platform, metric_type) DO UPDATE SET
  p25 = EXCLUDED.p25,
  p50 = EXCLUDED.p50,
  p75 = EXCLUDED.p75,
  p90 = EXCLUDED.p90,
  sample_size = EXCLUDED.sample_size,
  source = EXCLUDED.source,
  updated_at = now();

-- Home Services benchmarks (local services)
INSERT INTO industry_benchmarks_by_platform (industry, geo, platform, metric_type, p25, p50, p75, p90, sample_size, source)
VALUES
  -- Google Ads - Home Services (strong performer for local)
  ('home_services', 'US', 'google_ads', 'cpa', 35.00, 60.00, 95.00, 150.00, 4000, 'seeded'),
  ('home_services', 'US', 'google_ads', 'roas', 3.00, 5.00, 8.00, 12.00, 4000, 'seeded'),
  ('home_services', 'US', 'google_ads', 'ctr', 0.030, 0.050, 0.070, 0.095, 4000, 'seeded'),
  ('home_services', 'US', 'google_ads', 'cvr', 0.040, 0.070, 0.100, 0.140, 4000, 'seeded'),
  ('home_services', 'US', 'google_ads', 'cpc', 2.00, 3.50, 5.50, 8.00, 4000, 'seeded'),

  -- Meta Ads - Home Services
  ('home_services', 'US', 'meta_ads', 'cpa', 40.00, 70.00, 110.00, 170.00, 3000, 'seeded'),
  ('home_services', 'US', 'meta_ads', 'roas', 2.50, 4.50, 7.00, 10.00, 3000, 'seeded'),
  ('home_services', 'US', 'meta_ads', 'ctr', 0.008, 0.014, 0.022, 0.032, 3000, 'seeded'),
  ('home_services', 'US', 'meta_ads', 'cvr', 0.025, 0.045, 0.070, 0.100, 3000, 'seeded'),
  ('home_services', 'US', 'meta_ads', 'cpc', 0.80, 1.40, 2.20, 3.20, 3000, 'seeded'),

  -- Microsoft Ads - Home Services
  ('home_services', 'US', 'microsoft_ads', 'cpa', 38.00, 65.00, 100.00, 160.00, 2000, 'seeded'),
  ('home_services', 'US', 'microsoft_ads', 'roas', 2.80, 4.80, 7.50, 11.00, 2000, 'seeded'),
  ('home_services', 'US', 'microsoft_ads', 'ctr', 0.035, 0.055, 0.078, 0.105, 2000, 'seeded'),
  ('home_services', 'US', 'microsoft_ads', 'cvr', 0.035, 0.062, 0.090, 0.125, 2000, 'seeded'),
  ('home_services', 'US', 'microsoft_ads', 'cpc', 1.80, 3.20, 5.00, 7.50, 2000, 'seeded')
ON CONFLICT (industry, geo, platform, metric_type) DO UPDATE SET
  p25 = EXCLUDED.p25,
  p50 = EXCLUDED.p50,
  p75 = EXCLUDED.p75,
  p90 = EXCLUDED.p90,
  sample_size = EXCLUDED.sample_size,
  source = EXCLUDED.source,
  updated_at = now();

-- Professional Services benchmarks
INSERT INTO industry_benchmarks_by_platform (industry, geo, platform, metric_type, p25, p50, p75, p90, sample_size, source)
VALUES
  -- Google Ads - Professional Services
  ('professional_services', 'US', 'google_ads', 'cpa', 55.00, 100.00, 160.00, 250.00, 3500, 'seeded'),
  ('professional_services', 'US', 'google_ads', 'roas', 2.00, 4.00, 6.50, 10.00, 3500, 'seeded'),
  ('professional_services', 'US', 'google_ads', 'ctr', 0.025, 0.042, 0.060, 0.082, 3500, 'seeded'),
  ('professional_services', 'US', 'google_ads', 'cvr', 0.025, 0.045, 0.070, 0.100, 3500, 'seeded'),
  ('professional_services', 'US', 'google_ads', 'cpc', 2.50, 4.50, 7.00, 10.50, 3500, 'seeded'),

  -- Meta Ads - Professional Services
  ('professional_services', 'US', 'meta_ads', 'cpa', 65.00, 120.00, 190.00, 300.00, 2800, 'seeded'),
  ('professional_services', 'US', 'meta_ads', 'roas', 1.50, 3.20, 5.50, 8.50, 2800, 'seeded'),
  ('professional_services', 'US', 'meta_ads', 'ctr', 0.006, 0.011, 0.017, 0.025, 2800, 'seeded'),
  ('professional_services', 'US', 'meta_ads', 'cvr', 0.015, 0.030, 0.050, 0.075, 2800, 'seeded'),
  ('professional_services', 'US', 'meta_ads', 'cpc', 1.50, 2.80, 4.50, 6.80, 2800, 'seeded'),

  -- LinkedIn Ads - Professional Services
  ('professional_services', 'US', 'linkedin_ads', 'cpa', 100.00, 180.00, 280.00, 420.00, 3200, 'seeded'),
  ('professional_services', 'US', 'linkedin_ads', 'roas', 1.80, 3.50, 6.00, 9.50, 3200, 'seeded'),
  ('professional_services', 'US', 'linkedin_ads', 'ctr', 0.004, 0.007, 0.011, 0.016, 3200, 'seeded'),
  ('professional_services', 'US', 'linkedin_ads', 'cvr', 0.030, 0.055, 0.085, 0.120, 3200, 'seeded'),
  ('professional_services', 'US', 'linkedin_ads', 'cpc', 5.50, 9.00, 13.00, 18.00, 3200, 'seeded')
ON CONFLICT (industry, geo, platform, metric_type) DO UPDATE SET
  p25 = EXCLUDED.p25,
  p50 = EXCLUDED.p50,
  p75 = EXCLUDED.p75,
  p90 = EXCLUDED.p90,
  sample_size = EXCLUDED.sample_size,
  source = EXCLUDED.source,
  updated_at = now();

-- Healthcare benchmarks
INSERT INTO industry_benchmarks_by_platform (industry, geo, platform, metric_type, p25, p50, p75, p90, sample_size, source)
VALUES
  -- Google Ads - Healthcare
  ('healthcare', 'US', 'google_ads', 'cpa', 45.00, 85.00, 140.00, 220.00, 3000, 'seeded'),
  ('healthcare', 'US', 'google_ads', 'roas', 2.50, 4.50, 7.50, 11.50, 3000, 'seeded'),
  ('healthcare', 'US', 'google_ads', 'ctr', 0.025, 0.040, 0.058, 0.080, 3000, 'seeded'),
  ('healthcare', 'US', 'google_ads', 'cvr', 0.030, 0.055, 0.085, 0.120, 3000, 'seeded'),
  ('healthcare', 'US', 'google_ads', 'cpc', 2.80, 5.00, 8.00, 12.00, 3000, 'seeded'),

  -- Meta Ads - Healthcare
  ('healthcare', 'US', 'meta_ads', 'cpa', 50.00, 95.00, 155.00, 250.00, 2500, 'seeded'),
  ('healthcare', 'US', 'meta_ads', 'roas', 2.20, 4.00, 6.80, 10.50, 2500, 'seeded'),
  ('healthcare', 'US', 'meta_ads', 'ctr', 0.007, 0.012, 0.018, 0.028, 2500, 'seeded'),
  ('healthcare', 'US', 'meta_ads', 'cvr', 0.020, 0.040, 0.065, 0.095, 2500, 'seeded'),
  ('healthcare', 'US', 'meta_ads', 'cpc', 1.20, 2.20, 3.60, 5.50, 2500, 'seeded')
ON CONFLICT (industry, geo, platform, metric_type) DO UPDATE SET
  p25 = EXCLUDED.p25,
  p50 = EXCLUDED.p50,
  p75 = EXCLUDED.p75,
  p90 = EXCLUDED.p90,
  sample_size = EXCLUDED.sample_size,
  source = EXCLUDED.source,
  updated_at = now();

-- Real Estate benchmarks
INSERT INTO industry_benchmarks_by_platform (industry, geo, platform, metric_type, p25, p50, p75, p90, sample_size, source)
VALUES
  -- Google Ads - Real Estate
  ('real_estate', 'US', 'google_ads', 'cpa', 40.00, 75.00, 125.00, 200.00, 2800, 'seeded'),
  ('real_estate', 'US', 'google_ads', 'roas', 2.80, 5.00, 8.50, 13.00, 2800, 'seeded'),
  ('real_estate', 'US', 'google_ads', 'ctr', 0.030, 0.048, 0.068, 0.092, 2800, 'seeded'),
  ('real_estate', 'US', 'google_ads', 'cvr', 0.020, 0.038, 0.060, 0.088, 2800, 'seeded'),
  ('real_estate', 'US', 'google_ads', 'cpc', 1.80, 3.20, 5.20, 8.00, 2800, 'seeded'),

  -- Meta Ads - Real Estate
  ('real_estate', 'US', 'meta_ads', 'cpa', 35.00, 65.00, 105.00, 170.00, 3200, 'seeded'),
  ('real_estate', 'US', 'meta_ads', 'roas', 3.20, 5.80, 9.50, 14.50, 3200, 'seeded'),
  ('real_estate', 'US', 'meta_ads', 'ctr', 0.010, 0.016, 0.024, 0.035, 3200, 'seeded'),
  ('real_estate', 'US', 'meta_ads', 'cvr', 0.025, 0.048, 0.075, 0.110, 3200, 'seeded'),
  ('real_estate', 'US', 'meta_ads', 'cpc', 0.70, 1.30, 2.10, 3.30, 3200, 'seeded')
ON CONFLICT (industry, geo, platform, metric_type) DO UPDATE SET
  p25 = EXCLUDED.p25,
  p50 = EXCLUDED.p50,
  p75 = EXCLUDED.p75,
  p90 = EXCLUDED.p90,
  sample_size = EXCLUDED.sample_size,
  source = EXCLUDED.source,
  updated_at = now();
