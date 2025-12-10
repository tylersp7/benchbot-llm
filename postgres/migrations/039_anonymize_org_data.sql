-- Migration: Anonymize Organization Data
-- Purpose: Allow "soft deletion" where PII is scrubbed but metrics are kept for benchmarking.

-- 1. Add flag to orgs table
ALTER TABLE orgs ADD COLUMN IF NOT EXISTS is_anonymized BOOLEAN DEFAULT false;

-- 2. Create the anonymization function
CREATE OR REPLACE FUNCTION anonymize_organization(target_org_id TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER -- Run as superuser to bypass RLS if needed, though usually invoked by admin
AS $$
DECLARE
  anon_suffix TEXT;
BEGIN
  -- Generate a random suffix for uniqueness
  anon_suffix := substr(md5(random()::text), 1, 8);

  -- 1. Anonymize the Organization itself
  UPDATE orgs
  SET
    name = 'Anonymized Organization ' || anon_suffix,
    slug = 'anonymized-' || target_org_id || '-' || anon_suffix, -- Ensure unique slug
    is_anonymized = true
  WHERE org_id = target_org_id;

  -- 2. Remove all user access (Memberships)
  -- This prevents any user from logging into this org context
  DELETE FROM memberships
  WHERE org_id = target_org_id;

  -- 3. Scrub Dimension: Accounts
  -- Keep platform but scrub names and external IDs
  UPDATE dim_accounts
  SET
    account_name = 'Anonymized Account',
    external_account_id = 'anon-' || md5(external_account_id)
  WHERE org_id = target_org_id;

  -- 4. Scrub Dimension: Campaigns
  -- Keep channel but scrub names and external IDs
  UPDATE dim_campaigns
  SET
    campaign_name = 'Anonymized Campaign',
    external_campaign_id = 'anon-' || md5(external_campaign_id)
  WHERE org_id = target_org_id;

  -- 5. Clean up Uploads
  -- Remove raw staging data (high PII risk)
  DELETE FROM csv_rows_staging
  WHERE upload_id IN (SELECT id FROM csv_uploads WHERE org_id = target_org_id);

  -- Scrub upload metadata
  UPDATE csv_uploads
  SET
    filename = 'anonymized_upload.csv'
  WHERE org_id = target_org_id;

  -- 6. Remove Generated Reports and UI Configs
  -- Reports likely contain rendered PII (names, specific insights)
  DELETE FROM reports WHERE org_id = target_org_id;
  DELETE FROM dashboard_configs WHERE org_id = target_org_id;
  DELETE FROM user_dashboard_widgets WHERE org_id = target_org_id;
  DELETE FROM analyst_notes WHERE org_id = target_org_id;
  DELETE FROM user_column_mappings WHERE org_id = target_org_id;

  -- 7. Remove Sensitive Provider Data
  -- Auth tokens and raw imports must be purged
  DELETE FROM org_provider_connections WHERE org_id = target_org_id;
  DELETE FROM raw_imported_metrics WHERE org_id = target_org_id;

  -- 8. Remove specific Forecast Runs created by users?
  -- We keep the runs for accuracy tracking, but maybe scrub the creator?
  -- forecast_runs.created_by references user_profiles(user_id).
  -- If we delete memberships, the link exists but implies nothing.
  -- We'll leave it for now to track "who ran this", as the user ID itself isn't Org PII.

  -- 8. Remove Alerts/Notifications settings
  -- If the org is "gone", we shouldn't alert and we should scrub contact info.
  DELETE FROM org_settings WHERE org_id = target_org_id;

END;
$$;
