-- Providers registry, connections, sync logs, and raw imports (SMB data sources expansion)

DROP TABLE IF EXISTS raw_imported_metrics CASCADE;

CREATE TABLE IF NOT EXISTS providers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  code TEXT UNIQUE NOT NULL,
  category TEXT NOT NULL, -- ads / analytics / ecommerce / crm / email / payments / public / social / seo
  auth_type TEXT NOT NULL CHECK (auth_type IN ('oauth','api_key','public')),
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS org_provider_connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  provider_id UUID NOT NULL REFERENCES providers(id) ON DELETE CASCADE,
  auth_payload JSONB DEFAULT '{}'::jsonb,
  refresh_token TEXT,
  expires_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','error','disconnected','pending')),
  last_sync_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (org_id, provider_id)
);
CREATE INDEX IF NOT EXISTS org_provider_connections_org ON org_provider_connections(org_id, status);

CREATE TABLE IF NOT EXISTS provider_sync_logs (
  id BIGSERIAL PRIMARY KEY,
  org_provider_connection_id UUID NOT NULL REFERENCES org_provider_connections(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (event_type IN ('sync_start','sync_success','sync_error')),
  details JSONB DEFAULT '{}'::jsonb,
  timestamp TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS provider_sync_logs_opc ON provider_sync_logs(org_provider_connection_id, timestamp DESC);

CREATE TABLE IF NOT EXISTS raw_imported_metrics (
  id BIGSERIAL PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  provider_id UUID NOT NULL REFERENCES providers(id) ON DELETE CASCADE,
  source_metric TEXT NOT NULL,
  date DATE NOT NULL,
  value NUMERIC(18,6),
  raw_payload JSONB,
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS raw_imported_metrics_org_date ON raw_imported_metrics(org_id, date DESC);

-- RLS service_role only
ALTER TABLE providers ENABLE ROW LEVEL SECURITY;

