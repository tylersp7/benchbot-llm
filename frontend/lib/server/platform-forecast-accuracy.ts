/**
 * Platform Forecast Accuracy Processing
 *
 * Extends the existing forecast accuracy system to track per-platform accuracy.
 * This enables:
 * - Platform-specific confidence calibration
 * - Identification of which platforms forecast most accurately
 * - Historical accuracy trends per platform
 *
 * Works with:
 * - platform_forecast_runs table (source of forecasts)
 * - platform_forecast_accuracy_samples table (accuracy tracking)
 * - normalized_metrics_unified table (source of actuals, filtered by platform)
 */

import { addDays, differenceInCalendarDays } from "date-fns";
import type { PoolClient } from "pg";
import { withPgClient } from "@/lib/server/db";
import type { Platform, ForecastMetric } from "@/types/platform-forecast";

interface PlatformAccuracyResult {
  processed: number;
  completed: number;
  skipped: number;
  errors: string[];
}

interface PlatformAccuracySummary {
  platform: Platform;
  metric: ForecastMetric;
  horizonDays: number;
  completedSamples: number;
  avgMape: number | null;
  avgSmape: number | null;
  avgCoverage: number | null;
  avgCrps: number | null;
  medianMape: number | null;
  lastUpdated: string | null;
}

// Platform name mapping from normalized_metrics_unified source column
const PLATFORM_SOURCE_MAP: Record<string, Platform> = {
  google: "google_ads",
  google_ads: "google_ads",
  meta: "meta_ads",
  facebook: "meta_ads",
  meta_ads: "meta_ads",
  linkedin: "linkedin_ads",
  linkedin_ads: "linkedin_ads",
  tiktok: "tiktok_ads",
  tiktok_ads: "tiktok_ads",
  microsoft: "microsoft_ads",
  bing: "microsoft_ads",
  microsoft_ads: "microsoft_ads",
  amazon: "amazon_ads",
  amazon_ads: "amazon_ads",
  pinterest: "pinterest_ads",
  pinterest_ads: "pinterest_ads",
  snapchat: "snapchat_ads",
  snapchat_ads: "snapchat_ads",
  reddit: "reddit_ads",
  reddit_ads: "reddit_ads",
};

const normalizeSource = (source: string): Platform | null => {
  const normalized = source.toLowerCase().replace(/[^a-z_]/g, "");
  return PLATFORM_SOURCE_MAP[normalized] || null;
};

/**
 * Query actual metrics for a specific platform from normalized_metrics_unified
 */
const queryPlatformActualMetrics = async (
  client: PoolClient,
  orgId: string,
  platform: Platform,
  metric: ForecastMetric,
  targetStart: Date,
  targetEnd: Date
): Promise<Map<string, number>> => {
  const formatISODateLocal = (value: Date): string =>
    value.toISOString().slice(0, 10);
  const actualMap = new Map<string, number>();

  // Get all source values that map to this platform
  const platformSources = Object.entries(PLATFORM_SOURCE_MAP)
    .filter(([, p]) => p === platform)
    .map(([source]) => source);

  const result = await client.query<{
    date: Date;
    value: string | null;
  }>(
    `
      SELECT date, SUM(metric_value)::numeric AS value
      FROM normalized_metrics_unified
      WHERE org_id = $1
        AND LOWER(source) = ANY($2)
        AND metric_type = $3
        AND date BETWEEN $4 AND $5
      GROUP BY date
    `,
    [orgId, platformSources, metric, targetStart, targetEnd]
  );

  for (const row of result.rows) {
    const dayKey = formatISODateLocal(new Date(row.date));
    actualMap.set(dayKey, Number(row.value ?? 0));
  }

  return actualMap;
};

/**
 * Calculate pinball loss for a given quantile
 */
const pinballLoss = (
  actual: number,
  forecast: number,
  quantile: number
): number => {
  const diff = actual - forecast;
  return (quantile - (diff < 0 ? 1 : 0)) * diff;
};

/**
 * Calculate CRPS (Continuous Ranked Probability Score)
 * Lower is better - measures calibration of probabilistic forecasts
 */
const LOG9 = Math.log(9);

