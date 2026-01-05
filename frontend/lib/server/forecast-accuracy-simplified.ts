/**
 * Forecast Accuracy Tracking for Simplified Dashboard
 * Compares forecast_snapshots predictions with actual metrics
 * and stores results in forecast_accuracy table.
 */
import { withPgClient } from "@/lib/server/db";
import { createLogger } from "@/lib/logger";

export interface ForecastAccuracyResult {
  processed: number;
  completed: number;
  skipped: number;
  errors: number;
}

interface ForecastSnapshot {
  id: string;
  org_id: string;
  metric_key: string;
  source_type: string;
  forecast_horizon_days: number;
  generated_at: Date;
  forecast_start_date: Date;
  forecast_end_date: Date;
  forecast_values_json: {
    projection?: string;
    value?: number;
    trend?: string;
  };
  confidence_score: number | null;
}

/**
 * Process forecast accuracy for all matured forecast snapshots
 */
export async function processForecastAccuracySimplified(): Promise<ForecastAccuracyResult> {
  const logger = createLogger();
  logger.setContext("service", "forecast-accuracy-simplified");

  return withPgClient(async client => {
    await client.query("BEGIN");

    try {
      // Find all forecast snapshots that have matured (end date <= today)
      // and haven't been processed yet (no entry in forecast_accuracy)
      const snapshots = await client.query<ForecastSnapshot>(
        `SELECT fs.id, fs.org_id, fs.metric_key, fs.source_type,
                fs.forecast_horizon_days, fs.generated_at,
                fs.forecast_start_date, fs.forecast_end_date,
                fs.forecast_values_json, fs.confidence_score
         FROM forecast_snapshots fs
         LEFT JOIN forecast_accuracy fa ON fa.forecast_snapshot_id = fs.id
         WHERE fs.forecast_end_date <= CURRENT_DATE
           AND fa.id IS NULL
         ORDER BY fs.generated_at ASC
         LIMIT 100`
      );

      if (snapshots.rows.length === 0) {
        await client.query("COMMIT");
        logger.info("No matured forecasts to process");
        return { processed: 0, completed: 0, skipped: 0, errors: 0 };
      }

      let completed = 0;
      let skipped = 0;
      let errors = 0;

      for (const snapshot of snapshots.rows) {
        try {
          // Get the predicted value from the snapshot
          const predictedValue = snapshot.forecast_values_json?.value;

          if (predictedValue === undefined || predictedValue === null) {
            skipped++;
            continue;
          }

          // Get actual values from normalized_metrics_unified for the forecast period
          const metricColumn = getMetricColumn(snapshot.metric_key);
          if (!metricColumn) {
            logger.warn("Unknown metric key", {
              context: { metricKey: snapshot.metric_key },
            });
            skipped++;
            continue;
          }

          const actualResult = await client.query<{ actual_value: string }>(
            `SELECT COALESCE(SUM(${metricColumn}), 0) as actual_value
             FROM normalized_metrics_unified
             WHERE org_id = $1
               AND day >= $2
               AND day <= $3`,
            [
              snapshot.org_id,
              snapshot.forecast_start_date,
              snapshot.forecast_end_date,
            ]
          );

          const actualValue = Number(actualResult.rows[0]?.actual_value ?? 0);

          // Calculate error metrics
          const errorAbsolute = Math.abs(actualValue - predictedValue);
          const errorPercentage =
            actualValue !== 0
              ? (errorAbsolute / actualValue) * 100
              : predictedValue !== 0
                ? 100
                : 0;

          // Calculate additional error metrics
          const mape = actualValue !== 0 ? errorPercentage : null;
          const smape =
            actualValue + predictedValue !== 0
              ? (200 * errorAbsolute) /
                (Math.abs(actualValue) + Math.abs(predictedValue))
              : null;

          // Insert into forecast_accuracy
          await client.query(
            `INSERT INTO forecast_accuracy (
              org_id, metric_key, source_type, horizon_days,
              forecast_snapshot_id, forecast_generated_at,
              actual_window_start, actual_window_end,
              predicted_value, actual_value,
              error_absolute, error_percentage, error_metrics_json
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb)`,
            [
              snapshot.org_id,
              snapshot.metric_key,
              snapshot.source_type,
              snapshot.forecast_horizon_days,
              snapshot.id,
              snapshot.generated_at,
              snapshot.forecast_start_date,
              snapshot.forecast_end_date,
              predictedValue,
              actualValue,
              errorAbsolute,
              errorPercentage,
              JSON.stringify({
                mape,
                smape,
                trend_predicted: snapshot.forecast_values_json?.trend,
                confidence_at_prediction: snapshot.confidence_score,
              }),
            ]
          );

          completed++;
          logger.debug("Processed forecast accuracy", {
            context: {
              snapshotId: snapshot.id,
              orgId: snapshot.org_id,
              metric: snapshot.metric_key,
              predicted: predictedValue,
              actual: actualValue,
              errorPct: errorPercentage.toFixed(2),
            },
          });
        } catch (err) {
          errors++;
          logger.error(
            "Error processing forecast snapshot",
            err instanceof Error ? err : new Error(String(err)),
            { context: { snapshotId: snapshot.id } }
          );
        }
      }

      await client.query("COMMIT");

      logger.info("Forecast accuracy processing complete", {
        context: {
          processed: snapshots.rows.length,
          completed,
          skipped,
          errors,
        },
      });

      return {
        processed: snapshots.rows.length,
        completed,
        skipped,
        errors,
      };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  });
}

/**
 * Map metric key to database column name
 */
function getMetricColumn(metricKey: string): string | null {
  const mapping: Record<string, string> = {
    spend: "spend",
    revenue: "revenue",
    conversions: "conversions",
    clicks: "clicks",
    impressions: "impressions",
    leads: "conversions", // Leads often map to conversions
  };

  return mapping[metricKey.toLowerCase()] ?? null;
}

/**
 * Get forecast accuracy statistics for an organization
 */
export async function getForecastAccuracyStats(
  orgId: string,
  options: {
    metricKey?: string;
    daysBack?: number;
  } = {}
): Promise<{
  averageMape: number | null;
  averageErrorPercentage: number | null;
  totalForecasts: number;
  accurateForecasts: number; // Within 20% error
  accuracyRate: number;
}> {
  return withPgClient(async client => {
    const params: unknown[] = [orgId];
    let whereClause = "org_id = $1";
    let paramIndex = 2;

    if (options.metricKey) {
      whereClause += ` AND metric_key = $${paramIndex}`;
      params.push(options.metricKey);
      paramIndex++;
    }

    if (options.daysBack) {
      whereClause += ` AND computed_at >= CURRENT_DATE - make_interval(days => $${paramIndex})`;
      params.push(options.daysBack);
      paramIndex++;
    }

    const result = await client.query<{
      avg_mape: string | null;
      avg_error_pct: string | null;
      total_forecasts: string;
      accurate_forecasts: string;
    }>(
      `SELECT
         AVG((error_metrics_json->>'mape')::numeric) as avg_mape,
         AVG(error_percentage) as avg_error_pct,
         COUNT(*) as total_forecasts,
         COUNT(*) FILTER (WHERE error_percentage <= 20) as accurate_forecasts
       FROM forecast_accuracy
       WHERE ${whereClause}`,
      params
    );

    const row = result.rows[0];
    const totalForecasts = parseInt(row?.total_forecasts ?? "0", 10);
    const accurateForecasts = parseInt(row?.accurate_forecasts ?? "0", 10);

    return {
      averageMape: row?.avg_mape ? Number(row.avg_mape) : null,
      averageErrorPercentage: row?.avg_error_pct
        ? Number(row.avg_error_pct)
        : null,
      totalForecasts,
      accurateForecasts,
      accuracyRate:
        totalForecasts > 0 ? (accurateForecasts / totalForecasts) * 100 : 0,
    };
  });
}
