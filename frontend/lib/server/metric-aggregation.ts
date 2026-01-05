/**
 * Metric Aggregation Utilities
 *
 * Provides functions for aggregating normalized metrics across different
 * dimensions: time periods, channels, geo regions, campaigns, and devices.
 *
 * @module lib/server/metric-aggregation
 */

import { withPgClient } from "./db";
import type { PoolClient } from "pg";
import {
  calculateDerivedMetricsInMemory,
  DERIVED_METRICS,
} from "./derived-metrics";

/**
 * Time period for aggregation
 */
export type TimePeriod =
  | "daily"
  | "weekly"
  | "monthly"
  | "quarterly"
  | "yearly";

/**
 * Aggregation dimension
 */
export type AggregationDimension =
  | "channel"
  | "campaign"
  | "ad_group"
  | "geo_code"
  | "device"
  | "platform";

/**
 * Base metrics that can be aggregated
 */
export const BASE_METRICS = [
  "spend",
  "impressions",
  "clicks",
  "leads",
  "conversions",
  "revenue",
] as const;

export type BaseMetric = (typeof BASE_METRICS)[number];

/**
 * Aggregated metric result
 */
export interface AggregatedResult {
  /** Dimension values (e.g., { channel: 'google_ads', date: '2025-01' }) */
  dimensions: Record<string, string>;
  /** Base metric totals */
  totals: Record<BaseMetric, number>;
  /** Derived metrics (calculated from totals) */
  derived: Record<string, number | null>;
}

/**
 * Get the SQL date truncation expression for a time period
 */
function getDateTrunc(period: TimePeriod): string {
  switch (period) {
    case "daily":
      return "date";
    case "weekly":
      return "date_trunc('week', date)::date";
    case "monthly":
      return "date_trunc('month', date)::date";
    case "quarterly":
      return "date_trunc('quarter', date)::date";
    case "yearly":
      return "date_trunc('year', date)::date";
  }
}

/**
 * Aggregate metrics by time period
 */
export async function aggregateByTime(
  orgId: string,
  period: TimePeriod,
  startDate: string,
  endDate: string,
  filters?: {
    channels?: string[];
    campaigns?: string[];
  },
  client?: PoolClient
): Promise<AggregatedResult[]> {
  const execute = async (pgClient: PoolClient) => {
    const dateTrunc = getDateTrunc(period);
    const params: (string | string[])[] = [orgId, startDate, endDate];
    let filterClause = "";

    if (filters?.channels?.length) {
      params.push(filters.channels);
      filterClause += ` AND channel = ANY($${params.length})`;
    }
    if (filters?.campaigns?.length) {
      params.push(filters.campaigns);
      filterClause += ` AND campaign = ANY($${params.length})`;
    }

    const result = await pgClient.query<{
      period_date: string;
      spend: string;
      impressions: string;
      clicks: string;
      leads: string;
      conversions: string;
      revenue: string;
    }>(
      `
      SELECT
        ${dateTrunc}::text as period_date,
        COALESCE(SUM(CASE WHEN metric_type = 'spend' THEN metric_value END), 0)::text as spend,
        COALESCE(SUM(CASE WHEN metric_type = 'impressions' THEN metric_value END), 0)::text as impressions,
        COALESCE(SUM(CASE WHEN metric_type = 'clicks' THEN metric_value END), 0)::text as clicks,
        COALESCE(SUM(CASE WHEN metric_type = 'leads' THEN metric_value END), 0)::text as leads,
        COALESCE(SUM(CASE WHEN metric_type = 'conversions' THEN metric_value END), 0)::text as conversions,
        COALESCE(SUM(CASE WHEN metric_type = 'revenue' THEN metric_value END), 0)::text as revenue
      FROM normalized_metrics_unified
      WHERE org_id = $1
        AND date >= $2::date
        AND date <= $3::date
        AND metric_type IN ('spend', 'impressions', 'clicks', 'leads', 'conversions', 'revenue')
        ${filterClause}
      GROUP BY ${dateTrunc}
      ORDER BY ${dateTrunc}
      `,
      params
    );

    return result.rows.map(row => {
      const totals: Record<BaseMetric, number> = {
        spend: parseFloat(row.spend),
        impressions: parseFloat(row.impressions),
        clicks: parseFloat(row.clicks),
        leads: parseFloat(row.leads),
        conversions: parseFloat(row.conversions),
        revenue: parseFloat(row.revenue),
      };

      return {
        dimensions: { date: row.period_date },
        totals,
        derived: calculateDerivedMetricsInMemory(totals),
      };
    });
  };

  return client ? execute(client) : withPgClient(execute);
}

