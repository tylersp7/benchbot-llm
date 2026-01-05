/**
 * PlatformForecaster - Per-platform forecasting service
 *
 * Extends the existing forecasting-v2.ts patterns to support per-platform forecasts.
 * Enables cross-platform comparison by running forecasts with platform dimension.
 *
 * @see specs/FunnelLift_Forecasting_Recommendation_Enhancements_FLA_Spec.md
 */

import { randomUUID } from "crypto";
import { addDays, format, subDays, differenceInCalendarDays } from "date-fns";
import { withPgClient } from "@/lib/server/db";
import type {
  Platform,
  ForecastMetric,
  PlatformForecastInput,
  PlatformForecastOutput,
  ForecastExplainability,
  PlatformForecastRunRow,
} from "@/types/platform-forecast";
import { createPlatformAccuracySample } from "./platform-forecast-accuracy";

type HistoricalPoint = { date: string; value: number };
type ModelChoice =
  | "holt_winters"
  | "arima_auto"
  | "regression"
  | "ses"
  | "naive";

const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);

const computeVolatility = (values: number[]): number => {
  if (values.length < 2) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance =
    values.reduce((sum, v) => sum + (v - mean) * (v - mean), 0) /
    (values.length - 1);
  const stddev = Math.sqrt(Math.max(variance, 0));
  return mean !== 0 ? Math.abs(stddev / mean) : 0;
};

const selectModel = (len: number, volatility: number): ModelChoice => {
  if (len < 5) return "naive";
  if (len < 14) return "ses";
  if (volatility > 0.6) return "holt_winters";
  if (volatility > 0.3) return "arima_auto";
  return "regression";
};

/**
 * Simple exponential smoothing forecast
 */
const simpleSmoothForecast = (
  series: HistoricalPoint[],
  horizonDays: number,
  alpha = 0.4
): {
  points: Array<{ date: string; p10: number; p50: number; p90: number }>;
  residuals: number[];
} => {
  const values = series.map(p => p.value);
  if (!values.length) return { points: [], residuals: [] };

  let smooth = values[0];
  const residuals: number[] = [];

  for (const v of values) {
    residuals.push(v - smooth);
    smooth = alpha * v + (1 - alpha) * smooth;
  }

  const lastResidual = residuals[residuals.length - 1] ?? 0;
  const base = smooth + lastResidual * 0.2;
  const spread = Math.max(Math.abs(base) * 0.12, 1);

  const points: Array<{ date: string; p10: number; p50: number; p90: number }> =
    [];
  const lastDate =
    series.length > 0 ? new Date(series[series.length - 1].date) : new Date();

  for (let i = 1; i <= horizonDays; i += 1) {
    const targetDate = addDays(lastDate, i);
    const date = format(targetDate, "yyyy-MM-dd");
    const decay = clamp(1 - i * 0.02, 0.75, 1);
    const p50 = base * decay;
    points.push({
      date,
      p10: p50 - spread * 1.5,
      p50,
      p90: p50 + spread * 1.5,
    });
  }

  return { points, residuals };
};

/**
 * Naive last-value forecast (fallback for very short series)
 */
const naiveForecast = (
  series: HistoricalPoint[],
  horizonDays: number
): {
  points: Array<{ date: string; p10: number; p50: number; p90: number }>;
  residuals: number[];
} => {
  const values = series
    .map(point => point.value)
    .filter(v => Number.isFinite(v));
  const avg =
    values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : 0;
  const fallback = values[values.length - 1] ?? avg;
  const p50 = Number.isFinite(avg) && avg > 0 ? avg : fallback;
  const spread = Math.max(Math.abs(p50) * 0.15, 1);

  const points: Array<{ date: string; p10: number; p50: number; p90: number }> =
    [];
  const lastDate =
    series.length > 0 ? new Date(series[series.length - 1].date) : new Date();

  for (let i = 1; i <= horizonDays; i += 1) {
    const targetDate = addDays(lastDate, i);
    const date = format(targetDate, "yyyy-MM-dd");
    points.push({
      date,
      p10: p50 - spread * 1.5,
      p50,
      p90: p50 + spread * 1.5,
    });
  }

  return { points, residuals: [] };
};