const calculateCrps = (
  actual: number,
  p10: number,
  p50: number,
  p90: number
): number => {
  if (
    !Number.isFinite(actual) ||
    !Number.isFinite(p10) ||
    !Number.isFinite(p50) ||
    !Number.isFinite(p90)
  ) {
    return 0;
  }

  const sorted = [p10, p50, p90]
    .map(value => (Number.isFinite(value) ? value : 0))
    .sort((a, b) => a - b);
  const [q10Raw, q50Raw, q90Raw] = sorted;
  let q10 = q10Raw ?? p10;
  let q50 = q50Raw ?? p50;
  let q90 = q90Raw ?? p90;

  if (q90 - q10 < 1e-6) {
    q10 = q50 = q90 = (q10 + q90) / 2;
  }

  let scale = Math.abs(q90 - q10) / (2 * LOG9);
  if (!Number.isFinite(scale) || scale < 1e-6) {
    scale = Math.max(1, Math.abs(q50)) * 0.05;
  }

  let location = (q90 + q10) / 2;
  location = Number.isFinite(q50) ? (location + q50) / 2 : location;

  const cdf = (x: number): number => {
    const exponent = -(x - location) / scale;
    if (exponent > 35) return 0;
    if (exponent < -35) return 1;
    return 1 / (1 + Math.exp(exponent));
  };

  const min = Math.min(actual, q10, q50, q90) - Math.abs(scale) * 10;
  const max = Math.max(actual, q10, q50, q90) + Math.abs(scale) * 10;
  const steps = 400;
  const dx = (max - min) / steps;

  let sum = 0;
  for (let i = 0; i <= steps; i += 1) {
    const x = min + i * dx;
    const F = cdf(x);
    const H = x >= actual ? 1 : 0;
    const integrand = (F - H) * (F - H);
    const weight = i === 0 || i === steps ? 0.5 : 1;
    sum += integrand * weight;
  }

  return sum * dx;
};

const toDate = (value: string | Date): Date =>
  typeof value === "string" ? new Date(value) : value;

const formatISODate = (value: Date): string => value.toISOString().slice(0, 10);

/**
 * Process pending platform forecast accuracy samples
 * Called by cron job or maintenance endpoint
 */
export const processPlatformForecastAccuracy =
  async (): Promise<PlatformAccuracyResult> => {
    return withPgClient(async client => {
      await client.query("BEGIN");
      const errors: string[] = [];

      try {
        // Get pending samples where target period has passed
        const samples = await client.query<{
          id: string;
          org_id: string;
          platform_forecast_run_id: string;
          platform: Platform;
          metric: ForecastMetric;
          target_start: Date;
          target_end: Date;
        }>(
          `
          SELECT id, org_id, platform_forecast_run_id, platform, metric, target_start, target_end
          FROM platform_forecast_accuracy_samples
          WHERE status IN ('pending', 'partial')
            AND target_end <= CURRENT_DATE
          FOR UPDATE SKIP LOCKED
          LIMIT 100
        `
        );

        if (samples.rows.length === 0) {
          await client.query("COMMIT");
          return { processed: 0, completed: 0, skipped: 0, errors: [] };
        }

        let completed = 0;
        let skipped = 0;

        for (const sample of samples.rows) {
          try {
            const targetStart = toDate(sample.target_start);
            const targetEnd = toDate(sample.target_end);
            const horizon =
              differenceInCalendarDays(targetEnd, targetStart) + 1;

            // Get forecast points from platform_forecast_runs
            const forecastRun = await client.query<{
              forecast_json: {
                p10?: number[];
                p50: number[];
                p90?: number[];
              };
            }>(
              `SELECT forecast_json FROM platform_forecast_runs WHERE id = $1`,
              [sample.platform_forecast_run_id]
            );

            if (
              forecastRun.rows.length === 0 ||
              !forecastRun.rows[0].forecast_json
            ) {
              skipped += 1;
              continue;
            }

            const forecastData = forecastRun.rows[0].forecast_json;
            const p50Array = forecastData.p50 || [];
            const p10Array = forecastData.p10 || p50Array;
            const p90Array = forecastData.p90 || p50Array;

            if (p50Array.length === 0) {
              skipped += 1;
              continue;
            }

            // Get actual values from normalized_metrics_unified
            const actualMap = await queryPlatformActualMetrics(
              client,
              sample.org_id,
              sample.platform,
              sample.metric,
              targetStart,
              targetEnd
            );

            // Calculate accuracy metrics
            let mapeSum = 0;
            let smapeSum = 0;
            let pinballP10Sum = 0;
            let pinballP50Sum = 0;
            let pinballP90Sum = 0;
            let coverageCount = 0;
            let actualDays = 0;
            let crpsSum = 0;
            let crpsCount = 0;
            let actualTotal = 0;
            let totalP10 = 0;
            let totalP50 = 0;
            let totalP90 = 0;

            for (
              let offset = 0;
              offset < Math.min(horizon, p50Array.length);
              offset += 1
            ) {
              const day = addDays(targetStart, offset);
              const dayKey = formatISODate(day);
              const actual = actualMap.get(dayKey) ?? 0;

              const p50 = p50Array[offset] ?? 0;
              const p10 = p10Array[offset] ?? p50;
              const p90 = p90Array[offset] ?? p50;

              actualTotal += actual;
              totalP10 += p10;
              totalP50 += p50;
              totalP90 += p90;

              if (actual > 0) {
                const error = Math.abs(actual - p50) / actual;
                mapeSum += error;
                actualDays += 1;
              }

              const denominator = Math.abs(actual) + Math.abs(p50);
              if (denominator > 0) {
                const smape = (200 * Math.abs(actual - p50)) / denominator;
                smapeSum += smape;
              }

              pinballP10Sum += pinballLoss(actual, p10, 0.1);
              pinballP50Sum += pinballLoss(actual, p50, 0.5);
              pinballP90Sum += pinballLoss(actual, p90, 0.9);

              if (
                actual >= Math.min(p10, p90) &&
                actual <= Math.max(p10, p90)
              ) {
                coverageCount += 1;
              }

              const dailyCrps = calculateCrps(actual, p10, p50, p90);
              if (Number.isFinite(dailyCrps)) {
                crpsSum += dailyCrps;
                crpsCount += 1;
              }
            }

            const mape = actualDays > 0 ? mapeSum / actualDays : null;
            const smape = horizon > 0 ? smapeSum / horizon : null;
            const pinballP10 = horizon > 0 ? pinballP10Sum / horizon : null;
            const pinballP50 = horizon > 0 ? pinballP50Sum / horizon : null;
            const pinballP90 = horizon > 0 ? pinballP90Sum / horizon : null;
            const coverage = horizon > 0 ? coverageCount / horizon : null;
            const crps = crpsCount > 0 ? crpsSum / crpsCount : null;

            await client.query(
              `
              UPDATE platform_forecast_accuracy_samples
              SET status = 'complete',
                  mape = $2,
                  smape = $3,
                  pinball_p10 = $4,
                  pinball_p50 = $5,
                  pinball_p90 = $6,
                  interval_coverage = $7,
                  crps = $8,
                  actual_total = $9,
                  forecast_total_p10 = $10,
                  forecast_total_p50 = $11,
                  forecast_total_p90 = $12,
                  actual_days = $13,
                  computed_at = now()
              WHERE id = $1
            `,
              [
                sample.id,
                mape,
                smape,
                pinballP10,
                pinballP50,
                pinballP90,
                coverage,
                crps,
                actualTotal,
                totalP10,
                totalP50,
                totalP90,
                actualDays,
              ]
            );

            completed += 1;
          } catch (sampleError: any) {
            errors.push(`Sample ${sample.id}: ${sampleError.message}`);
            skipped += 1;
          }
        }

        await client.query("COMMIT");
        return {
          processed: samples.rows.length,
          completed,
          skipped,
          errors,
        };
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      }
    });
  };

