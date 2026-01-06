/**
 * Geo-Enriched Insights API
 *
 * GET /api/dashboard/geo-insights
 *
 * Returns geographic performance data enriched with economic signals
 * (BLS unemployment, Census retail, FRED consumer confidence).
 *
 * @see docs/ENHANCEMENT_ROADMAP.md - Enhancement #4
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { authenticateApiRequest } from "@/lib/server/auth";
import { withPgClient } from "@/lib/server/db";
import { createLogger, toError } from "@/lib/logger";
import {
  enrichGeoMetrics,
  getEnrichmentSummary,
  type EnrichedGeoMetric,
} from "@/lib/server/geo-signal-enrichment";
import type { GeoMetric, GeoLevel } from "@/lib/server/geo-recommendations";
import type { ExternalSignal } from "@/lib/external/types";

interface GeoInsightsResponse {
  ok: boolean;
  data?: {
    regions: EnrichedGeoMetric[];
    summary: {
      regionsWithSignals: number;
      totalRegions: number;
      dominantTrend: "improving" | "stable" | "declining";
      keyInsight: string;
    };
    topInsights: GeoInsight[];
    _meta?: {
      hasGeoData: boolean;
      hasExternalSignals: boolean;
      noSignalsMessage?: string | null;
      signalCount?: number;
    };
  };
  error?: string;
}

interface GeoInsight {
  region: string;
  type: "opportunity" | "risk" | "divergence";
  headline: string;
  detail: string;
  confidence: number;
}

const logger = createLogger();

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<GeoInsightsResponse>
) {
  if (req.method !== "GET") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  logger.setContext("route", "api/dashboard/geo-insights");

  try {
    const { orgId } = await authenticateApiRequest(req);

    // Fetch geo metrics and external signals in parallel
    const [geoMetrics, externalSignals] = await Promise.all([
      fetchGeoMetrics(orgId),
      fetchExternalSignals(orgId),
    ]);

    if (geoMetrics.length === 0) {
      return res.status(200).json({
        ok: true,
        data: {
          regions: [],
          summary: {
            regionsWithSignals: 0,
            totalRegions: 0,
            dominantTrend: "stable",
            keyInsight:
              "No geographic data available yet. Upload data with location information to see regional insights.",
          },
          topInsights: [],
          _meta: {
            hasGeoData: false,
            hasExternalSignals: externalSignals.length > 0,
          },
        },
      });
    }

    // Enrich geo metrics with economic signals
    const enrichedMetrics = enrichGeoMetrics(
      geoMetrics,
      externalSignals,
      "state"
    );

    // If no external signals, provide guidance
    const noSignalsMessage =
      externalSignals.length === 0
        ? "External economic signals not yet available. Regional performance data shown without BLS/Census/FRED context."
        : null;

    // Get summary
    const summary = getEnrichmentSummary(enrichedMetrics);

    // Generate top insights
    const topInsights = generateTopInsights(enrichedMetrics);

    // Add caching headers for performance (60s cache, 5min stale-while-revalidate)
    res.setHeader("Cache-Control", "s-maxage=60, stale-while-revalidate=300");

    return res.status(200).json({
      ok: true,
      data: {
        regions: enrichedMetrics,
        summary: noSignalsMessage
          ? { ...summary, keyInsight: noSignalsMessage }
          : summary,
        topInsights,
        _meta: {
          hasGeoData: true,
          hasExternalSignals: externalSignals.length > 0,
          signalCount: externalSignals.length,
        },
      },
    });
  } catch (err) {
    const authError = err as { status?: number; message?: string };
    if (authError.status && authError.message) {
      return res
        .status(authError.status)
        .json({ ok: false, error: authError.message });
    }

    const error = toError(err);
    logger.error("Error fetching geo insights:", error);
    return res.status(500).json({ ok: false, error: error.message });
  }
}

/**
 * Fetch geo metrics from the database
 */