/**
 * Query platform-specific metric time series from normalized_metrics_unified
 */
export async function queryPlatformMetricSeries(
  orgId: string,
  platform: Platform,
  metric: ForecastMetric,
  dateRange: { start: string; end: string }
): Promise<HistoricalPoint[]> {
  return withPgClient(async client => {
    // Map platform names to channel values in normalized_metrics_unified
    const platformToChannel: Record<Platform, string> = {
      google_ads: "google_ads",
      meta_ads: "meta",
      linkedin_ads: "linkedin_ads",
      tiktok_ads: "tiktok_ads",
      microsoft_ads: "microsoft_ads",
      amazon_ads: "amazon_ads",
      pinterest_ads: "pinterest_ads",
      snapchat_ads: "snapchat_ads",
      reddit_ads: "reddit_ads",
    };

    // Map forecast metric to database metric_type
    const metricToDbType: Record<ForecastMetric, string> = {
      spend: "spend",
      conversions: "conversions",
      roas: "roas",
      cpa: "cpa",
      ctr: "ctr",
      cpc: "cpc",
    };

    const channel = platformToChannel[platform];
    const metricType = metricToDbType[metric];

    const result = await client.query(
      `SELECT date::text, metric_value as value
       FROM normalized_metrics_unified
       WHERE org_id = $1
         AND (channel = $2 OR platform = $2)
         AND metric_type = $3
         AND date >= $4::date
         AND date <= $5::date
       ORDER BY date ASC`,
      [orgId, channel, metricType, dateRange.start, dateRange.end]
    );

    return result.rows.map((row: { date: string; value: number }) => ({
      date: row.date,
      value: Number(row.value) || 0,
    }));
  });
}

/**
 * Batch query for multiple platforms and metrics - reduces N+1 queries
 *
 * Instead of querying for each platform/metric combination separately,
 * this function fetches all data in a single query and groups results.
 */
export async function queryBatchPlatformMetrics(
  orgId: string,
  platforms: Platform[],
  metrics: ForecastMetric[],
  dateRange: { start: string; end: string }
): Promise<Map<string, HistoricalPoint[]>> {
  if (platforms.length === 0 || metrics.length === 0) {
    return new Map();
  }

  return withPgClient(async client => {
    const platformToChannel: Record<Platform, string> = {
      google_ads: "google_ads",
      meta_ads: "meta",
      linkedin_ads: "linkedin_ads",
      tiktok_ads: "tiktok_ads",
      microsoft_ads: "microsoft_ads",
      amazon_ads: "amazon_ads",
      pinterest_ads: "pinterest_ads",
      snapchat_ads: "snapchat_ads",
      reddit_ads: "reddit_ads",
    };

    const channelToplatform: Record<string, Platform> = Object.fromEntries(
      Object.entries(platformToChannel).map(([p, c]) => [c, p as Platform])
    );

    const channels = platforms.map(p => platformToChannel[p]);

    const result = await client.query(
      `SELECT
         CASE
           WHEN channel IN ($1:csv) THEN channel
           WHEN platform IN ($1:csv) THEN platform
         END as channel,
         metric_type,
         date::text,
         metric_value as value
       FROM normalized_metrics_unified
       WHERE org_id = $2
         AND (channel = ANY($1) OR platform = ANY($1))
         AND metric_type = ANY($3)
         AND date >= $4::date
         AND date <= $5::date
       ORDER BY channel, metric_type, date ASC`,
      [channels, orgId, metrics, dateRange.start, dateRange.end]
    );

    // Group results by platform:metric key
    const grouped = new Map<string, HistoricalPoint[]>();

    for (const row of result.rows) {
      const platform = channelToplatform[row.channel] || row.channel;
      const key = `${platform}:${row.metric_type}`;

      if (!grouped.has(key)) {
        grouped.set(key, []);
      }

      grouped.get(key)!.push({
        date: row.date,
        value: Number(row.value) || 0,
      });
    }

    return grouped;
  });
}

/**
 * Batch check data sufficiency for multiple platforms - reduces N+1 queries
 */
