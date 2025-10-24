-- Advanced External Signals Feature Tables
-- Run this migration to enable category auto-discovery and competitor creative monitoring

-- Category Embeddings: Store text embeddings for category discovery
CREATE TABLE IF NOT EXISTS category_embeddings (
  id BIGSERIAL PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  source TEXT NOT NULL,          -- 'campaign', 'manual', 'proposal'
  text TEXT NOT NULL,             -- Original text that was embedded
  embedding vector(1536),         -- OpenAI ada-002 embeddings (1536 dimensions)
  created_at TIMESTAMPTZ DEFAULT now(),

  -- Index for similarity search
  CONSTRAINT embedding_org_text_unique UNIQUE(org_id, source, text)
);

CREATE INDEX IF NOT EXISTS idx_category_embeddings_org
  ON category_embeddings(org_id);
CREATE INDEX IF NOT EXISTS idx_category_embeddings_source
  ON category_embeddings(org_id, source);

-- Category Proposals: AI-generated category suggestions
CREATE TABLE IF NOT EXISTS ext_category_proposals (
  id BIGSERIAL PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  terms TEXT[] NOT NULL,          -- Proposed search terms
  geo TEXT DEFAULT 'US',          -- Target geography
  label TEXT,                     -- Human-readable category name
  confidence NUMERIC(6,4) NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  adopted BOOLEAN DEFAULT false,  -- Whether org adopted this proposal
  created_at TIMESTAMPTZ DEFAULT now(),
  adopted_at TIMESTAMPTZ,

  CONSTRAINT proposal_org_terms_unique UNIQUE(org_id, terms)
);

CREATE INDEX IF NOT EXISTS idx_category_proposals_org
  ON ext_category_proposals(org_id);
CREATE INDEX IF NOT EXISTS idx_category_proposals_adopted
  ON ext_category_proposals(org_id, adopted)
  WHERE adopted = true;

-- Competitor Creatives: Scraped ad metadata
CREATE TABLE IF NOT EXISTS ext_competitor_creatives (
  id BIGSERIAL PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  competitor_id BIGINT REFERENCES ext_competitors(id) ON DELETE CASCADE,
  domain TEXT NOT NULL,           -- Competitor domain
  url TEXT NOT NULL,              -- Ad landing page URL
  title TEXT,                     -- Ad title/headline
  description TEXT,               -- Ad description
  meta JSONB,                     -- Additional metadata (images, calls-to-action, etc.)
  fetched_at TIMESTAMPTZ,
  status TEXT CHECK (status IN ('pending', 'fetched', 'error', 'stale')),
  error_message TEXT,

  CONSTRAINT creative_url_unique UNIQUE(org_id, url)
);

CREATE INDEX IF NOT EXISTS idx_competitor_creatives_org
  ON ext_competitor_creatives(org_id);
CREATE INDEX IF NOT EXISTS idx_competitor_creatives_competitor
  ON ext_competitor_creatives(competitor_id);
CREATE INDEX IF NOT EXISTS idx_competitor_creatives_status
  ON ext_competitor_creatives(org_id, status)
  WHERE status IN ('pending', 'error');

-- Geo Weights: Already exists as org_geo_weights, but adding index if missing
CREATE INDEX IF NOT EXISTS idx_org_geo_weights_org
  ON org_geo_weights(org_id);

-- Comments for documentation
COMMENT ON TABLE category_embeddings IS
  'Stores text embeddings for semantic category discovery and similarity search';
COMMENT ON TABLE ext_category_proposals IS
  'AI-generated category suggestions based on campaign data and embeddings';
COMMENT ON TABLE ext_competitor_creatives IS
  'Scraped competitor ad creatives and metadata for competitive intelligence';

COMMENT ON COLUMN category_embeddings.embedding IS
  'OpenAI ada-002 embedding vector (1536 dimensions) for semantic search';
COMMENT ON COLUMN ext_category_proposals.confidence IS
  'AI confidence score from 0.0 to 1.0 indicating proposal quality';
COMMENT ON COLUMN ext_competitor_creatives.meta IS
  'JSON metadata including: images[], cta_text, cta_url, platform, etc.';
