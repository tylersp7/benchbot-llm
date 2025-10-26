/**
 * Forecast Summary Endpoint with Explainability
 *
 * SPEC: BenchBot_Forecast_Enhancements_Spec.md - Section 4
 * PURPOSE: Provide structured forecast metadata for LLM narrative generation
 *
 * RETURNS:
 * - Model used (SES, Holt, ARIMA, Croston, SBA, Ensemble)
 * - Confidence intervals
 * - Trend reasoning
 * - Seasonality detection
 * - Data quality insights
 *
 * INTEGRATION: Powers report generation with contextual insights
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { authenticateApiRequest } from "@/lib/server/auth";
import { requireAccess } from "@/lib/server/authz";
import {
  detectIntermittent,
  computeDataQuality,
  CrostonForecaster,
  SBAForecaster,
  ensembleForecasters,
  augmentSeries,
  type DataQualityMetrics,
  type AugmentationPolicy,
} from "@/lib/forecasting-advanced";

export interface ForecastSummary {
  model_used: string;
  confidence_interval: [number, number]; // [p10, p90]
  trend_reason: string;
  seasonality_comment: string;
  data_quality: DataQualityMetrics;
  forecast_points: number[];
  metadata: {
    series_length: number;
    horizon_days: number;
    is_intermittent: boolean;
    zero_rate: number;
    augmentation_policy?: AugmentationPolicy;
    ensemble_weights?: Record<string, number>;
    model_performance?: {
      mae?: number;
      smape?: number;
    };
  };
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  let authContext;
  try {
    authContext = await authenticateApiRequest(req, ["VIEWER", "ANALYST", "ADMIN", "OWNER"]);
    await requireAccess(authContext, "forecast", "read", {
      fallbackRoles: ["VIEWER", "ANALYST", "ADMIN", "OWNER"],
    });
  } catch (error) {
    const err = error as { status?: number; message?: string };
    return res.status(err.status ?? 401).json({ error: err.message ?? "Unauthorized" });
  }

  try {
    const {
      series,
      metric,
      horizon_days = 7,
      use_ensemble = false,
      augment_policy = "none",
    } = req.body as {
      series: number[];
      metric: string;
      horizon_days?: number;
      use_ensemble?: boolean;
      augment_policy?: AugmentationPolicy;
    };

    if (!Array.isArray(series) || series.length === 0) {
      return res.status(400).json({
        error: "Invalid request: series must be non-empty array of numbers",
      });
    }

    // Apply data augmentation if requested
    const augmentedSeries = augment_policy !== "none" ? augmentSeries(series, augment_policy) : series;

    // Compute data quality
    const quality = computeDataQuality(augmentedSeries);

    // Detect intermittent series
    const isIntermittent = detectIntermittent(augmentedSeries);

    // Select appropriate model
    let modelUsed = "MovingAverage";
    let forecastPoints: number[] = [];
    let confidenceInterval: [number, number] = [0, 0];
    let ensembleWeights: Record<string, number> | undefined;

    if (use_ensemble) {
      // Use ensemble of multiple models for best performance
      const forecasters: Array<{ forecast: (s: number[], h: number) => number[] }> = [];

      if (isIntermittent) {
        // Intermittent series - combine Croston and SBA
        forecasters.push(new CrostonForecaster(0.2));
        forecasters.push(new SBAForecaster(0.2));
      } else {
        // Continuous series - use moving average (TODO: add SES, Holt, ARIMA)
        const movingAverage = {
          forecast: (s: number[], h: number) => {
            const windowSize = Math.min(7, s.length);
            const recentValues = s.slice(-windowSize);
            const mean = recentValues.reduce((sum, val) => sum + val, 0) / recentValues.length;
            return Array(h).fill(mean);
          },
        };
        forecasters.push(movingAverage);
      }

      const ensemble = ensembleForecasters(augmentedSeries, forecasters, horizon_days);

      modelUsed = "Ensemble";
      forecastPoints = ensemble.point;
      confidenceInterval = [ensemble.p10[0] ?? 0, ensemble.p90[0] ?? 0];
      ensembleWeights = ensemble.weights;
    } else if (isIntermittent) {
      // Use Croston or SBA for intermittent demand
      if (quality.zeroRate > 0.5) {
        // Very sparse - use SBA (better for highly intermittent)
        const sba = new SBAForecaster(0.2);
        const forecast = sba.forecastWithCI(augmentedSeries, horizon_days);
        modelUsed = "SBA";
        forecastPoints = forecast.point;
        confidenceInterval = [
          forecast.p10[0] ?? 0,
          forecast.p90[0] ?? 0,
        ];
      } else {
        // Moderately sparse - use Croston
        const croston = new CrostonForecaster(0.2);
        const forecast = croston.forecastWithCI(augmentedSeries, horizon_days);
        modelUsed = "Croston";
        forecastPoints = forecast.point;
        confidenceInterval = [
          forecast.p10[0] ?? 0,
          forecast.p90[0] ?? 0,
        ];
      }
    } else {
      // Continuous series - use simple moving average for now
      // (In production, would use existing MovingAveragePredictor or LinearRegression)
      const windowSize = Math.min(7, augmentedSeries.length);
      const recentValues = augmentedSeries.slice(-windowSize);
      const mean = recentValues.reduce((sum, val) => sum + val, 0) / recentValues.length;
      const stdDev = Math.sqrt(
        recentValues.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / recentValues.length
      );

      modelUsed = "MovingAverage";
      forecastPoints = Array(horizon_days).fill(mean);
      confidenceInterval = [
        Math.max(0, mean - 1.28 * stdDev),
        mean + 1.28 * stdDev,
      ];
    }

    // Generate trend reasoning (use original series for explainability)
    const trendReason = generateTrendReason(series, isIntermittent, quality);

    // Generate seasonality comment (use original series)
    const seasonalityComment = detectSeasonality(series);

    const summary: ForecastSummary = {
      model_used: modelUsed,
      confidence_interval: confidenceInterval,
      trend_reason: trendReason,
      seasonality_comment: seasonalityComment,
      data_quality: quality,
      forecast_points: forecastPoints,
      metadata: {
        series_length: series.length,
        horizon_days,
        is_intermittent: isIntermittent,
        zero_rate: quality.zeroRate,
        augmentation_policy: augment_policy !== "none" ? augment_policy : undefined,
        ensemble_weights: ensembleWeights,
      },
    };

    return res.status(200).json(summary);
  } catch (error) {
    console.error("[BenchBot] Forecast summary error:", error);
    return res.status(500).json({
      error: "Failed to generate forecast summary",
    });
  }
}

/**
 * Generate human-readable trend reasoning
 */
