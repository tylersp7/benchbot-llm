/**
 * Forecast Instrumentation & Observability Hooks
 *
 * REASONING:
 * Provides observability for forecast operations by logging metrics to the database.
 * Enables real-time monitoring, performance tracking, and accuracy degradation alerts.
 *
 * DESIGN DECISIONS:
 * - Async, non-blocking metric logging (failures don't affect forecast execution)
 * - Org-scoped security enforced at database level
 * - Integrates with telemetry service for aggregated analytics
 * - Supports foundation model usage tracking
 */

import { withPgClient } from "./db";
import { createLogger } from "../logger";
import type { TrendProjection } from "../forecasting";

const logger = createLogger();
export const forecastLogger = logger;

// ============================================================================
// Types
// ============================================================================

export interface ForecastInstrumentationData {
  runId?: string; // Optional link to forecast_runs table
  orgId: string;
  metric: string; // 'Leads', 'Conversions', 'Spend', etc.
  modelUsed: string; // 'SES', 'Holt', 'ARIMA', 'Croston', 'Foundation', 'Ensemble'
  mae?: number;
  rmse?: number;
  smape?: number;
  runtimeMs?: number;
  augmentPolicy?: string; // 'none', 'basic', 'noise', 'bootstrapped', 'synthetic'
  seriesLength?: number;
  horizonDays?: number;
  campaignId?: string; // Optional campaign identifier
}

export interface ModelHistoryData {
  orgId: string;
  campaignId?: string;
  metric: string;
  modelUsed: string;
  mae?: number;
  rmse?: number;
  smape?: number;
  dataQualityScore?: number;
  sampleSize?: number;
  intermittentFlag?: boolean;
  notes?: string;
}

// ============================================================================
// Instrumentation Functions
// ============================================================================

/**
 * Log forecast execution metrics to database
 *
 * @param data - Forecast metrics to log
 * @returns Promise that resolves when logging completes (non-blocking)
 */
export async function logForecastMetrics(
  data: ForecastInstrumentationData
): Promise<void> {
  try {
    await withPgClient(async (client) => {
      await client.query(
        `
        INSERT INTO forecast_metrics (
          run_id, org_id, metric, model_used,
          mae, rmse, smape, runtime_ms,
          augment_policy, series_length, horizon_days,
          forecast_date, created_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW(), NOW())
        `,
        [
          data.runId || null,
          data.orgId,
          data.metric,
          data.modelUsed,
          data.mae || null,
          data.rmse || null,
          data.smape || null,
          data.runtimeMs || null,
          data.augmentPolicy || "none",
          data.seriesLength || null,
          data.horizonDays || null,
        ]
      );
    });

    logger.info("Forecast metrics logged", {
      context: {
        orgId: data.orgId,
        metric: data.metric,
        model: data.modelUsed,
        mae: data.mae,
        runtimeMs: data.runtimeMs,
      },
      tags: ["forecasting", "observability"],
    });
  } catch (error) {
    // Log error but don't throw - instrumentation failures shouldn't affect forecast execution
    logger.error(
      "Failed to log forecast metrics",
      error as Error,
      {
        context: { orgId: data.orgId, metric: data.metric },
        tags: ["forecasting", "observability", "error"],
      }
    );
  }
}

/**
 * Log model performance history for tracking over time
 *
 * @param data - Model history data to log
 * @returns Promise that resolves when logging completes (non-blocking)
 */
export async function logModelHistory(
  data: ModelHistoryData
): Promise<void> {
  try {
    await withPgClient(async (client) => {
      await client.query(
        `
        INSERT INTO model_history (
          org_id, campaign_id, metric, model_used,
          mae, rmse, smape, data_quality_score,
          sample_size, intermittent_flag, notes,
          retrain_date, created_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW(), NOW())
        `,
        [
          data.orgId,
          data.campaignId || null,
          data.metric,
          data.modelUsed,
          data.mae || null,
          data.rmse || null,
          data.smape || null,
          data.dataQualityScore || null,
          data.sampleSize || null,
          data.intermittentFlag || false,
          data.notes || null,
        ]
      );
    });

    logger.info("Model history logged", {
      context: {
        orgId: data.orgId,
        campaignId: data.campaignId,
        metric: data.metric,
        model: data.modelUsed,
        mae: data.mae,
      },
      tags: ["forecasting", "model-history", "observability"],
    });
  } catch (error) {
    logger.error(
      "Failed to log model history",
      error as Error,
      {
        context: { orgId: data.orgId, metric: data.metric },
        tags: ["forecasting", "model-history", "error"],
      }
    );
  }
}

/**
 * Extract instrumentation data from TrendProjection for logging
 *
 * @param projection - TrendProjection from forecasting system
 * @param orgId - Organization ID
 * @param runtimeMs - Optional runtime in milliseconds
 * @returns ForecastInstrumentationData ready for logging
 */
export function extractInstrumentationFromProjection(
  projection: TrendProjection,
  orgId: string,
  runtimeMs?: number
): ForecastInstrumentationData {
  // Determine model used from projection metadata
  let modelUsed = projection.method || "unknown";
  if (projection.diagnostics?.foundationModel) {
    modelUsed = `Foundation:${projection.diagnostics.foundationModel.provider}`;
  } else if (projection.diagnostics?.transferLearning) {
    modelUsed = "TransferLearning";
  } else if (projection.diagnostics?.ensemble) {
    modelUsed = `Ensemble:${projection.diagnostics.ensemble.method1}+${projection.diagnostics.ensemble.method2}`;
  }

  return {
    orgId,
    metric: projection.metric_name,
    modelUsed,
    mae: projection.backtest?.mae,
    smape: projection.backtest?.sMAPE,
    runtimeMs: runtimeMs || projection.diagnostics?.foundationModel?.latencyMs,
    seriesLength: projection.projected_values.length,
    horizonDays: projection.period === "7_day" ? 7 : projection.period === "14_day" ? 14 : 30,
  };
}

/**
 * Batch log multiple forecast projections at once
 *
 * @param projections - Array of TrendProjections
 * @param orgId - Organization ID
 * @param totalRuntimeMs - Total runtime for all projections
 * @returns Promise that resolves when all logging completes
 */
export async function logForecastBatch(
  projections: TrendProjection[],
  orgId: string,
  totalRuntimeMs?: number
): Promise<void> {
  const avgRuntimeMs = totalRuntimeMs
    ? Math.round(totalRuntimeMs / projections.length)
    : undefined;

  // Log all projections in parallel (non-blocking)
  await Promise.allSettled(
    projections.map((projection) => {
      const data = extractInstrumentationFromProjection(
        projection,
        orgId,
        avgRuntimeMs
      );
      return logForecastMetrics(data);
    })
  );

  logger.info("Forecast batch logged", {
    context: {
      orgId,
      projectionCount: projections.length,
      totalRuntimeMs,
    },
    tags: ["forecasting", "observability", "batch"],
  });
}
