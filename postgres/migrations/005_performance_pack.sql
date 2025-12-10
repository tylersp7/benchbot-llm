-- BenchBot Performance & Accuracy improvements (indexes, mat views, DQ rules)
-- Derived from BenchBot_PerformanceDB_Spec.md

-- Additional indexes
CREATE INDEX IF NOT EXISTS facts_campaign_range ON facts_daily(org_id, campaign_id, day);
CREATE INDEX IF NOT EXISTS facts_daily_day_brin ON facts_daily USING BRIN(day);
CREATE INDEX IF NOT EXISTS ext_series_points_day_brin ON ext_series_points USING BRIN(ts);

-- Materialized views for daily KPIs
CREATE MATERIALIZED VIEW IF NOT EXISTS mv_org_kpis_daily AS
SELECT
  org_id,
  day,
  SUM(spend) AS spend,
  SUM(impressions) AS impressions,
  SUM(clicks) AS clicks,
  SUM(leads) AS leads,
  SUM(conversions) AS conversions,
  SUM(revenue) AS revenue
FROM facts_daily
GROUP BY org_id, day;

CREATE UNIQUE INDEX IF NOT EXISTS mv_org_kpis_daily_pk
  ON mv_org_kpis_daily(org_id, day);

CREATE MATERIALIZED VIEW IF NOT EXISTS mv_campaign_kpis_daily AS
SELECT
  org_id,
  campaign_id,
  day,
  SUM(spend) AS spend,
  SUM(clicks) AS clicks,
  SUM(leads) AS leads,
  SUM(conversions) AS conversions
FROM facts_daily
GROUP BY org_id, campaign_id, day;

CREATE UNIQUE INDEX IF NOT EXISTS mv_campaign_kpis_daily_pk
  ON mv_campaign_kpis_daily(org_id, campaign_id, day);

-- Refresh helper function
CREATE OR REPLACE FUNCTION refresh_kpi_matviews_concurrently() RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  SET search_path TO "$user", public;
  REFRESH MATERIALIZED VIEW CONCURRENTLY mv_org_kpis_daily;
  REFRESH MATERIALIZED VIEW CONCURRENTLY mv_campaign_kpis_daily;
END;
$$;

-- Data quality rule engine
CREATE OR REPLACE FUNCTION apply_dq_rules(_org_id text, _start date, _end date)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  clicks_sum numeric;
  leads_sum numeric;
BEGIN
  SET search_path TO "$user", public;
  SELECT SUM(clicks) INTO clicks_sum
  FROM mv_org_kpis_daily
  WHERE org_id = _org_id AND day BETWEEN _start AND _end;

  IF COALESCE(clicks_sum, 0) < 200 THEN
    INSERT INTO data_quality_flags(org_id, scope, metric, period_start, period_end, severity, reason)
    VALUES (
      _org_id,
      'metric',
      'cvr',
      _start,
      _end,
      'warn',
      'Clicks below 200 for the requested window — CVR is unstable.'
    );
  END IF;

  SELECT SUM(leads) INTO leads_sum
  FROM mv_org_kpis_daily
  WHERE org_id = _org_id AND day BETWEEN _start AND _end;

  IF COALESCE(leads_sum, 0) = 0 THEN
    INSERT INTO data_quality_flags(org_id, scope, metric, period_start, period_end, severity, reason)
    VALUES (
      _org_id,
      'metric',
      'leads',
      _start,
      _end,
      'block',
      'Lead tracking shows zero conversions — verify tracking before trusting results.'
    );
  END IF;
END;
$$;