function generateTrendReason(
  series: number[],
  isIntermittent: boolean,
  quality: DataQualityMetrics
): string {
  const validSeries = series.filter(val => !isNaN(val) && val !== null);

  if (validSeries.length < 2) {
    return "Insufficient data for trend analysis";
  }

  // Compare recent vs. older periods
  const midpoint = Math.floor(validSeries.length / 2);
  const olderPeriod = validSeries.slice(0, midpoint);
  const recentPeriod = validSeries.slice(midpoint);

  const olderAvg = olderPeriod.reduce((sum, val) => sum + val, 0) / olderPeriod.length;
  const recentAvg = recentPeriod.reduce((sum, val) => sum + val, 0) / recentPeriod.length;

  const changePercent = olderAvg > 0 ? ((recentAvg - olderAvg) / olderAvg) * 100 : 0;

  if (isIntermittent) {
    const nonZeroRecent = recentPeriod.filter(val => val > 0).length;
    if (nonZeroRecent > olderPeriod.filter(val => val > 0).length) {
      return "Recent activity bursts with increasing frequency";
    } else if (nonZeroRecent < olderPeriod.filter(val => val > 0).length) {
      return "Declining frequency of non-zero events";
    } else {
      return "Sporadic activity with stable frequency";
    }
  }

  if (Math.abs(changePercent) < 5) {
    return "Stable trend with minimal variation";
  } else if (changePercent > 20) {
    return "Strong upward trend in recent period";
  } else if (changePercent > 5) {
    return "Moderate growth trajectory";
  } else if (changePercent < -20) {
    return "Sharp decline in recent period";
  } else {
    return "Slight downward trend";
  }
}

/**
 * Detect weekly seasonality (simple autocorrelation check)
 */
function detectSeasonality(series: number[]): string {
  const validSeries = series.filter(val => !isNaN(val) && val !== null);

  if (validSeries.length < 14) {
    return "Insufficient data for seasonality detection (need 14+ days)";
  }

  // Simple check for weekly pattern (lag-7 autocorrelation)
  if (validSeries.length >= 21) {
    const lag7Correlation = computeAutocorrelation(validSeries, 7);

    if (lag7Correlation > 0.5) {
      return "Weekly pattern detected (strong 7-day autocorrelation)";
    } else if (lag7Correlation > 0.3) {
      return "Weak weekly pattern present";
    }
  }

  return "No clear weekly seasonality detected";
}

/**
 * Compute autocorrelation at specific lag
 */
function computeAutocorrelation(series: number[], lag: number): number {
  if (series.length < lag + 1) return 0;

  const n = series.length - lag;
  const mean = series.reduce((sum, val) => sum + val, 0) / series.length;

  let numerator = 0;
  let denominator = 0;

  for (let i = 0; i < n; i++) {
    numerator += (series[i] - mean) * (series[i + lag] - mean);
  }

  for (let i = 0; i < series.length; i++) {
    denominator += Math.pow(series[i] - mean, 2);
  }

  return denominator > 0 ? numerator / denominator : 0;
}