export async function batchCheckPlatformDataSufficiency(
  orgId: string,
  platforms: Platform[]
): Promise<
  Map<
    Platform,
    {
      sufficient: boolean;
      dataPoints: number;
      conversionVolume: number;
      status: "validated" | "industry_only" | "insufficient_data";
    }
  >
> {
  if (platforms.length === 0) {
    return new Map();
  }

  return withPgClient(async client => {
    const platformToChannel: Record<Platform, string> = {
      google_ads: "google_ads",
      meta_ads: "meta",
      linkedin_ads: "linkedin_ads",
      tiktok_ads: "tiktok_ads",
      microsoft_ads: "microsoft_ads",
      amazon_ads: "amazon_ads",
      pinterest_ads: "pinterest_ads",
      snapchat_ads: "snapchat_ads",
      reddit_ads: "reddit_ads",
    };

    const channelToplatform: Record<string, Platform> = Object.fromEntries(
      Object.entries(platformToChannel).map(([p, c]) => [c, p as Platform])
    );

    const channels = platforms.map(p => platformToChannel[p]);
    const endDate = new Date();
    const startDate = subDays(endDate, 90);

    const result = await client.query(
      `SELECT
         COALESCE(channel, platform) as channel,
         COUNT(DISTINCT date) as data_points,
         COALESCE(SUM(CASE WHEN metric_type = 'conversions' THEN metric_value ELSE 0 END), 0) as conversion_volume
       FROM normalized_metrics_unified
       WHERE org_id = $1
         AND (channel = ANY($2) OR platform = ANY($2))
         AND date >= $3::date
         AND date <= $4::date
       GROUP BY COALESCE(channel, platform)`,
      [
        orgId,
        channels,
        format(startDate, "yyyy-MM-dd"),
        format(endDate, "yyyy-MM-dd"),
      ]
    );

    const resultMap = new Map<
      Platform,
      {
        sufficient: boolean;
        dataPoints: number;
        conversionVolume: number;
        status: "validated" | "industry_only" | "insufficient_data";
      }
    >();

    // Initialize all platforms with default insufficient status
    for (const platform of platforms) {
      resultMap.set(platform, {
        sufficient: false,
        dataPoints: 0,
        conversionVolume: 0,
        status: "insufficient_data",
      });
    }

    // Update with actual data
    for (const row of result.rows) {
      const platform =
        channelToplatform[row.channel] || (row.channel as Platform);
      if (!platforms.includes(platform)) continue;

      const dataPoints = Number(row.data_points);
      const conversionVolume = Number(row.conversion_volume);

      let status: "validated" | "industry_only" | "insufficient_data";
      if (dataPoints >= 30 && conversionVolume >= 10) {
        status = "validated";
      } else if (dataPoints >= 7) {
        status = "industry_only";
      } else {
        status = "insufficient_data";
      }

      resultMap.set(platform, {
        sufficient: status === "validated",
        dataPoints,
        conversionVolume,
        status,
      });
    }

    return resultMap;
  });
}

/**
 * Load external signal adjustment factor for forecast enhancement
 */
async function loadExternalSignalAdjustment(
  orgId: string,
  _platform: Platform,
  _metric: ForecastMetric
): Promise<{ factor: number; applied: boolean }> {
  // Future: load platform-specific external signals from ext_signals table
  // For now, return neutral (no adjustment)
  return { factor: 1.0, applied: false };
}

/**
 * Calculate confidence score based on data quality factors
 */
function calculateConfidence(
  historyDays: number,
  volatility: number,
  residuals: number[],
  lastValue: number,
  hasExternalSignals: boolean
): number {
  const historyScore = clamp(historyDays / 60, 0, 1);
  const volatilityPenalty = clamp(volatility, 0, 1);

  const residualRmse =
    residuals.length > 0
      ? Math.sqrt(
          residuals.reduce((sum, r) => sum + r * r, 0) / residuals.length
        )
      : 0;
  const rmseScore = clamp(
    1 - residualRmse / Math.max(Math.abs(lastValue), 1),
    0,
    1
  );

  const externalSignalBoost = hasExternalSignals ? 0.03 : 0;

  return clamp(
    0.45 * historyScore +
      0.35 * (1 - volatilityPenalty) +
      0.2 * rmseScore +
      externalSignalBoost,
    0,
    1
  );
}

