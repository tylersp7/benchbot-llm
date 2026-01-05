/**
 * Measure Forecast Accuracy Cron Job
 *
 * POST /api/cron/measure-forecast-accuracy
 *
 * Measures the accuracy of past predictions by comparing them to actual values.
 * Updates model performance stats for auto-selection.
 *
 * @module pages/api/cron/measure-forecast-accuracy
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { withPgClient } from "@/lib/server/db";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  // Authenticate cron request
  const authHeader = req.headers.authorization;
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const start = Date.now();

    const result = await withPgClient(async client => {
      // Find predictions whose dates have passed and have actual data
      const pendingPredictions = await client.query<{
        id: string;
        org_id: string;
        metric_type: string;
        platform: string | null;
        prediction_date: string;
        predicted_value: string;
        confidence_lower: string | null;
        confidence_upper: string | null;
      }>(
        `SELECT
          fp.id, fp.org_id, fp.metric_type, fp.platform,
          fp.prediction_date, fp.predicted_value,
          fp.confidence_lower, fp.confidence_upper
        FROM forecast_predictions fp
        WHERE fp.actual_value IS NULL
          AND fp.prediction_date < CURRENT_DATE
          AND fp.prediction_date >= CURRENT_DATE - INTERVAL '60 days'
        ORDER BY fp.prediction_date ASC
        LIMIT 500`
      );

      let measured = 0;
      let skipped = 0;
      const errors: string[] = [];

      for (const pred of pendingPredictions.rows) {
        try {
          // Get actual value for this date/metric/org
          const actualResult = await client.query<{ actual_value: string }>(
            `SELECT COALESCE(SUM(metric_value), 0) as actual_value
             FROM normalized_metrics_unified
             WHERE org_id = $1
               AND metric_type = $2
               AND date = $3::date
               ${pred.platform ? "AND platform = $4" : ""}`,
            pred.platform
              ? [
                  pred.org_id,
                  pred.metric_type,
                  pred.prediction_date,
                  pred.platform,
                ]
              : [pred.org_id, pred.metric_type, pred.prediction_date]
          );

          const actualValue = parseFloat(
            actualResult.rows[0]?.actual_value || "0"
          );

          // Skip if no actual data
          if (actualValue === 0) {
            skipped++;
            continue;
          }

          const predictedValue = parseFloat(pred.predicted_value);
          const absoluteError = Math.abs(actualValue - predictedValue);
          const percentageError =
            actualValue !== 0
              ? (absoluteError / actualValue) * 100
              : predictedValue !== 0
                ? 100
                : 0;

          // Update prediction with actual value and error
          await client.query(
            `UPDATE forecast_predictions
             SET actual_value = $2,
                 absolute_error = $3,
                 percentage_error = $4,
                 outcome_recorded_at = NOW()
             WHERE id = $1`,
            [pred.id, actualValue, absoluteError, percentageError]
          );

          measured++;
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Unknown error";
          errors.push(`Pred ${pred.id}: ${msg}`);
        }
      }

      // Recalculate model performance stats
      let performanceUpdated = 0;
      if (measured > 0) {
        const perfResult = await client.query<{ rows_updated: number }>(
          `SELECT calculate_forecast_model_performance() as rows_updated`
        );
        performanceUpdated = perfResult.rows[0]?.rows_updated ?? 0;
      }

      // Get summary of best models
      const bestModelsResult = await client.query<{
        metric_type: string;
        model_type: string;
        mape: string;
      }>(
        `SELECT DISTINCT ON (metric_type)
          metric_type, model_type, mape
        FROM forecast_model_performance
        WHERE industry IS NULL
          AND platform IS NULL
          AND horizon_bucket = '1-7'
          AND performance_rank = 1
        ORDER BY metric_type, mape ASC`
      );

      const bestModels = bestModelsResult.rows.reduce(
        (acc, row) => {
          acc[row.metric_type] = {
            model: row.model_type,
            mape: parseFloat(row.mape).toFixed(1) + "%",
          };
          return acc;
        },
        {} as Record<string, { model: string; mape: string }>
      );

      return {
        pending: pendingPredictions.rows.length,
        measured,
        skipped,
        performanceUpdated,
        bestModels,
        errors: errors.length > 0 ? errors.slice(0, 5) : undefined,
      };
    });

    const duration = Date.now() - start;

    console.log("[cron/measure-forecast-accuracy] Complete:", {
      ...result,
      duration_ms: duration,
    });

    return res.status(200).json({
      ok: true,
      ...result,
      duration_ms: duration,
    });
  } catch (error) {
    console.error("[cron/measure-forecast-accuracy] Failed:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return res.status(500).json({ error: message });
  }
}