/**
 * Aggregate metrics by a single dimension
 */
export async function aggregateByDimension(
  orgId: string,
  dimension: AggregationDimension,
  startDate: string,
  endDate: string,
  client?: PoolClient
): Promise<AggregatedResult[]> {
  const execute = async (pgClient: PoolClient) => {
    const dimColumn =
      dimension === "ad_group"
        ? "ad_group"
        : dimension === "geo_code"
          ? "geo_code"
          : dimension;

    const result = await pgClient.query<{
      dimension_value: string;
      spend: string;
      impressions: string;
      clicks: string;
      leads: string;
      conversions: string;
      revenue: string;
    }>(
      `
      SELECT
        ${dimColumn} as dimension_value,
        COALESCE(SUM(CASE WHEN metric_type = 'spend' THEN metric_value END), 0)::text as spend,
        COALESCE(SUM(CASE WHEN metric_type = 'impressions' THEN metric_value END), 0)::text as impressions,
        COALESCE(SUM(CASE WHEN metric_type = 'clicks' THEN metric_value END), 0)::text as clicks,
        COALESCE(SUM(CASE WHEN metric_type = 'leads' THEN metric_value END), 0)::text as leads,
        COALESCE(SUM(CASE WHEN metric_type = 'conversions' THEN metric_value END), 0)::text as conversions,
        COALESCE(SUM(CASE WHEN metric_type = 'revenue' THEN metric_value END), 0)::text as revenue
      FROM normalized_metrics_unified
      WHERE org_id = $1
        AND date >= $2::date
        AND date <= $3::date
        AND metric_type IN ('spend', 'impressions', 'clicks', 'leads', 'conversions', 'revenue')
        AND ${dimColumn} != ''
      GROUP BY ${dimColumn}
      ORDER BY SUM(CASE WHEN metric_type = 'spend' THEN metric_value END) DESC NULLS LAST
      `,
      [orgId, startDate, endDate]
    );

    return result.rows.map(row => {
      const totals: Record<BaseMetric, number> = {
        spend: parseFloat(row.spend),
        impressions: parseFloat(row.impressions),
        clicks: parseFloat(row.clicks),
        leads: parseFloat(row.leads),
        conversions: parseFloat(row.conversions),
        revenue: parseFloat(row.revenue),
      };

      return {
        dimensions: { [dimension]: row.dimension_value },
        totals,
        derived: calculateDerivedMetricsInMemory(totals),
      };
    });
  };

  return client ? execute(client) : withPgClient(execute);
}

/**
 * Aggregate metrics by channel with time series
 */
export async function aggregateChannelTimeSeries(
  orgId: string,
  period: TimePeriod,
  startDate: string,
  endDate: string,
  client?: PoolClient
): Promise<
  Array<{
    channel: string;
    timeSeries: AggregatedResult[];
  }>