/**
 * Get accuracy summary for a specific platform
 */
export const getPlatformAccuracySummary = async (
  orgId: string,
  platform: Platform,
  metric?: ForecastMetric,
  horizonDays?: number
): Promise<PlatformAccuracySummary[]> => {
  return withPgClient(async client => {
    const result = await client.query<{
      platform: Platform;
      metric: ForecastMetric;
      horizon_days: number;
      completed_samples: number;
      avg_mape: string | null;
      avg_smape: string | null;
      avg_coverage: string | null;
      avg_crps: string | null;
      median_mape: string | null;
      last_updated: string | null;
    }>(
      `
        SELECT
          platform,
          metric,
          horizon_days,
          completed_samples,
          avg_mape,
          avg_smape,
          avg_coverage,
          avg_crps,
          median_mape,
          last_updated
        FROM platform_accuracy_summary
        WHERE org_id = $1
          AND ($2::text IS NULL OR platform = $2)
          AND ($3::text IS NULL OR metric = $3)
          AND ($4::int IS NULL OR horizon_days = $4)
        ORDER BY platform, metric, horizon_days
      `,
      [orgId, platform || null, metric || null, horizonDays || null]
    );

    return result.rows.map(row => ({
      platform: row.platform,
      metric: row.metric,
      horizonDays: row.horizon_days,
      completedSamples: row.completed_samples,
      avgMape: row.avg_mape ? parseFloat(row.avg_mape) : null,
      avgSmape: row.avg_smape ? parseFloat(row.avg_smape) : null,
      avgCoverage: row.avg_coverage ? parseFloat(row.avg_coverage) : null,
      avgCrps: row.avg_crps ? parseFloat(row.avg_crps) : null,
      medianMape: row.median_mape ? parseFloat(row.median_mape) : null,
      lastUpdated: row.last_updated,
    }));
  });
};

/**
 * Create accuracy sample when a platform forecast is issued
 * Call this from platform-forecaster after storing forecast
 */