async function fetchGeoMetrics(orgId: string): Promise<GeoMetric[]> {
  return withPgClient(async client => {
    // Try to fetch from geo_metrics table
    try {
      const result = await client.query(
        `SELECT
          geo_code as "geoCode",
          geo_code as "geoName",
          geo_level as "geoType",
          COALESCE(SUM(CASE WHEN metric_type = 'spend' THEN metric_value END), 0) as spend,
          COALESCE(SUM(CASE WHEN metric_type = 'clicks' THEN metric_value END), 0) as clicks,
          COALESCE(SUM(CASE WHEN metric_type = 'conversions' THEN metric_value END), 0) as conversions,
          COALESCE(SUM(CASE WHEN metric_type = 'revenue' THEN metric_value END), 0) as revenue,
          COUNT(*) as "dataPoints"
        FROM geo_metrics
        WHERE org_id = $1
          AND geo_level IN ('state', 'national')
          AND date >= CURRENT_DATE - INTERVAL '30 days'
        GROUP BY geo_code, geo_level
        ORDER BY spend DESC
        LIMIT 50`,
        [orgId]
      );

      if (result.rows.length > 0) {
        return result.rows.map(row => {
          const spend = Number(row.spend) || 0;
          const clicks = Number(row.clicks) || 0;
          const conversions = Number(row.conversions) || 0;
          const revenue = Number(row.revenue) || 0;
          const roi =
            spend > 0 && revenue > 0
              ? ((revenue - spend) / spend) * 100
              : undefined;

          return {
            geoCode: row.geoCode,
            geoName: row.geoName,
            geoType: row.geoType as GeoLevel,
            spend,
            clicks,
            conversions,
            roi,
            conversionRate:
              clicks > 0 ? (conversions / clicks) * 100 : undefined,
            dataPoints: Number(row.dataPoints) || 0,
            trend: undefined,
            trendPercent: undefined,
          };
        });
      }
    } catch (error) {
      const err = error as { code?: string };
      if (err.code !== "42P01") {
        throw error;
      }
    }

    // Fallback: aggregate from normalized_metrics_unified if geo_metrics is empty
    const fallbackResult = await client.query(
      `SELECT
        COALESCE(geo_code, 'US') as "geoCode",
        COALESCE(geo_code, 'National') as "geoName",
        'state' as "geoType",
        COALESCE(SUM(CASE WHEN metric_type = 'spend' THEN metric_value END), 0) as spend,
        COALESCE(SUM(CASE WHEN metric_type = 'clicks' THEN metric_value END), 0) as clicks,
        COALESCE(SUM(CASE WHEN metric_type = 'conversions' THEN metric_value END), 0) as conversions,
        COALESCE(SUM(CASE WHEN metric_type = 'revenue' THEN metric_value END), 0) as revenue,
        COUNT(*) as "dataPoints"
      FROM normalized_metrics_unified
      WHERE org_id = $1
        AND date >= CURRENT_DATE - INTERVAL '30 days'
      GROUP BY COALESCE(geo_code, 'US'), COALESCE(geo_code, 'National')
      HAVING COALESCE(SUM(CASE WHEN metric_type = 'spend' THEN metric_value END), 0) > 0
      ORDER BY spend DESC
      LIMIT 50`,
      [orgId]
    );

    return fallbackResult.rows.map(row => ({
      geoCode: row.geoCode,
      geoName: row.geoName,
      geoType: "state" as GeoLevel,
      spend: Number(row.spend) || 0,
      clicks: Number(row.clicks) || 0,
      conversions: Number(row.conversions) || 0,
      roi:
        Number(row.spend) > 0
          ? ((Number(row.revenue) || 0) - Number(row.spend)) /
            Number(row.spend) *
            100
          : 0,
      conversionRate:
        Number(row.clicks) > 0
          ? (Number(row.conversions) / Number(row.clicks)) * 100
          : 0,
      dataPoints: Number(row.dataPoints) || 0,
      trend: undefined,
      trendPercent: undefined,
    }));
  });
}

/**
 * Fetch external signals from the database
 */
