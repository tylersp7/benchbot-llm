/**
 * Detailed Forecast API
 *
 * GET /api/data/detailed-forecast?metric=revenue
 *
 * Returns forecast data with confidence intervals using the forecasting-v2 engine.
 * Supports multiple metrics: revenue, conversions, clicks, spend
 */
import { NextApiRequest, NextApiResponse } from "next";
import { authenticateApiRequest } from "@/lib/server/auth";
import { withPgClient } from "@/lib/server/db";
import {
  runForecastV2,
  type HistoricalPoint,
} from "@/lib/server/forecasting-v2";
import { createLogger } from "@/lib/logger";

const logger = createLogger("detailed-forecast-api");

interface ForecastDataPoint {
  date: string;
  actual?: number;
  forecast: number;
  lower_ci: number;
  upper_ci: number;
}

interface DetailedForecastData {
  metric: string;
  projectionPeriod: string;
  confidenceLevel: string;
  trendDirection: "up" | "down" | "stable";
  modelUsed: string;
  rationale: string;
  assumptions: string[];
  chartData: ForecastDataPoint[];
  externalSignals?: {
    applied: boolean;
    factor: number;
    sources: string[];
  };
}

// Valid metrics that can be forecasted
const VALID_METRICS = [
  "revenue",
  "conversions",
  "clicks",
  "spend",
  "impressions",
] as const;
type ForecastMetric = (typeof VALID_METRICS)[number];

const METRIC_COLUMN_MAP: Record<ForecastMetric, string> = {
  revenue: "revenue",
  conversions: "conversions",
  clicks: "clicks",
  spend: "spend",
  impressions: "impressions",
};

const handler = async (req: NextApiRequest, res: NextApiResponse) => {
  if (req.method !== "GET") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  try {
    const { orgId } = await authenticateApiRequest(req);

    // Parse query parameters
    const metricParam =
      (req.query.metric as string)?.toLowerCase() || "revenue";
    const horizonDays = parseInt(req.query.horizon as string) || 14;

    if (!VALID_METRICS.includes(metricParam as ForecastMetric)) {
      return res.status(400).json({
        ok: false,
        error: `Invalid metric. Valid options: ${VALID_METRICS.join(", ")}`,
      });
    }

    const metric = metricParam as ForecastMetric;
    const column = METRIC_COLUMN_MAP[metric];

    // Query historical data (last 60 days for forecasting)
    const historicalData = await withPgClient(async client => {
      const result = await client.query<{
        date: string;
        value: string;
      }>(
        `SELECT
           day::date AS date,
           COALESCE(SUM(${column}), 0) AS value
         FROM normalized_metrics_unified
         WHERE org_id = $1
           AND day >= CURRENT_DATE - INTERVAL '60 days'
         GROUP BY day
         ORDER BY day ASC`,
        [orgId]
      );
      return result.rows;
    });

    // Fetch org industry for forecast optimization
    const industryResult = await withPgClient(async client => {
      const result = await client.query<{ industry: string | null }>(
        `SELECT industry FROM user_onboarding_answers
         WHERE org_id = $1
         ORDER BY created_at DESC LIMIT 1`,
        [orgId]
      );
      return result.rows[0]?.industry ?? undefined;
    });

    // Transform to HistoricalPoint format
    const series: HistoricalPoint[] = historicalData.map(row => ({
      date: row.date,
      value: Number(row.value) || 0,
    }));

    // Handle no data case
    if (series.length === 0) {
      return res.status(200).json({
        ok: true,
        data: {
          metric: metric.charAt(0).toUpperCase() + metric.slice(1),
          projectionPeriod: `Next ${horizonDays} Days`,
          confidenceLevel: "N/A",
          trendDirection: "stable",
          modelUsed: "none",
          rationale: "No historical data available for forecasting.",
          assumptions: [],
          chartData: [],
        },
      });
    }

    // Run forecast
    const forecastResult = await runForecastV2(
      orgId,
      metric,
      series,
      "pro", // Use pro mode for full detail
      horizonDays,
      industryResult
    );

    // Build chart data combining historical actuals with forecast
    const chartData: ForecastDataPoint[] = [];

    // Add recent historical data (last 14 days or available)
    const recentHistory = series.slice(-14);
    for (const point of recentHistory) {
      chartData.push({
        date: point.date,
        actual: point.value,
        forecast: point.value, // Historical points have forecast = actual
        lower_ci: point.value,
        upper_ci: point.value,
      });
    }

    // Add forecast points
    for (const point of forecastResult.points) {
      chartData.push({
        date: point.date,
        forecast: point.forecast,
        lower_ci: point.lower,
        upper_ci: point.upper,
      });
    }

    // Determine trend direction
    const lastActual = series[series.length - 1]?.value || 0;
    const lastForecast =
      forecastResult.points[forecastResult.points.length - 1]?.forecast || 0;
    const changePercent =
      lastActual > 0 ? ((lastForecast - lastActual) / lastActual) * 100 : 0;

    let trendDirection: "up" | "down" | "stable" = "stable";
    if (changePercent > 5) trendDirection = "up";
    else if (changePercent < -5) trendDirection = "down";

    // Build assumptions from explainability
    const assumptions: string[] = [];
    if (forecastResult.explainability.fallbackUsed) {
      assumptions.push(
        "Limited historical data - using conservative estimates."
      );
    }
    assumptions.push(
      `Based on ${forecastResult.explainability.historyDays} days of historical data.`
    );
    if (forecastResult.explainability.volatility > 0.3) {
      assumptions.push(
        "High volatility detected - wider confidence intervals applied."
      );
    }
    if (forecastResult.explainability.externalSignals?.signals.length) {
      const signals = forecastResult.explainability.externalSignals.signals
        .map(s => s.source)
        .filter((v, i, a) => a.indexOf(v) === i);
      assumptions.push(`External signals considered: ${signals.join(", ")}.`);
    }

    const responseData: DetailedForecastData = {
      metric: metric.charAt(0).toUpperCase() + metric.slice(1),
      projectionPeriod: `Next ${horizonDays} Days`,
      confidenceLevel: `${Math.round(forecastResult.confidence * 100)}%`,
      trendDirection,
      modelUsed: forecastResult.modelUsed,
      rationale: forecastResult.explainability.rationale,
      assumptions,
      chartData,
      externalSignals: forecastResult.explainability.externalSignals
        ? {
            applied: forecastResult.explainability.externalSignals.factor !== 1,
            factor: forecastResult.explainability.externalSignals.factor,
            sources: forecastResult.explainability.externalSignals.signals.map(
              s => s.source
            ),
          }
        : undefined,
    };

    logger.info("Detailed forecast returned", {
      context: {
        orgId,
        metric,
        horizonDays,
        confidence: forecastResult.confidence,
        modelUsed: forecastResult.modelUsed,
        historyDays: forecastResult.explainability.historyDays,
      },
    });

    res.status(200).json({ ok: true, data: responseData });
  } catch (error) {
    logger.error(
      "Error generating detailed forecast:",
      error instanceof Error ? error : undefined
    );
    const message =
      error instanceof Error ? error.message : "An unexpected error occurred";
    res.status(500).json({ ok: false, error: message });
  }
};

export default handler;
