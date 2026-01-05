/**
 * Forecast Model Selector
 *
 * Automatically selects the best-performing forecast model based on
 * historical accuracy data. Wraps forecasting calls with prediction
 * recording for continuous improvement.
 *
 * @module lib/server/forecast-model-selector
 */

import { withPgClient } from "@/lib/server/db";

export type ForecastModel =
  | "arima"
  | "lstm"
  | "prophet"
  | "foundation"
  | "ensemble";

export interface ModelPerformance {
  modelType: ForecastModel;
  mape: number | null;
  predictionsCount: number;
  withinCiRate: number | null;
  biasDirection: "over" | "under" | "neutral" | null;
  rank: number;
}

export interface ForecastPrediction {
  orgId: string;
  modelType: ForecastModel;
  metricType: string;
  platform?: string;
  predictionDate: Date;
  predictedValue: number;
  confidenceLower?: number;
  confidenceUpper?: number;
  horizonDays: number;
  context?: Record<string, unknown>;
}

/**
 * Get the best forecast model for a given scenario.
 * Uses historical performance data to select the model with lowest MAPE.
 *
 * @param metricType - The metric being forecast (conversions, revenue, etc.)
 * @param industry - Industry context (optional)
 * @param platform - Platform context (optional)
 * @param horizonDays - How many days ahead to forecast
 * @returns The best model type, defaults to 'ensemble' if no data
 */
export async function getBestModel(
  metricType: string,
  industry?: string,
  platform?: string,
  horizonDays: number = 7
): Promise<ForecastModel> {
  try {
    return await withPgClient(async client => {
      const result = await client.query<{ model_type: string }>(
        `SELECT get_best_forecast_model($1, $2, $3, $4) as model_type`,
        [metricType, industry ?? null, platform ?? null, horizonDays]
      );

      const model = result.rows[0]?.model_type;
      if (model && isValidModel(model)) {
        return model;
      }
      return "ensemble";
    });
  } catch (error) {
    console.error("[getBestModel] Error:", error);
    return "ensemble";
  }
}

function isValidModel(model: string): model is ForecastModel {
  return ["arima", "lstm", "prophet", "foundation", "ensemble"].includes(model);
}

/**
 * Get performance comparison of all models for a scenario.
 * Useful for displaying model selection transparency in UI.
 */
export async function getModelPerformanceComparison(
  metricType: string,
  industry?: string,
  platform?: string,
  horizonDays: number = 7
): Promise<ModelPerformance[]> {
  try {
    return await withPgClient(async client => {
      const horizonBucket =
        horizonDays <= 7
          ? "1-7"
          : horizonDays <= 14
            ? "8-14"
            : horizonDays <= 30
              ? "15-30"
              : "31+";

      const result = await client.query<{
        model_type: string;
        mape: string | null;
        predictions_count: string;
        within_ci_rate: string | null;
        bias_direction: string | null;
        performance_rank: string;
      }>(
        `SELECT
          model_type, mape, predictions_count, within_ci_rate,
          bias_direction, performance_rank
        FROM forecast_model_performance
        WHERE metric_type = $1
          AND (industry = $2 OR industry IS NULL)
          AND (platform = $3 OR platform IS NULL)
          AND horizon_bucket = $4
        ORDER BY
          CASE WHEN industry = $2 THEN 0 ELSE 1 END,
          CASE WHEN platform = $3 THEN 0 ELSE 1 END,
          performance_rank ASC`,
        [metricType, industry ?? null, platform ?? null, horizonBucket]
      );

      // Dedupe by model_type, keeping best match
      const modelMap = new Map<string, ModelPerformance>();
      for (const row of result.rows) {
        if (!modelMap.has(row.model_type)) {
          modelMap.set(row.model_type, {
            modelType: row.model_type as ForecastModel,
            mape: row.mape ? parseFloat(row.mape) : null,
            predictionsCount: parseInt(row.predictions_count || "0", 10),
            withinCiRate: row.within_ci_rate
              ? parseFloat(row.within_ci_rate)
              : null,
            biasDirection: row.bias_direction as
              | "over"
              | "under"
              | "neutral"
              | null,
            rank: parseInt(row.performance_rank || "999", 10),
          });
        }
      }

      return Array.from(modelMap.values()).sort((a, b) => a.rank - b.rank);
    });
  } catch (error) {
    console.error("[getModelPerformanceComparison] Error:", error);
    return [];
  }
}

/**
 * Record a forecast prediction for later accuracy measurement.
 * Call this after generating a forecast.
 */
export async function recordPrediction(
  prediction: ForecastPrediction
): Promise<string | null> {
  try {
    return await withPgClient(async client => {
      const result = await client.query<{ id: string }>(
        `INSERT INTO forecast_predictions (
          org_id, model_type, metric_type, platform,
          prediction_date, predicted_value, confidence_lower, confidence_upper,
          horizon_days, context
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        RETURNING id`,
        [
          prediction.orgId,
          prediction.modelType,
          prediction.metricType,
          prediction.platform ?? null,
          prediction.predictionDate,
          prediction.predictedValue,
          prediction.confidenceLower ?? null,
          prediction.confidenceUpper ?? null,
          prediction.horizonDays,
          prediction.context ? JSON.stringify(prediction.context) : null,
        ]
      );

      return result.rows[0]?.id ?? null;
    });
  } catch (error) {
    console.error("[recordPrediction] Error:", error);
    return null;
  }
}

/**
 * Record multiple predictions in batch.
 */
export async function recordPredictions(
  predictions: ForecastPrediction[]
): Promise<number> {
  if (predictions.length === 0) return 0;

  try {
    return await withPgClient(async client => {
      let inserted = 0;

      // Batch insert in chunks of 100
      for (let i = 0; i < predictions.length; i += 100) {
        const chunk = predictions.slice(i, i + 100);

        const values = chunk
          .map((_, idx) => {
            const offset = idx * 10;
            return `($${offset + 1}, $${offset + 2}, $${offset + 3}, $${offset + 4}, $${offset + 5}, $${offset + 6}, $${offset + 7}, $${offset + 8}, $${offset + 9}, $${offset + 10})`;
          })
          .join(", ");

        const params = chunk.flatMap(p => [
          p.orgId,
          p.modelType,
          p.metricType,
          p.platform ?? null,
          p.predictionDate,
          p.predictedValue,
          p.confidenceLower ?? null,
          p.confidenceUpper ?? null,
          p.horizonDays,
          p.context ? JSON.stringify(p.context) : null,
        ]);

        const result = await client.query(
          `INSERT INTO forecast_predictions (
            org_id, model_type, metric_type, platform,
            prediction_date, predicted_value, confidence_lower, confidence_upper,
            horizon_days, context
          ) VALUES ${values}`,
          params
        );

        inserted += result.rowCount ?? 0;
      }

      return inserted;
    });
  } catch (error) {
    console.error("[recordPredictions] Error:", error);
    return 0;
  }
}

/**
 * Calculate model accuracy for a single prediction given actual value.
 */
export function calculatePredictionAccuracy(
  predicted: number,
  actual: number
): { absoluteError: number; percentageError: number } {
  const absoluteError = Math.abs(actual - predicted);
  const percentageError =
    actual !== 0
      ? (absoluteError / Math.abs(actual)) * 100
      : predicted !== 0
        ? 100
        : 0;

  return { absoluteError, percentageError };
}