> {
  const execute = async (pgClient: PoolClient) => {
    const dateTrunc = getDateTrunc(period);

    const result = await pgClient.query<{
      channel: string;
      period_date: string;
      spend: string;
      impressions: string;
      clicks: string;
      leads: string;
      conversions: string;
      revenue: string;
    }>(
      `
      SELECT
        channel,
        ${dateTrunc}::text as period_date,
        COALESCE(SUM(CASE WHEN metric_type = 'spend' THEN metric_value END), 0)::text as spend,
        COALESCE(SUM(CASE WHEN metric_type = 'impressions' THEN metric_value END), 0)::text as impressions,
        COALESCE(SUM(CASE WHEN metric_type = 'clicks' THEN metric_value END), 0)::text as clicks,
        COALESCE(SUM(CASE WHEN metric_type = 'leads' THEN metric_value END), 0)::text as leads,
        COALESCE(SUM(CASE WHEN metric_type = 'conversions' THEN metric_value END), 0)::text as conversions,
        COALESCE(SUM(CASE WHEN metric_type = 'revenue' THEN metric_value END), 0)::text as revenue
      FROM normalized_metrics_unified
      WHERE org_id = $1
        AND date >= $2::date
        AND date <= $3::date
        AND metric_type IN ('spend', 'impressions', 'clicks', 'leads', 'conversions', 'revenue')
        AND channel != ''
      GROUP BY channel, ${dateTrunc}
      ORDER BY channel, ${dateTrunc}
      `,
      [orgId, startDate, endDate]
    );

    // Group by channel
    const channelMap = new Map<string, AggregatedResult[]>();

    for (const row of result.rows) {
      if (!channelMap.has(row.channel)) {
        channelMap.set(row.channel, []);
      }

      const totals: Record<BaseMetric, number> = {
        spend: parseFloat(row.spend),
        impressions: parseFloat(row.impressions),
        clicks: parseFloat(row.clicks),
        leads: parseFloat(row.leads),
        conversions: parseFloat(row.conversions),
        revenue: parseFloat(row.revenue),
      };

      channelMap.get(row.channel)!.push({
        dimensions: { date: row.period_date, channel: row.channel },
        totals,
        derived: calculateDerivedMetricsInMemory(totals),
      });
    }

    return Array.from(channelMap.entries()).map(([channel, timeSeries]) => ({
      channel,
      timeSeries,
    }));
  };

  return client ? execute(client) : withPgClient(execute);
}

/**
 * Get geo-level aggregation for map visualization
 */
export async function aggregateByGeo(
  orgId: string,
  geoLevel: "country" | "state" | "city" | "zip",
  startDate: string,
  endDate: string,
  client?: PoolClient
): Promise<
  Array<{
    geoCode: string;
    metrics: Record<BaseMetric, number>;
    derived: Record<string, number | null>;
  }>
> {
  const execute = async (pgClient: PoolClient) => {
    // Determine geo code pattern based on level
    const geoPattern =
      geoLevel === "country"
        ? "^[A-Z]{2}$"
        : geoLevel === "state"
          ? "^[A-Z]{2}-[A-Z0-9]{1,3}$"
          : geoLevel === "zip"
            ? "^\\d{5}"
            : ".*";

    const result = await pgClient.query<{
      geo_code: string;
      spend: string;
      impressions: string;
      clicks: string;
      leads: string;
      conversions: string;
      revenue: string;
    }>(
      `
      SELECT
        geo_code,
        COALESCE(SUM(CASE WHEN metric_type = 'spend' THEN metric_value END), 0)::text as spend,
        COALESCE(SUM(CASE WHEN metric_type = 'impressions' THEN metric_value END), 0)::text as impressions,
        COALESCE(SUM(CASE WHEN metric_type = 'clicks' THEN metric_value END), 0)::text as clicks,
        COALESCE(SUM(CASE WHEN metric_type = 'leads' THEN metric_value END), 0)::text as leads,
        COALESCE(SUM(CASE WHEN metric_type = 'conversions' THEN metric_value END), 0)::text as conversions,
        COALESCE(SUM(CASE WHEN metric_type = 'revenue' THEN metric_value END), 0)::text as revenue
      FROM normalized_metrics_unified
      WHERE org_id = $1
        AND date >= $2::date
        AND date <= $3::date
        AND metric_type IN ('spend', 'impressions', 'clicks', 'leads', 'conversions', 'revenue')
        AND geo_code != ''
        AND geo_code ~ $4
      GROUP BY geo_code
      ORDER BY SUM(CASE WHEN metric_type = 'spend' THEN metric_value END) DESC NULLS LAST
      `,
      [orgId, startDate, endDate, geoPattern]
    );

    return result.rows.map(row => {
      const metrics: Record<BaseMetric, number> = {
        spend: parseFloat(row.spend),
        impressions: parseFloat(row.impressions),
        clicks: parseFloat(row.clicks),
        leads: parseFloat(row.leads),
        conversions: parseFloat(row.conversions),
        revenue: parseFloat(row.revenue),
      };

      return {
        geoCode: row.geo_code,
        metrics,
        derived: calculateDerivedMetricsInMemory(metrics),
      };
    });
  };

  return client ? execute(client) : withPgClient(execute);
}

