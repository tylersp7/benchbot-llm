/**
 * Predictive Insights API
 *
 * GET /api/dashboard/predictive-insights
 *
 * Returns forward-looking recommendations based on Google Trends,
 * FRED economic data, and seasonal patterns.
 *
 * @see docs/ENHANCEMENT_ROADMAP.md - Enhancement #5
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { authenticateApiRequest } from "@/lib/server/auth";
import { withPgClient } from "@/lib/server/db";
import { createLogger, toError } from "@/lib/logger";
import { cacheGetOrCompute } from "@/lib/redis";
import {
  generatePredictiveRecommendations,
  generatePredictiveOutlookSummary,
  detectSeasonalPatterns,
  type PredictiveRecommendation,
  type ForecastData,
} from "@/lib/server/predictive-recommendations";
import type { ExternalSignal } from "@/lib/external/types";

interface PredictiveInsightsResponse {
  ok: boolean;
  data?: {
    recommendations: PredictiveRecommendation[];
    summary: {
      outlook: string;
      opportunityCount: number;
      riskCount: number;
      preparationCount: number;
      topHorizon: "7d" | "30d" | "90d" | null;
    };
    seasonal: {
      currentPatterns: Array<{
        period: string;
        effect: number;
        category?: string;
      }>;
      nextMajorEvent: string | null;
    };
    _meta?: {
      hasExternalSignals: boolean;
      hasForecasts: boolean;
      externalSignalCount: number;
      forecastCount: number;
    };
  };
  error?: string;
}

const logger = createLogger();

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<PredictiveInsightsResponse>
) {
  if (req.method !== "GET") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  logger.setContext("route", "api/dashboard/predictive-insights");

  try {
    const { orgId } = await authenticateApiRequest(req);

    // Parse query params
    const industry = req.query.industry as string | undefined;
    const limit = Math.min(parseInt(req.query.limit as string) || 5, 10);

    // Use Redis cache for predictive insights (120s TTL - balances freshness with performance)
    const cacheResult = await cacheGetOrCompute(
      orgId,
      "dashboard",
      { endpoint: "predictive-insights", industry: industry || "", limit },
      async () => computePredictiveInsights(orgId, industry, limit),
      { ttl: 120 }
    );

    // Set cache status header for debugging
    res.setHeader("X-Cache", cacheResult.cached ? "HIT" : "MISS");

    // Add CDN caching headers (60s cache, 5min stale-while-revalidate)
    res.setHeader("Cache-Control", "s-maxage=60, stale-while-revalidate=300");

    return res.status(200).json({
      ok: true,
      data: cacheResult.data,
    });
  } catch (err) {
    const authError = err as { status?: number; message?: string };
    if (authError.status && authError.message) {
      return res
        .status(authError.status)
        .json({ ok: false, error: authError.message });
    }

    const error = toError(err);
    logger.error("Error fetching predictive insights:", error);
    return res.status(500).json({ ok: false, error: error.message });
  }
}

/**
 * Compute predictive insights (extracted for caching)
 */
