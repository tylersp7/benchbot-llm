-- Migration: Create competitor_domains table
-- Purpose: Store competitor domain tracking for creative analysis
-- Related job: competitor-creatives

CREATE TABLE IF NOT EXISTS competitor_domains (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  domain TEXT NOT NULL,
  name TEXT,
  is_active BOOLEAN DEFAULT true,
  last_scraped_at TIMESTAMPTZ,
  scrape_frequency_hours INTEGER DEFAULT 24,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(org_id, domain)
);

-- Index for active competitors lookup
CREATE INDEX IF NOT EXISTS idx_competitor_domains_active
  ON competitor_domains(org_id) WHERE is_active = true;

-- Table for storing scraped creative assets
CREATE TABLE IF NOT EXISTS competitor_creatives (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  competitor_domain_id UUID NOT NULL REFERENCES competitor_domains(id) ON DELETE CASCADE,
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  creative_type TEXT CHECK (creative_type IN ('image', 'video', 'text', 'carousel')),
  creative_url TEXT,
  thumbnail_url TEXT,
  ad_text TEXT,
  headline TEXT,
  call_to_action TEXT,
  platform TEXT,
  first_seen_at TIMESTAMPTZ DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ DEFAULT NOW(),
  is_active BOOLEAN DEFAULT true,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index for recent creatives
CREATE INDEX IF NOT EXISTS idx_competitor_creatives_recent
  ON competitor_creatives(org_id, first_seen_at DESC);

-- Updated at trigger for competitor_domains
CREATE OR REPLACE FUNCTION update_competitor_domains_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_competitor_domains_updated_at ON competitor_domains;
CREATE TRIGGER trigger_competitor_domains_updated_at
  BEFORE UPDATE ON competitor_domains
  FOR EACH ROW
  EXECUTE FUNCTION update_competitor_domains_updated_at();