/**
 * Store forecast run in database and create accuracy sample for tracking
 */
async function storePlatformForecastRun(
  run: Omit<PlatformForecastRunRow, "id">
): Promise<string> {
  return withPgClient(async client => {
    const id = randomUUID();
    await client.query(
      `INSERT INTO platform_forecast_runs
       (id, org_id, platform, metric, horizon_days, issued_at, target_start, target_end,
        model_used, confidence, forecast_json, explainability_json,
        external_signals_applied, signal_adjustment_factor)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
      [
        id,
        run.org_id,
        run.platform,
        run.metric,
        run.horizon_days,
        run.issued_at,
        run.target_start,
        run.target_end,
        run.model_used,
        run.confidence,
        JSON.stringify(run.forecast_json),
        JSON.stringify(run.explainability_json),
        run.external_signals_applied,
        run.signal_adjustment_factor,
      ]
    );

    // Create accuracy sample to track forecast performance
    // This will be processed by the cron job after target period passes
    try {
      const issuedAt = new Date(run.issued_at);
      const targetStart = new Date(run.target_start);
      const targetEnd = new Date(run.target_end);
      const horizonDays = differenceInCalendarDays(targetEnd, targetStart) + 1;

      await createPlatformAccuracySample(
        run.org_id,
        id,
        run.platform as Platform,
        run.metric as ForecastMetric,
        horizonDays,
        issuedAt,
        targetStart,
        targetEnd
      );
    } catch (sampleError) {
      // Log but don't fail the forecast creation
      console.warn(
        "[storePlatformForecastRun] Failed to create accuracy sample:",
        sampleError
      );
    }

    return id;
  });
}

/**
 * Run a per-platform forecast
 *
 * Main function that generates a forecast for a single platform.
 * Queries normalized_metrics_unified filtered by platform, applies
 * model selection, and stores results in platform_forecast_runs.
 */
export async function runPlatformForecast(
  input: PlatformForecastInput
): Promise<PlatformForecastOutput> {
  const { orgId, platform, metric, horizonDays, mode } = input;

  // Calculate date range (default: 90 days lookback)
  const endDate = new Date();
  const startDate = subDays(endDate, 90);
  const dateRange = {
    start: format(startDate, "yyyy-MM-dd"),
    end: format(endDate, "yyyy-MM-dd"),
  };

  // Query historical data for this platform
  const series = await queryPlatformMetricSeries(
    orgId,
    platform,
    metric,
    dateRange
  );

  // Sort by date
  const sorted = [...series].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );

  const lookbackStart = sorted[0]?.date ?? dateRange.start;
  const lookbackEnd = sorted[sorted.length - 1]?.date ?? dateRange.end;

  // Compute volatility and select model
  const values = sorted.map(p => p.value).filter(v => Number.isFinite(v));
  const volatility = computeVolatility(values);
  const modelChoice = selectModel(values.length, volatility);

  // Run forecast
  const { points, residuals } =
    modelChoice === "naive"
      ? naiveForecast(sorted, horizonDays)
      : simpleSmoothForecast(
          sorted,
          horizonDays,
          modelChoice === "ses" ? 0.35 : 0.4
        );

  // Load external signal adjustment
  const externalSignal = await loadExternalSignalAdjustment(
    orgId,
    platform,
    metric
  );

  // Apply signal adjustment if available
  const adjustedPoints =
    externalSignal.applied && externalSignal.factor !== 1
      ? points.map(point => ({
          date: point.date,
          p10: point.p10 * externalSignal.factor,
          p50: point.p50 * externalSignal.factor,
          p90: point.p90 * externalSignal.factor,
        }))
      : points;

  // Calculate confidence
  const lastValue = values[values.length - 1] ?? 0;
  const confidence = calculateConfidence(
    values.length,
    volatility,
    residuals,
    lastValue,
    externalSignal.applied
  );

  // Build explainability
  const explainability: ForecastExplainability = {
    window: { start: lookbackStart, end: lookbackEnd, length: values.length },
    fallbackUsed: modelChoice === "naive" || modelChoice === "ses",
    rationale: generateRationale(
      modelChoice,
      values.length,
      volatility,
      confidence,
      mode
    ),
    mode,
    volatility,
    historyDays: values.length,
    externalSignalsApplied: externalSignal.applied,
    signalAdjustmentFactor: externalSignal.factor,
  };

  // Calculate aggregate forecast values
  const totalP50 = adjustedPoints.reduce((sum, p) => sum + p.p50, 0);
  const avgP50 =
    adjustedPoints.length > 0 ? totalP50 / adjustedPoints.length : 0;

  // Derive aggregate metrics (these will be overridden by caller for multi-metric forecasts)
  const forecast = {
    spend: metric === "spend" ? totalP50 : 0,
    conversions: metric === "conversions" ? totalP50 : 0,
    roas: metric === "roas" ? avgP50 : 0,
  };

  // Store run in database
  const targetStart = adjustedPoints[0]?.date ?? lookbackEnd;
  const targetEnd =
    adjustedPoints[adjustedPoints.length - 1]?.date ?? lookbackEnd;

  const runId = await storePlatformForecastRun({
    org_id: orgId,
    platform,
    metric,
    horizon_days: horizonDays,
    issued_at: new Date().toISOString(),
    target_start: targetStart,
    target_end: targetEnd,
    model_used: modelChoice,
    confidence,
    forecast_json: {
      p10: adjustedPoints.map(p => p.p10),
      p50: adjustedPoints.map(p => p.p50),
      p90: adjustedPoints.map(p => p.p90),
    },
    explainability_json: explainability,
    external_signals_applied: externalSignal.applied,
    signal_adjustment_factor: externalSignal.factor,
  });

  return {
    platform,
    metric,
    runId,
    modelUsed: modelChoice,
    forecast,
    points: adjustedPoints,
    confidence,
    explainability,
  };
}

/**
 * Generate human-readable rationale for the forecast
 */
function generateRationale(
  model: ModelChoice,
  historyDays: number,
  volatility: number,
  confidence: number,
  mode: "essentials" | "pro"
): string {
  if (mode === "essentials") {
    // Plain language for Essentials users
    if (historyDays < 7) {
      return "Limited data available. This forecast is based on early patterns and may change as more data comes in.";
    }
    if (confidence < 0.5) {
      return "This forecast has some uncertainty. Keep an eye on actual results to validate the trend.";
    }
    if (volatility > 0.5) {
      return "Your metrics have been variable lately. This forecast accounts for that fluctuation.";
    }
    return "Based on your recent performance, this forecast reflects expected trends.";
  }

  // Technical detail for Pro users
  const parts: string[] = [];
  parts.push(`Model: ${model.replace("_", "-").toUpperCase()}`);
  parts.push(`History: ${historyDays} days`);
  parts.push(`Volatility: ${(volatility * 100).toFixed(1)}%`);
  parts.push(`Confidence: ${(confidence * 100).toFixed(0)}%`);

  if (model === "naive") {
    parts.push("Using naive baseline due to limited data.");
  } else if (model === "ses") {
    parts.push("Simple exponential smoothing applied.");
  }

  return parts.join(" | ");
}

/**
 * Run forecasts for multiple metrics on a single platform
 *
 * Convenience function to get spend, conversions, and derived ROAS
 * in a single call.
 */
export async function runMultiMetricPlatformForecast(
  orgId: string,
  platform: Platform,
  horizonDays: 7 | 14 | 30 | 90,
  mode: "essentials" | "pro",
  industry?: string,
  geo?: string
): Promise<PlatformForecastOutput> {
  // Run forecasts for primary metrics
  const [spendForecast, conversionsForecast] = await Promise.all([
    runPlatformForecast({
      orgId,
      platform,
      metric: "spend",
      horizonDays,
      mode,
      industry: industry as any,
      geo,
    }),
    runPlatformForecast({
      orgId,
      platform,
      metric: "conversions",
      horizonDays,
      mode,
      industry: industry as any,
      geo,
    }),
  ]);

  // Calculate derived ROAS
  const totalSpend = spendForecast.points.reduce((sum, p) => sum + p.p50, 0);
  const totalConversions = conversionsForecast.points.reduce(
    (sum, p) => sum + p.p50,
    0
  );

  // Assume average revenue per conversion for ROAS (this could be enhanced with actual revenue data)
  const avgRevenuePerConversion = 50; // Default assumption
  const estimatedRevenue = totalConversions * avgRevenuePerConversion;
  const roas = totalSpend > 0 ? estimatedRevenue / totalSpend : 0;

  // Combine into single output with aggregate values
  const avgConfidence =
    (spendForecast.confidence + conversionsForecast.confidence) / 2;

  return {
    platform,
    metric: "conversions", // Primary ranking metric
    runId: conversionsForecast.runId,
    modelUsed: conversionsForecast.modelUsed,
    forecast: {
      spend: totalSpend,
      conversions: totalConversions,
      roas,
    },
    points: conversionsForecast.points,
    confidence: avgConfidence,
    explainability: {
      ...conversionsForecast.explainability,
      rationale: `${conversionsForecast.explainability.rationale} Spend forecast: ${totalSpend.toFixed(0)}. ROAS estimate: ${roas.toFixed(2)}x.`,
    },
  };
}

/**
 * Get recent platform forecast runs for an organization
 */
export async function getRecentPlatformForecasts(
  orgId: string,
  platform?: Platform,
  limit = 10
): Promise<PlatformForecastRunRow[]> {
  return withPgClient(async client => {
    const query = platform
      ? `SELECT * FROM platform_forecast_runs
         WHERE org_id = $1 AND platform = $2
         ORDER BY issued_at DESC
         LIMIT $3`
      : `SELECT * FROM platform_forecast_runs
         WHERE org_id = $1
         ORDER BY issued_at DESC
         LIMIT $2`;

    const params = platform ? [orgId, platform, limit] : [orgId, limit];
    const result = await client.query(query, params);

    return result.rows.map((row: any) => ({
      ...row,
      forecast_json:
        typeof row.forecast_json === "string"
          ? JSON.parse(row.forecast_json)
          : row.forecast_json,
      explainability_json:
        typeof row.explainability_json === "string"
          ? JSON.parse(row.explainability_json)
          : row.explainability_json,
    }));
  });
}

/**
 * Check if platform has sufficient data for reliable forecasting
 *
 * Returns data sufficiency status based on:
 * - Minimum 30 days of data for 'validated' status
 * - Minimum 7 days for 'industry_only' fallback
 * - Less than 7 days is 'insufficient_data'
 */
export async function checkPlatformDataSufficiency(
  orgId: string,
  platform: Platform
): Promise<{
  sufficient: boolean;
  dataPoints: number;
  conversionVolume: number;
  status: "validated" | "industry_only" | "insufficient_data";
}> {
  return withPgClient(async client => {
    const endDate = new Date();
    const startDate = subDays(endDate, 90);

    // Count data points
    const countResult = await client.query(
      `SELECT COUNT(DISTINCT date) as data_points,
              COALESCE(SUM(CASE WHEN metric_type = 'conversions' THEN metric_value ELSE 0 END), 0) as conversion_volume
       FROM normalized_metrics_unified
       WHERE org_id = $1
         AND (channel = $2 OR platform = $2)
         AND date >= $3::date
         AND date <= $4::date`,
      [
        orgId,
        platform,
        format(startDate, "yyyy-MM-dd"),
        format(endDate, "yyyy-MM-dd"),
      ]
    );

    const dataPoints = Number(countResult.rows[0]?.data_points) || 0;
    const conversionVolume =
      Number(countResult.rows[0]?.conversion_volume) || 0;

    let status: "validated" | "industry_only" | "insufficient_data";
    if (dataPoints >= 30 && conversionVolume >= 5) {
      status = "validated";
    } else if (dataPoints >= 7) {
      status = "industry_only";
    } else {
      status = "insufficient_data";
    }

    return {
      sufficient: status === "validated",
      dataPoints,
      conversionVolume,
      status,
    };
  });
}
