/**
 * Derived Metrics Engine
 *
 * Calculates and persists derived metrics (CTR, CVR, CPA, ROAS, CPC, CPM)
 * from base metrics in normalized_metrics_unified.
 *
 * These computed metrics are stored back into the table for efficient querying
 * and to support the attribution and forecasting engines.
 *
 * @module lib/server/derived-metrics
 */

import { withPgClient } from "./db";
import type { PoolClient } from "pg";

/**
 * Derived metric definition with formula and dependencies
 */
export interface DerivedMetricDef {
  /** Metric name (e.g., 'ctr', 'cpa') */
  name: string;
  /** Human-readable label */
  label: string;
  /** Numerator metric */
  numerator: string;
  /** Denominator metric */
  denominator: string;
  /** Multiply result by this factor (e.g., 100 for percentages, 1000 for CPM) */
  multiplier: number;
  /** Format type for display */
  format: "percent" | "currency" | "ratio";
  /** Whether lower is better (for benchmarking) */
  lowerIsBetter: boolean;
}

/**
 * Registry of all derived metrics
 */
export const DERIVED_METRICS: DerivedMetricDef[] = [
  {
    name: "ctr",
    label: "Click-Through Rate",
    numerator: "clicks",
    denominator: "impressions",
    multiplier: 100,
    format: "percent",
    lowerIsBetter: false,
  },
  {
    name: "cvr",
    label: "Conversion Rate",
    numerator: "conversions",
    denominator: "clicks",
    multiplier: 100,
    format: "percent",
    lowerIsBetter: false,
  },
  {
    name: "cpc",
    label: "Cost Per Click",
    numerator: "spend",
    denominator: "clicks",
    multiplier: 1,
    format: "currency",
    lowerIsBetter: true,
  },
  {
    name: "cpa",
    label: "Cost Per Acquisition",
    numerator: "spend",
    denominator: "conversions",
    multiplier: 1,
    format: "currency",
    lowerIsBetter: true,
  },
  {
    name: "cpl",
    label: "Cost Per Lead",
    numerator: "spend",
    denominator: "leads",
    multiplier: 1,
    format: "currency",
    lowerIsBetter: true,
  },
  {
    name: "cpm",
    label: "Cost Per Mille",
    numerator: "spend",
    denominator: "impressions",
    multiplier: 1000,
    format: "currency",
    lowerIsBetter: true,
  },
  {
    name: "roas",
    label: "Return on Ad Spend",
    numerator: "revenue",
    denominator: "spend",
    multiplier: 1,
    format: "ratio",
    lowerIsBetter: false,
  },
  {
    name: "aov",
    label: "Average Order Value",
    numerator: "revenue",
    denominator: "conversions",
    multiplier: 1,
    format: "currency",
    lowerIsBetter: false,
  },
];

/**
 * Get a derived metric definition by name
 */
export function getDerivedMetricDef(
  name: string
): DerivedMetricDef | undefined {
  return DERIVED_METRICS.find(m => m.name === name);
}

/**
 * Calculate a single derived metric value
 */
export function calculateDerivedMetric(
  numeratorValue: number,
  denominatorValue: number,
  multiplier: number
): number | null {
  if (denominatorValue === 0 || !Number.isFinite(denominatorValue)) {
    return null;
  }
  const result = (numeratorValue / denominatorValue) * multiplier;
  return Number.isFinite(result) ? result : null;
}

/**
 * Aggregate base metrics for a dimension group
 */
interface AggregatedMetrics {
  orgId: string;
  date: string;
  channel: string;
  campaign: string;
  adGroup: string;
  geoCode: string;
  device: string;
  platform: string;
  spend: number;
  impressions: number;
  clicks: number;
  leads: number;
  conversions: number;
  revenue: number;
}

/**
 * Calculate all derived metrics for aggregated base metrics
 */
export function calculateAllDerivedMetrics(
  base: AggregatedMetrics
): Array<{ metricType: string; metricValue: number }> {
  const results: Array<{ metricType: string; metricValue: number }> = [];

  for (const metric of DERIVED_METRICS) {
    const numerator = base[
      metric.numerator as keyof AggregatedMetrics
    ] as number;
    const denominator = base[
      metric.denominator as keyof AggregatedMetrics
    ] as number;

    if (numerator === undefined || denominator === undefined) continue;

    const value = calculateDerivedMetric(
      numerator,
      denominator,
      metric.multiplier
    );
    if (value !== null) {
      results.push({ metricType: metric.name, metricValue: value });
    }
  }

  return results;
}

/**
 * Persist derived metrics for an org/date range
 *
 * This function:
 * 1. Aggregates base metrics by dimension group
 * 2. Calculates derived metrics for each group
 * 3. Upserts the results into normalized_metrics_unified
 */
