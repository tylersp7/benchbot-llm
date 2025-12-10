-- Normalize provider ingests: raw_imported_metrics spec alignment and unified normalized metrics

-- Expand raw_imported_metrics to capture provider-native metrics with provenance
ALTER TABLE raw_imported_metrics
  RENAME COLUMN source_metric TO metric_name;

ALTER TABLE raw_imported_metrics
  RENAME COLUMN date TO metric_date;

ALTER TABLE raw_imported_metrics
  RENAME COLUMN value TO metric_value;

ALTER TABLE raw_imported_metrics
  RENAME COLUMN raw_payload TO extra;

ALTER TABLE raw_imported_metrics
  ADD COLUMN IF NOT EXISTS source_object_type TEXT NOT NULL DEFAULT 'unknown',
  ADD COLUMN IF NOT EXISTS source_object_id TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS metric_text TEXT NOT NULL DEFAULT '';

-- Backfill default values to satisfy NOT NULL
UPDATE raw_imported_metrics SET source_object_type = COALESCE(source_object_type, 'unknown') WHERE source_object_type IS NULL;

-- Align indexes to new column names
DROP INDEX IF EXISTS raw_imported_metrics_org_date;
CREATE INDEX IF NOT EXISTS raw_imported_metrics_org_date ON raw_imported_metrics(org_id, metric_date DESC);
CREATE INDEX IF NOT EXISTS raw_imported_metrics_org_provider_idx ON raw_imported_metrics(org_id, provider_id);
CREATE INDEX IF NOT EXISTS raw_imported_metrics_name_idx ON raw_imported_metrics(metric_name);
CREATE UNIQUE INDEX IF NOT EXISTS raw_imported_metrics_dedupe
  ON raw_imported_metrics(org_id, provider_id, metric_date, metric_name, source_object_type, source_object_id, metric_text);

-- Normalized metrics surface for dashboards/forecasting
CREATE TABLE IF NOT EXISTS normalized_metrics_unified (
  id BIGSERIAL PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  date DATE NOT NULL,
  channel TEXT NOT NULL,
  metric_type TEXT NOT NULL,
  metric_value NUMERIC NOT NULL,
  campaign TEXT NOT NULL DEFAULT '',
  ad_group TEXT NOT NULL DEFAULT '',
  geo_code TEXT NOT NULL DEFAULT '',
  device TEXT NOT NULL DEFAULT '',
  platform TEXT NOT NULL DEFAULT '',
  source_provider_id UUID REFERENCES providers(id),
  raw_metric_ids BIGINT[],
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS normalized_metrics_unified_dedupe ON normalized_metrics_unified (
  org_id, 
  date, 
  channel, 
  metric_type, 
  COALESCE(campaign, ''), 
  COALESCE(ad_group, ''), 
  COALESCE(geo_code, ''), 
  COALESCE(device, ''), 
  COALESCE(platform, ''), 
  COALESCE(source_provider_id, '00000000-0000-0000-0000-000000000000'::uuid)
);

CREATE INDEX IF NOT EXISTS normalized_org_date_idx ON normalized_metrics_unified(org_id, date);
CREATE INDEX IF NOT EXISTS normalized_org_channel_idx ON normalized_metrics_unified(org_id, channel, date);
CREATE INDEX IF NOT EXISTS normalized_metric_type_idx ON normalized_metrics_unified(metric_type);

ALTER TABLE normalized_metrics_unified ENABLE ROW LEVEL SECURITY;
CREATE POLICY normalized_metrics_unified_ro ON normalized_metrics_unified
  FOR SELECT USING (auth.role() = 'service_role');
CREATE POLICY normalized_metrics_unified_rw ON normalized_metrics_unified
  FOR ALL USING (auth.role() = 'service_role') WITH CHECK (auth.role() = 'service_role');

-- Seed provider registry to ensure provider_id lookups succeed
INSERT INTO providers (code, name, category, auth_type)
VALUES
  ('google_ads', 'Google Ads', 'ads', 'oauth'),
  ('meta_ads', 'Meta Ads', 'ads', 'oauth'),
  ('linkedin_ads', 'LinkedIn Ads', 'ads', 'oauth'),
  ('tiktok_ads', 'TikTok Ads', 'ads', 'oauth'),
  ('bing_ads', 'Microsoft/Bing Ads', 'ads', 'oauth'),
  ('snapchat_ads', 'Snapchat Ads', 'ads', 'oauth'),
  ('pinterest_ads', 'Pinterest Ads', 'ads', 'oauth'),
  ('reddit_ads', 'Reddit Ads', 'ads', 'oauth'),
  ('ga4', 'Google Analytics 4', 'analytics', 'oauth'),
  ('gsc', 'Google Search Console', 'analytics', 'oauth'),
  ('gbp_insights', 'Google Business Profile', 'analytics', 'oauth'),
  ('shopify', 'Shopify', 'ecommerce', 'oauth'),
  ('woocommerce', 'WooCommerce', 'ecommerce', 'api_key'),
  ('bigcommerce', 'BigCommerce', 'ecommerce', 'oauth'),
  ('amazon_seller', 'Amazon Seller', 'ecommerce', 'oauth'),
  ('square_pos', 'Square POS', 'ecommerce', 'oauth'),
  ('clover_pos', 'Clover POS', 'ecommerce', 'oauth'),
  ('hubspot', 'HubSpot', 'crm', 'oauth'),
  ('salesforce', 'Salesforce', 'crm', 'oauth'),
  ('zoho_crm', 'Zoho CRM', 'crm', 'oauth'),
  ('pipedrive', 'Pipedrive', 'crm', 'oauth'),
  ('activecampaign', 'ActiveCampaign', 'crm', 'oauth'),
  ('mailchimp', 'Mailchimp', 'email', 'oauth'),
  ('constant_contact', 'Constant Contact', 'email', 'oauth'),
  ('sendinblue', 'SendinBlue', 'email', 'oauth'),
  ('quickbooks', 'QuickBooks Online', 'payments', 'oauth'),
  ('xero', 'Xero', 'payments', 'oauth'),
  ('stripe', 'Stripe', 'payments', 'oauth'),
  ('paypal', 'PayPal', 'payments', 'oauth'),
  ('google_trends', 'Google Trends', 'public', 'public'),
  ('bls_public', 'BLS', 'public', 'public'),
  ('census_public', 'Census', 'public', 'public'),
  ('fred_public', 'FRED', 'public', 'public')
ON CONFLICT (code) DO UPDATE
  SET name = EXCLUDED.name,
      category = EXCLUDED.category,
      auth_type = EXCLUDED.auth_type;