async function computePredictiveInsights(
  orgId: string,
  industry: string | undefined,
  limit: number
): Promise<PredictiveInsightsResponse["data"]> {
  // Fetch external signals and forecasts in parallel
  const [externalSignals, forecasts] = await Promise.all([
    fetchExternalSignals(orgId),
    fetchForecasts(orgId),
  ]);

  // Generate recommendations
  const recommendations = await generatePredictiveRecommendations(
    externalSignals,
    forecasts,
    { industry, minConfidence: 0.5 }
  );

  // Limit recommendations
  const limitedRecommendations = recommendations.slice(0, limit);

  // Generate summary
  const outlook = generatePredictiveOutlookSummary(limitedRecommendations);

  // Count by type
  const opportunityCount = recommendations.filter(
    r => r.type === "opportunity"
  ).length;
  const riskCount = recommendations.filter(r => r.type === "risk").length;
  const preparationCount = recommendations.filter(
    r => r.type === "preparation"
  ).length;

  // Determine top horizon (most immediate action needed)
  const topHorizon =
    limitedRecommendations.length > 0
      ? limitedRecommendations[0].horizon
      : null;

  // Get seasonal patterns
  const seasonalPatterns = detectSeasonalPatterns(new Date(), industry);
  const nextMajorEvent =
    seasonalPatterns.length > 0
      ? seasonalPatterns.sort((a, b) => b.effect - a.effect)[0].period
      : null;

  // Determine data source status for UI guidance
  const hasExternalSignals = externalSignals.length > 0;
  const hasForecasts = forecasts.length > 0;

  // Adjust outlook message if no external data available
  const adjustedOutlook =
    !hasExternalSignals && !hasForecasts
      ? "Limited data available. Connect data sources or upload historical data to enable predictive insights."
      : !hasExternalSignals
        ? "Seasonal patterns detected. Enable external signals (Google Trends, FRED) for richer predictions."
        : outlook;

  return {
    recommendations: limitedRecommendations,
    summary: {
      outlook: adjustedOutlook,
      opportunityCount,
      riskCount,
      preparationCount,
      topHorizon,
    },
    seasonal: {
      currentPatterns: seasonalPatterns.map(p => ({
        period: p.period,
        effect: p.effect,
        category: p.category,
      })),
      nextMajorEvent,
    },
    _meta: {
      hasExternalSignals,
      hasForecasts,
      externalSignalCount: externalSignals.length,
      forecastCount: forecasts.length,
    },
  };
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
        NULL::numeric as "changeWk",
        NULL::numeric as "changeYr",
        signal_date as ts,
        signal_metadata_json as raw
      FROM external_signals
      WHERE (org_id = $1 OR org_id = 'system')
        AND signal_date >= NOW() - INTERVAL '30 days'
      ORDER BY signal_date DESC
      LIMIT 200`,
      [orgId]
    );

    return result.rows.map(row => ({
      source: mapSignalTypeToSource(row.source),
      metric: mapCategoryToMetric(row.metric),
      label: row.label || "",
      value: row.value,
      changeWk: row.changeWk,
      changeYr: row.changeYr,
      ts: row.ts,
      raw: typeof row.raw === "string" ? JSON.parse(row.raw) : row.raw,
    }));
  });
}

/**
 * Fetch forecast data from the database
 */
async function fetchForecasts(orgId: string): Promise<ForecastData[]> {
  return withPgClient(async client => {
    // Try to fetch from forecasts table if it exists
    try {
      const result = await client.query(
        `SELECT
          metric,
          forecast_values as values,
          trend,
          trend_magnitude as "trendMagnitude",
          confidence
        FROM metric_forecasts
        WHERE org_id = $1
          AND created_at >= NOW() - INTERVAL '7 days'
        ORDER BY created_at DESC
        LIMIT 10`,
        [orgId]
      );

      if (result.rows.length > 0) {
        return result.rows.map(row => ({
          metric: row.metric,
          values:
            typeof row.values === "string"
              ? JSON.parse(row.values)
              : row.values,
          trend: row.trend as ForecastData["trend"],
          trendMagnitude: row.trendMagnitude,
          confidence: row.confidence,
        }));
      }
    } catch (error) {
      const err = error as { code?: string };
      if (err.code !== "42P01") {
        throw error;
      }
    }

    // Fallback: generate simple forecasts from historical data
    const historicalResult = await client.query(
      `SELECT
        'conversions' as metric,
        AVG(metric_value) as avg_value,
        STDDEV(metric_value) as stddev_value,
        REGR_SLOPE(metric_value, EXTRACT(EPOCH FROM date)) as slope
      FROM normalized_metrics_unified
      WHERE org_id = $1
        AND metric_type = 'conversions'
        AND date >= NOW() - INTERVAL '30 days'
      HAVING COUNT(*) >= 7`,
      [orgId]
    );

    if (historicalResult.rows.length === 0) {
      return [];
    }

    const row = historicalResult.rows[0];
    const slope = row.slope || 0;
    const trend: ForecastData["trend"] =
      slope > 0.00001
        ? "increasing"
        : slope < -0.00001
          ? "declining"
          : "stable";

    return [
      {
        metric: "Conversions",
        values: [], // Simplified - actual forecasts would populate this
        trend,
        trendMagnitude: Math.abs(slope * 86400 * 30), // Extrapolate 30 days
        confidence: row.stddev_value
          ? Math.max(0.3, 1 - row.stddev_value / row.avg_value)
          : 0.5,
      },
    ];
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
    gtrends: "gtrends",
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
    demand_index: "demand_index",
    category_interest: "category_interest",
    gdp: "gdp_growth",
    gdp_growth: "gdp_growth",
  };
  return mapping[category] || "demand_index";
}