export const createPlatformAccuracySample = async (
  orgId: string,
  platformForecastRunId: string,
  platform: Platform,
  metric: ForecastMetric,
  horizonDays: number,
  issuedAt: Date,
  targetStart: Date,
  targetEnd: Date
): Promise<string> => {
  return withPgClient(async client => {
    const result = await client.query<{ id: string }>(
      `
        INSERT INTO platform_forecast_accuracy_samples (
          org_id, platform_forecast_run_id, platform, metric,
          horizon_days, issued_at, target_start, target_end, status
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'pending')
        ON CONFLICT (org_id, platform_forecast_run_id)
        DO UPDATE SET status = 'pending'
        RETURNING id
      `,
      [
        orgId,
        platformForecastRunId,
        platform,
        metric,
        horizonDays,
        issuedAt,
        targetStart,
        targetEnd,
      ]
    );

    return result.rows[0].id;
  });
};

/**
 * Get accuracy trend for a platform over recent samples
 * Useful for showing sparklines in the UI
 */
export const getPlatformAccuracyTrend = async (
  orgId: string,
  platform: Platform,
  limit: number = 10
): Promise<
  Array<{ issuedAt: string; mape: number | null; status: string }>
> => {
  return withPgClient(async client => {
    const result = await client.query<{
      issued_at: Date;
      mape: string | null;
      status: string;
    }>(
      `
        SELECT issued_at, mape, status
        FROM platform_forecast_accuracy_samples
        WHERE org_id = $1 AND platform = $2
        ORDER BY issued_at DESC
        LIMIT $3
      `,
      [orgId, platform, limit]
    );

    return result.rows.map(row => ({
      issuedAt: row.issued_at.toISOString(),
      mape: row.mape ? parseFloat(row.mape) : null,
      status: row.status,
    }));
  });
};

/**
 * Calculate confidence adjustment based on platform accuracy history
 * Returns a multiplier (0.4 to 1.0) to apply to base confidence
 */
export const calculatePlatformConfidenceAdjustment = async (
  orgId: string,
  platform: Platform
): Promise<{
  multiplier: number;
  mape: number | null;
  coverage: number | null;
  sampleCount: number;
  reason: string;
}> => {
  const summaries = await getPlatformAccuracySummary(orgId, platform);

  if (summaries.length === 0) {
    return {
      multiplier: 1.0,
      mape: null,
      coverage: null,
      sampleCount: 0,
      reason: "No accuracy history for this platform",
    };
  }

  // Aggregate across all metrics/horizons
  const totalSamples = summaries.reduce(
    (sum, s) => sum + s.completedSamples,
    0
  );
  const weightedMape =
    summaries.reduce((sum, s) => {
      if (s.avgMape !== null) {
        return sum + s.avgMape * s.completedSamples;
      }
      return sum;
    }, 0) / totalSamples;

  const weightedCoverage =
    summaries.reduce((sum, s) => {
      if (s.avgCoverage !== null) {
        return sum + s.avgCoverage * s.completedSamples;
      }
      return sum;
    }, 0) / totalSamples;

  // Calculate multiplier based on MAPE thresholds
  // MAPE < 0.10 (10%): No penalty (multiplier = 1.0)
  // MAPE = 0.20 (20%): Moderate penalty (multiplier = 0.85)
  // MAPE = 0.40 (40%): Heavy penalty (multiplier = 0.6)
  // MAPE > 0.60: Maximum penalty (multiplier = 0.4)
  let mapePenalty = 0;
  if (weightedMape > 0.1) {
    mapePenalty = Math.min(0.6, (weightedMape - 0.1) * 1.5);
  }

  // Coverage penalty: Target is 80%
  // Coverage < 0.60: Additional penalty
  let coveragePenalty = 0;
  if (weightedCoverage < 0.6) {
    coveragePenalty = Math.min(0.15, (0.6 - weightedCoverage) * 0.5);
  } else if (weightedCoverage > 0.85) {
    // Bonus for excellent coverage
    coveragePenalty = -0.05;
  }

  const totalPenalty = Math.min(0.6, mapePenalty + coveragePenalty);
  const multiplier = Math.max(0.4, 1 - totalPenalty);

  let reason = "Based on historical accuracy";
  if (totalSamples < 5) {
    reason = "Limited accuracy history (< 5 samples)";
  } else if (weightedMape > 0.3) {
    reason = "Forecasts have shown significant deviation from actuals";
  } else if (weightedMape < 0.15 && weightedCoverage > 0.75) {
    reason = "Strong historical accuracy";
  }

  return {
    multiplier: Number(multiplier.toFixed(2)),
    mape: Number(weightedMape.toFixed(4)),
    coverage: Number(weightedCoverage.toFixed(4)),
    sampleCount: totalSamples,
    reason,
  };
};
