-- Migration: 090_competitor_monitoring_enhancements.sql
-- Description: Enhance competitor monitoring with Meta Page IDs and additional metadata
-- Created: 2025-12-31

-- Add meta_page_id column for Meta Ad Library API integration
ALTER TABLE ext_competitors
  ADD COLUMN IF NOT EXISTS meta_page_id TEXT;

-- Add google_ads_advertiser_id for future Google Ads Transparency integration
ALTER TABLE ext_competitors
  ADD COLUMN IF NOT EXISTS google_ads_advertiser_id TEXT;

-- Add metadata column for additional competitor info
ALTER TABLE ext_competitors
  ADD COLUMN IF NOT EXISTS metadata JSONB DEFAULT '{}';

-- Add index for meta page lookups
CREATE INDEX IF NOT EXISTS idx_ext_competitors_meta_page
  ON ext_competitors (meta_page_id)
  WHERE meta_page_id IS NOT NULL;

-- Add last_scraped_at to track when competitor was last processed
ALTER TABLE ext_competitor_creatives
  ADD COLUMN IF NOT EXISTS source TEXT DEFAULT 'web';

-- Update existing creatives to have source
UPDATE ext_competitor_creatives
SET source = 'web'
WHERE source IS NULL;

-- Add index for source-based filtering
CREATE INDEX IF NOT EXISTS idx_ext_competitor_creatives_source
  ON ext_competitor_creatives (org_id, source);

-- Create view for competitor creative summary
CREATE OR REPLACE VIEW v_competitor_creative_summary AS
SELECT
  c.org_id,
  c.id as competitor_id,
  c.domain,
  c.label,
  c.meta_page_id,
  COUNT(cc.id) as total_creatives,
  COUNT(cc.id) FILTER (WHERE cc.status = 'fetched') as fetched_count,
  COUNT(cc.id) FILTER (WHERE cc.status = 'error') as error_count,
  COUNT(cc.id) FILTER (WHERE cc.status = 'stale') as stale_count,
  COUNT(cc.id) FILTER (WHERE cc.source = 'meta') as meta_ads_count,
  COUNT(cc.id) FILTER (WHERE cc.source = 'web') as web_pages_count,
  MAX(cc.fetched_at) as last_fetched_at
FROM ext_competitors c
LEFT JOIN ext_competitor_creatives cc ON c.id = cc.competitor_id AND c.org_id = cc.org_id
GROUP BY c.org_id, c.id, c.domain, c.label, c.meta_page_id;

-- Add comments
COMMENT ON COLUMN ext_competitors.meta_page_id IS 'Facebook/Instagram Page ID for Meta Ad Library API';
COMMENT ON COLUMN ext_competitors.google_ads_advertiser_id IS 'Google Ads advertiser ID for Transparency Center';
COMMENT ON COLUMN ext_competitor_creatives.source IS 'Source of creative: web, meta, google, etc.';