/**
 * Get total metrics for an org in a date range
 */
export async function getOrgTotals(
  orgId: string,
  startDate: string,
  endDate: string,
  client?: PoolClient
): Promise<{
  totals: Record<BaseMetric, number>;
  derived: Record<string, number | null>;
  dayCount: number;
}> {
  const execute = async (pgClient: PoolClient) => {
    const result = await pgClient.query<{
      spend: string;
      impressions: string;
      clicks: string;
      leads: string;
      conversions: string;
      revenue: string;
      day_count: string;
    }>(
      `
      SELECT
        COALESCE(SUM(CASE WHEN metric_type = 'spend' THEN metric_value END), 0)::text as spend,
        COALESCE(SUM(CASE WHEN metric_type = 'impressions' THEN metric_value END), 0)::text as impressions,
        COALESCE(SUM(CASE WHEN metric_type = 'clicks' THEN metric_value END), 0)::text as clicks,
        COALESCE(SUM(CASE WHEN metric_type = 'leads' THEN metric_value END), 0)::text as leads,
        COALESCE(SUM(CASE WHEN metric_type = 'conversions' THEN metric_value END), 0)::text as conversions,
        COALESCE(SUM(CASE WHEN metric_type = 'revenue' THEN metric_value END), 0)::text as revenue,
        COUNT(DISTINCT date)::text as day_count
      FROM normalized_metrics_unified
      WHERE org_id = $1
        AND date >= $2::date
        AND date <= $3::date
        AND metric_type IN ('spend', 'impressions', 'clicks', 'leads', 'conversions', 'revenue')
      `,
      [orgId, startDate, endDate]
    );

    const row = result.rows[0];
    const totals: Record<BaseMetric, number> = {
      spend: parseFloat(row?.spend ?? "0"),
      impressions: parseFloat(row?.impressions ?? "0"),
      clicks: parseFloat(row?.clicks ?? "0"),
      leads: parseFloat(row?.leads ?? "0"),
      conversions: parseFloat(row?.conversions ?? "0"),
      revenue: parseFloat(row?.revenue ?? "0"),
    };

    return {
      totals,
      derived: calculateDerivedMetricsInMemory(totals),
      dayCount: parseInt(row?.day_count ?? "0", 10),
    };
  };

  return client ? execute(client) : withPgClient(execute);
}

/**
 * Compare metrics between two periods
 */
export async function comparePeriods(
  orgId: string,
  currentStart: string,
  currentEnd: string,
  previousStart: string,
  previousEnd: string,
  client?: PoolClient
): Promise<{
  current: {
    totals: Record<BaseMetric, number>;
    derived: Record<string, number | null>;
  };
  previous: {
    totals: Record<BaseMetric, number>;
    derived: Record<string, number | null>;
  };
  changes: Record<string, { absolute: number; percent: number | null }>;
}> {
  const execute = async (pgClient: PoolClient) => {
    const [current, previous] = await Promise.all([
      getOrgTotals(orgId, currentStart, currentEnd, pgClient),
      getOrgTotals(orgId, previousStart, previousEnd, pgClient),
    ]);

    const changes: Record<
      string,
      { absolute: number; percent: number | null }
    > = {};

    // Calculate changes for base metrics
    for (const metric of BASE_METRICS) {
      const curr = current.totals[metric];
      const prev = previous.totals[metric];
      const absolute = curr - prev;
      const percent = prev !== 0 ? ((curr - prev) / prev) * 100 : null;
      changes[metric] = { absolute, percent };
    }

    // Calculate changes for derived metrics
    for (const metric of DERIVED_METRICS) {
      const curr = current.derived[metric.name];
      const prev = previous.derived[metric.name];
      if (curr !== null && prev !== null) {
        const absolute = curr - prev;
        const percent = prev !== 0 ? ((curr - prev) / prev) * 100 : null;
        changes[metric.name] = { absolute, percent };
      }
    }

    return {
      current: { totals: current.totals, derived: current.derived },
      previous: { totals: previous.totals, derived: previous.derived },
      changes,
    };
  };

  return client ? execute(client) : withPgClient(execute);
}