export async function persistDerivedMetrics(
  orgId: string,
  startDate: string,
  endDate: string,
  client?: PoolClient
): Promise<{ calculated: number; inserted: number }> {
  const execute = async (pgClient: PoolClient) => {
    // Aggregate base metrics by dimension group
    const aggregateResult = await pgClient.query<AggregatedMetrics>(
      `
      SELECT
        org_id as "orgId",
        date::text,
        channel,
        campaign,
        ad_group as "adGroup",
        geo_code as "geoCode",
        device,
        platform,
        COALESCE(SUM(CASE WHEN metric_type = 'spend' THEN metric_value END), 0) as spend,
        COALESCE(SUM(CASE WHEN metric_type = 'impressions' THEN metric_value END), 0) as impressions,
        COALESCE(SUM(CASE WHEN metric_type = 'clicks' THEN metric_value END), 0) as clicks,
        COALESCE(SUM(CASE WHEN metric_type = 'leads' THEN metric_value END), 0) as leads,
        COALESCE(SUM(CASE WHEN metric_type = 'conversions' THEN metric_value END), 0) as conversions,
        COALESCE(SUM(CASE WHEN metric_type = 'revenue' THEN metric_value END), 0) as revenue
      FROM normalized_metrics_unified
      WHERE org_id = $1
        AND date >= $2::date
        AND date <= $3::date
        AND metric_type IN ('spend', 'impressions', 'clicks', 'leads', 'conversions', 'revenue')
      GROUP BY org_id, date, channel, campaign, ad_group, geo_code, device, platform
      `,
      [orgId, startDate, endDate]
    );

    if (aggregateResult.rows.length === 0) {
      return { calculated: 0, inserted: 0 };
    }

    // Calculate derived metrics for each group
    const derivedRows: Array<{
      orgId: string;
      date: string;
      channel: string;
      campaign: string;
      adGroup: string;
      geoCode: string;
      device: string;
      platform: string;
      metricType: string;
      metricValue: number;
    }> = [];

    for (const row of aggregateResult.rows) {
      const derived = calculateAllDerivedMetrics(row);
      for (const { metricType, metricValue } of derived) {
        derivedRows.push({
          orgId: row.orgId,
          date: row.date,
          channel: row.channel,
          campaign: row.campaign,
          adGroup: row.adGroup,
          geoCode: row.geoCode,
          device: row.device,
          platform: row.platform,
          metricType,
          metricValue,
        });
      }
    }

    if (derivedRows.length === 0) {
      return { calculated: aggregateResult.rows.length, inserted: 0 };
    }

    // Batch insert derived metrics
    const values: Array<string | number> = [];
    const placeholders = derivedRows
      .map((row, i) => {
        const offset = i * 10;
        values.push(
          row.orgId,
          row.date,
          row.channel,
          row.metricType,
          row.metricValue,
          row.campaign,
          row.adGroup,
          row.geoCode,
          row.device,
          row.platform
        );
        return `($${offset + 1}, $${offset + 2}::date, $${offset + 3}, $${offset + 4}, $${offset + 5}, $${offset + 6}, $${offset + 7}, $${offset + 8}, $${offset + 9}, $${offset + 10})`;
      })
      .join(", ");

    const insertResult = await pgClient.query(
      `
      INSERT INTO normalized_metrics_unified (
        org_id, date, channel, metric_type, metric_value,
        campaign, ad_group, geo_code, device, platform
      )
      VALUES ${placeholders}
      ON CONFLICT (org_id, date, channel, metric_type, campaign, ad_group, geo_code, device, platform, source_provider_id)
      DO UPDATE SET metric_value = EXCLUDED.metric_value
      `,
      values
    );

    return {
      calculated: aggregateResult.rows.length,
      inserted: insertResult.rowCount ?? 0,
    };
  };

  return client ? execute(client) : withPgClient(execute);
}

/**
 * Recalculate derived metrics for recent data (used by cron job)
 */
export async function recalculateDerivedMetricsForOrg(
  orgId: string,
  lookbackDays: number = 30
): Promise<{ calculated: number; inserted: number }> {
  const endDate = new Date().toISOString().slice(0, 10);
  const startDate = new Date(Date.now() - lookbackDays * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  return persistDerivedMetrics(orgId, startDate, endDate);
}

/**
 * Get derived metrics summary for an org
 */
export async function getDerivedMetricsSummary(
  orgId: string,
  startDate: string,
  endDate: string,
  groupBy: "channel" | "campaign" | "date" = "channel"
): Promise<
  Array<{
    dimension: string;
    metrics: Record<string, number | null>;
  }>
> {
  return withPgClient(async client => {
    const groupColumn =
      groupBy === "channel"
        ? "channel"
        : groupBy === "campaign"
          ? "campaign"
          : "date::text";

    const result = await client.query<{
      dimension: string;
      metric_type: string;
      metric_value: string;
    }>(
      `
      SELECT
        ${groupColumn} as dimension,
        metric_type,
        SUM(metric_value)::text as metric_value
      FROM normalized_metrics_unified
      WHERE org_id = $1
        AND date >= $2::date
        AND date <= $3::date
        AND metric_type IN ($4, $5, $6, $7, $8, $9, $10, $11)
      GROUP BY ${groupColumn}, metric_type
      ORDER BY ${groupColumn}
      `,
      [
        orgId,
        startDate,
        endDate,
        "ctr",
        "cvr",
        "cpc",
        "cpa",
        "cpl",
        "cpm",
        "roas",
        "aov",
      ]
    );

    // Group by dimension
    const grouped = new Map<string, Record<string, number | null>>();

    for (const row of result.rows) {
      if (!grouped.has(row.dimension)) {
        grouped.set(row.dimension, {});
      }
      const metrics = grouped.get(row.dimension)!;
      metrics[row.metric_type] = parseFloat(row.metric_value);
    }

    return Array.from(grouped.entries()).map(([dimension, metrics]) => ({
      dimension,
      metrics,
    }));
  });
}

/**
 * Calculate derived metrics in memory (for real-time display)
 */
export function calculateDerivedMetricsInMemory(baseMetrics: {
  spend?: number;
  impressions?: number;
  clicks?: number;
  leads?: number;
  conversions?: number;
  revenue?: number;
}): Record<string, number | null> {
  const result: Record<string, number | null> = {};

  for (const metric of DERIVED_METRICS) {
    const numerator = baseMetrics[metric.numerator as keyof typeof baseMetrics];
    const denominator =
      baseMetrics[metric.denominator as keyof typeof baseMetrics];

    if (numerator === undefined || denominator === undefined) {
      result[metric.name] = null;
      continue;
    }

    result[metric.name] = calculateDerivedMetric(
      numerator,
      denominator,
      metric.multiplier
    );
  }

  return result;
}
