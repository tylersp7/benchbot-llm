-- Migration 096: Update merge_upload to also populate normalized_metrics_unified
-- Ensures CSV uploads feed both legacy facts_daily and normalized metrics.

CREATE OR REPLACE FUNCTION merge_upload(_org_id TEXT, _upload_id UUID)
RETURNS TABLE(inserted_count INT, updated_count INT, period_start DATE, period_end DATE)
LANGUAGE plpgsql
SECURITY DEFINER
AS $FUNCTION_BLOCK$
DECLARE
  inserted_rows INT := 0;
  updated_rows INT := 0;
BEGIN
  SET search_path TO "$user", public;

  -- Upsert accounts referenced by this upload
  WITH acct_src AS (
    SELECT DISTINCT
      _org_id AS org_id,
      (r.data->>'platform') AS platform,
      (r.data->>'external_account_id') AS external_account_id,
      NULLIF(r.data->>'account_name', '') AS account_name
    FROM csv_rows_staging r
    WHERE r.upload_id = _upload_id
  ),
  acct_up AS (
    INSERT INTO dim_accounts (org_id, platform, external_account_id, account_name)
    SELECT org_id, platform, external_account_id, account_name
    FROM acct_src
    ON CONFLICT (org_id, platform, external_account_id)
    DO UPDATE SET account_name = EXCLUDED.account_name
    RETURNING id, org_id, platform, external_account_id
  ),
  acct_all AS (
    SELECT a.id, a.org_id, a.platform, a.external_account_id
    FROM dim_accounts a
    WHERE a.org_id = _org_id
  ),
  camp_src AS (
    SELECT DISTINCT
      _org_id AS org_id,
      (r.data->>'platform') AS platform,
      (r.data->>'external_account_id') AS external_account_id,
      (r.data->>'external_campaign_id') AS external_campaign_id,
      NULLIF(r.data->>'campaign_name', '') AS campaign_name,
      NULLIF(r.data->>'channel', '') AS channel
    FROM csv_rows_staging r
    WHERE r.upload_id = _upload_id
  ),
  camp_join AS (
    SELECT
      ca.id AS account_id,
      cs.org_id,
      cs.external_campaign_id,
      cs.campaign_name,
      cs.channel
    FROM camp_src cs
    JOIN acct_all ca
      ON ca.org_id = cs.org_id
     AND ca.platform = cs.platform
     AND ca.external_account_id = cs.external_account_id
  ),
  camp_up AS (
    INSERT INTO dim_campaigns (
      org_id,
      account_id,
      external_campaign_id,
      campaign_name,
      channel
    )
    SELECT org_id, account_id, external_campaign_id, campaign_name, channel
    FROM camp_join
    ON CONFLICT (org_id, account_id, external_campaign_id)
    DO UPDATE SET
      campaign_name = COALESCE(EXCLUDED.campaign_name, dim_campaigns.campaign_name),
      channel = COALESCE(EXCLUDED.channel, dim_campaigns.channel)
    RETURNING id, org_id, account_id, external_campaign_id
  ),
  camp_all AS (
    SELECT c.id, c.org_id, c.account_id, c.external_campaign_id, c.campaign_name
    FROM dim_campaigns c
    WHERE c.org_id = _org_id
  ),
  fact_src AS (
    SELECT
      _org_id AS org_id,
      ca.id AS account_id,
      cc.id AS campaign_id,
      (r.data->>'source') AS source,
      (r.data->>'platform') AS platform,
      COALESCE(NULLIF(r.data->>'channel', ''), r.data->>'platform') AS channel,
      COALESCE(NULLIF(r.data->>'campaign_name', ''), cc.campaign_name) AS campaign_name,
      (r.data->>'date')::date AS day,
      COALESCE((r.data->>'spend')::numeric, 0) AS spend,
      COALESCE((r.data->>'impressions')::bigint, 0) AS impressions,
      COALESCE((r.data->>'clicks')::bigint, 0) AS clicks,
      COALESCE((r.data->>'leads')::bigint, 0) AS leads,
      COALESCE((r.data->>'conversions')::bigint, 0) AS conversions,
      (r.data->>'revenue')::numeric AS revenue
    FROM csv_rows_staging r
    JOIN acct_all ca
      ON ca.org_id = _org_id
     AND ca.platform = (r.data->>'platform')
     AND ca.external_account_id = (r.data->>'external_account_id')
    JOIN camp_all cc
      ON cc.org_id = _org_id
     AND cc.account_id = ca.id
     AND cc.external_campaign_id = (r.data->>'external_campaign_id')
    WHERE r.upload_id = _upload_id
  ),
  fact_up AS (
    INSERT INTO facts_daily (
      org_id,
      account_id,
      campaign_id,
      day,
      spend,
      impressions,
      clicks,
      leads,
      conversions,
      revenue,
      source,
      upload_id,
      ingested_at
    )
    SELECT
      org_id,
      account_id,
      campaign_id,
      day,
      spend,
      impressions,
      clicks,
      leads,
      conversions,
      revenue,
      source,
      _upload_id,
      now()
    FROM fact_src
    ON CONFLICT (org_id, account_id, campaign_id, day, source)
    DO UPDATE SET
      spend = EXCLUDED.spend,
      impressions = EXCLUDED.impressions,
      clicks = EXCLUDED.clicks,
      leads = EXCLUDED.leads,
      conversions = EXCLUDED.conversions,
      revenue = EXCLUDED.revenue,
      upload_id = EXCLUDED.upload_id,
      ingested_at = now()
    RETURNING xmax = 0 AS inserted
  ),
  normalized_base AS (
    SELECT
      fs.org_id,
      fs.day AS date,
      fs.channel,
      fs.platform,
      COALESCE(fs.campaign_name, '') AS campaign,
      fs.spend,
      fs.impressions,
      fs.clicks,
      fs.leads,
      fs.conversions,
      fs.revenue
    FROM fact_src fs
  ),
  normalized_metrics AS (
    SELECT org_id, date, channel, platform, campaign, 'spend' AS metric_type, spend::numeric AS metric_value
    FROM normalized_base
    UNION ALL
    SELECT org_id, date, channel, platform, campaign, 'impressions', impressions::numeric FROM normalized_base
    UNION ALL
    SELECT org_id, date, channel, platform, campaign, 'clicks', clicks::numeric FROM normalized_base
    UNION ALL
    SELECT org_id, date, channel, platform, campaign, 'leads', leads::numeric FROM normalized_base
    UNION ALL
    SELECT org_id, date, channel, platform, campaign, 'conversions', conversions::numeric FROM normalized_base
    UNION ALL
    SELECT org_id, date, channel, platform, campaign, 'revenue', COALESCE(revenue, 0)::numeric FROM normalized_base
  ),
  normalized_up AS (
    INSERT INTO normalized_metrics_unified (
      org_id,
      date,
      channel,
      metric_type,
      metric_value,
      campaign,
      platform,
      source_provider_id
    )
    SELECT
      nm.org_id,
      nm.date,
      nm.channel,
      nm.metric_type,
      nm.metric_value,
      nm.campaign,
      nm.platform,
      p.id
    FROM normalized_metrics nm
    LEFT JOIN providers p ON p.code = nm.platform
    ON CONFLICT (org_id, date, channel, metric_type, COALESCE(campaign, ''), COALESCE(ad_group, ''), COALESCE(geo_code, ''), COALESCE(device, ''), COALESCE(platform, ''), COALESCE(source_provider_id, '00000000-0000-0000-0000-000000000000'::uuid))
    DO UPDATE SET metric_value = EXCLUDED.metric_value
    RETURNING 1
  ),
  agg AS (
    SELECT
      COUNT(*) FILTER (WHERE inserted) AS inserted_rows,
      COUNT(*) FILTER (WHERE NOT inserted) AS updated_rows
    FROM fact_up
  ),
  period AS (
    SELECT
      MIN(day) AS period_start,
      MAX(day) AS period_end
    FROM fact_src
  )
  SELECT
    COALESCE(agg.inserted_rows, 0),
    COALESCE(agg.updated_rows, 0),
    period.period_start,
    period.period_end
  INTO inserted_rows, updated_rows, period_start, period_end
  FROM agg CROSS JOIN period;

  RETURN QUERY SELECT inserted_rows, updated_rows, period_start, period_end;
END;
$FUNCTION_BLOCK$;