async function fetchExternalSignals(orgId: string): Promise<ExternalSignal[]> {
  return withPgClient(async client => {
    const result = await client.query(
      `SELECT
        signal_type as source,
        category as metric,
        region as label,
        signal_value as value,
        signal_date as ts,
        signal_metadata_json as raw
      FROM external_signals
      WHERE (org_id = $1 OR org_id = 'system')
        AND signal_date >= NOW() - INTERVAL '30 days'
      ORDER BY signal_date DESC
      LIMIT 100`,
      [orgId]
    );

    return result.rows.map(row => ({
      source: mapSignalTypeToSource(row.source),
      metric: mapCategoryToMetric(row.metric),
      label: row.label || "",
      value: row.value,
      ts: row.ts,
      raw: typeof row.raw === "string" ? JSON.parse(row.raw) : row.raw,
    }));
  });
}

/**
 * Map database signal types to ExternalSignal source types
 */
function mapSignalTypeToSource(type: string): ExternalSignal["source"] {
  const mapping: Record<string, ExternalSignal["source"]> = {
    bls: "bls",
    census: "census",
    fred: "fred",
    google_trends: "gtrends",
    seasonality: "calendar",
  };
  return mapping[type] || "internal";
}

/**
 * Map database categories to SignalMetric types
 */
function mapCategoryToMetric(category: string): ExternalSignal["metric"] {
  const mapping: Record<string, ExternalSignal["metric"]> = {
    unemployment: "unemployment_rate",
    unemployment_rate: "unemployment_rate",
    retail: "retail_sales",
    retail_sales: "retail_sales",
    consumer_confidence: "consumer_confidence",
    consumer_sentiment: "consumer_sentiment",
    demand: "demand_index",
  };
  return mapping[category] || "demand_index";
}

/**
 * Generate top actionable insights from enriched metrics
 */
function generateTopInsights(
  enrichedMetrics: EnrichedGeoMetric[]
): GeoInsight[] {
  const insights: GeoInsight[] = [];

  for (const metric of enrichedMetrics) {
    const context = metric.economicContext;
    const signals = metric.economicSignals;

    if (signals.length === 0) continue;

    // Look for divergence opportunities
    const perfTrend = metric.trend;
    const econStrong = context.overall === "strong";
    const econWeak = context.overall === "weak";

    // Performance down but economy strong = targeting/creative issue
    if (perfTrend === "down" && econStrong) {
      insights.push({
        region: metric.geoName,
        type: "divergence",
        headline: `${metric.geoName}: Performance diverging from strong economy`,
        detail: `Conversions trending down despite ${context.summary}. This suggests targeting or creative issues rather than market weakness.`,
        confidence: 0.75,
      });
    }

    // Performance up in weak economy = competitive advantage
    if (perfTrend === "up" && econWeak) {
      insights.push({
        region: metric.geoName,
        type: "opportunity",
        headline: `${metric.geoName}: Outperforming despite headwinds`,
        detail: `Strong performance while ${context.summary.toLowerCase()} Consider increasing spend to capture market share.`,
        confidence: 0.8,
      });
    }

    // Economy improving = opportunity
    if (context.overall === "strong" && metric.spend > 0) {
      const unemploymentSignal = signals.find(s => s.type === "unemployment");
      if (unemploymentSignal?.trend === "improving") {
        insights.push({
          region: metric.geoName,
          type: "opportunity",
          headline: `${metric.geoName}: Economic tailwinds detected`,
          detail: `Unemployment improving (${unemploymentSignal.value.toFixed(1)}%). Good conditions for scaling.`,
          confidence: 0.7,
        });
      }
    }

    // Economy declining = risk
    if (context.overall === "weak") {
      insights.push({
        region: metric.geoName,
        type: "risk",
        headline: `${metric.geoName}: Economic headwinds`,
        detail:
          context.summary +
          " " +
          (context.implications[0] || "Consider efficiency-focused strategy."),
        confidence: 0.65,
      });
    }
  }

  // Sort by confidence and limit
  return insights.sort((a, b) => b.confidence - a.confidence).slice(0, 5);
}
