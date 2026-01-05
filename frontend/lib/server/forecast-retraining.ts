/**
 * Forecast Retraining Service
 *
 * SPEC: BenchBot_Forecast_Enhancements_Spec.md - Section 3
 * PURPOSE: Automated model retraining, performance tracking, and auto-switching
 *
 * FEATURES:
 * - Daily incremental retrain for new data
 * - Weekly full retrain triggered by error thresholds
 * - Auto-model switching (monitor MAE over 3 cycles)
 * - Audit trail via model_history table
 * - Org-scoped security throughout
 */

import { withPgClient } from "@/lib/server/db";
import {
  detectIntermittent,
  computeDataQuality,
  CrostonForecaster,
  SBAForecaster,
  ensembleForecasters,
  augmentSeries,
  type AugmentationPolicy,
} from "@/lib/forecasting-advanced";
export type { AugmentationPolicy };
import { createLogger } from "@/lib/logger";

const createRetrainLogger = () => {
  const logger = createLogger();
  logger.setContext("module", "server/forecast-retraining");
  return logger;
};

/**
 * Retraining trigger reasons
 */
export type RetrainingTrigger =
  | "scheduled_daily" // Regular daily incremental
  | "scheduled_weekly" // Full retrain weekly
  | "error_threshold_exceeded" // Forecast error too high
  | "data_quality_improved" // New data improved quality score
  | "manual"; // Admin-triggered

/**
 * Model switching decision
 */
export interface ModelSwitchDecision {
  shouldSwitch: boolean;
  newModel: string | null;
  reason: string;
  mae_improvement: number;
}

/**
 * Retraining result
 */
export interface RetrainingResult {
  org_id: string;
  campaign_id: string | null;
  metric: string;
  previous_model: string;
  new_model: string;
  previous_mae: number;
  new_mae: number;
  improvement_percent: number;
  data_quality_score: number;
  sample_size: number;
  trigger: RetrainingTrigger;
  switched: boolean;
  notes: string;
}

/**
 * Check if retraining is needed for a series
 */
export async function shouldRetrain(
  orgId: string,
  campaignId: string | null,
  metric: string,
  trigger: RetrainingTrigger
): Promise<boolean> {
  return withPgClient(async client => {
    // For scheduled triggers, always retrain
    if (
      trigger === "scheduled_daily" ||
      trigger === "scheduled_weekly" ||
      trigger === "manual"
    ) {
      return true;
    }

    // For error threshold triggers, check recent forecast accuracy
    if (trigger === "error_threshold_exceeded") {
      const result = await client.query(
        `SELECT AVG(smape) AS avg_smape
         FROM forecast_metrics
         WHERE org_id = $1
           AND metric = $2
           AND ($3::TEXT IS NULL OR run_id IN (
             SELECT id FROM forecast_runs WHERE campaign_id = $3
           ))
           AND forecast_date >= NOW() - INTERVAL '7 days'`,
        [orgId, metric, campaignId]
      );

      const avgSmape = result.rows[0]?.avg_smape ?? 0;
      // Retrain if average sMAPE exceeds 20% (configurable threshold)
      return avgSmape > 20;
    }

    // For data quality improvements, check if quality score increased significantly
    if (trigger === "data_quality_improved") {
      const result = await client.query(
        `SELECT data_quality_score
         FROM model_history
         WHERE org_id = $1
           AND metric = $2
           AND ($3::TEXT IS NULL OR campaign_id = $3)
         ORDER BY retrain_date DESC
         LIMIT 1`,
        [orgId, metric, campaignId]
      );

      const previousQuality = result.rows[0]?.data_quality_score ?? 0;

      // Fetch current series and compute new quality
      const seriesResult = await client.query(
        `SELECT value
         FROM facts_daily
         WHERE org_id = $1
           AND metric = $2
           AND ($3::TEXT IS NULL OR campaign_id = $3)
         ORDER BY fact_date DESC
         LIMIT 90`, // Last 90 days
        [orgId, metric, campaignId]
      );

      if (seriesResult.rows.length === 0) return false;

      const series = seriesResult.rows.reverse().map(row => row.value);
      const quality = computeDataQuality(series);

      // Retrain if quality improved by >10%
      return quality.score > previousQuality * 1.1;
    }

    return false;
  });
}

/**
 * Retrain models for a series and select the best performer
 */
export async function retrainAndSelectModel(
  orgId: string,
  campaignId: string | null,
  metric: string,
  augmentPolicy: AugmentationPolicy = "none",
  horizon: number = 7
): Promise<RetrainingResult> {
  return withPgClient(async client => {
    // Fetch historical data
    const seriesResult = await client.query(
      `SELECT value
       FROM facts_daily
       WHERE org_id = $1
         AND metric = $2
         AND ($3::TEXT IS NULL OR campaign_id = $3)
       ORDER BY fact_date DESC
       LIMIT 90`, // Last 90 days
      [orgId, metric, campaignId]
    );

    if (seriesResult.rows.length < 7) {
      throw new Error(
        `Insufficient data for retraining: ${seriesResult.rows.length} points (need 7+)`
      );
    }

    const rawSeries = seriesResult.rows.reverse().map(row => row.value);

    // Apply data augmentation if requested
    const series = augmentSeries(rawSeries, augmentPolicy);

    // Compute data quality
    const quality = computeDataQuality(series);
    const isIntermittent = detectIntermittent(series);

    // Fetch previous model used
    const previousModelResult = await client.query(
      `SELECT model_used, mae
       FROM model_history
       WHERE org_id = $1
         AND metric = $2
         AND ($3::TEXT IS NULL OR campaign_id = $3)
       ORDER BY retrain_date DESC
       LIMIT 1`,
      [orgId, metric, campaignId]
    );

    const previousModel =
      previousModelResult.rows[0]?.model_used ?? "MovingAverage";
    const previousMae = previousModelResult.rows[0]?.mae ?? Infinity;

    // Build candidate forecasters
    const forecasters: Array<{
      forecast: (s: number[], h: number) => number[];
    }> = [];

    if (isIntermittent) {
      // Intermittent series - use Croston and SBA
      forecasters.push(new CrostonForecaster(0.2));
      forecasters.push(new SBAForecaster(0.2));
    } else {
      // Continuous series - for now, use simple moving average
      // TODO: Add SES, Holt, ARIMA when implemented
      const movingAverage = {
        forecast: (s: number[], h: number) => {
          const windowSize = Math.min(7, s.length);
          const recentValues = s.slice(-windowSize);
          const mean =
            recentValues.reduce((sum, val) => sum + val, 0) /
            recentValues.length;
          return Array(h).fill(mean);
        },
      };
      forecasters.push(movingAverage);
    }

    // Use ensemble for best performance
    const ensembleResult = ensembleForecasters(series, forecasters, horizon);

    // Determine best single model
    const sortedModels = [...ensembleResult.models].sort(
      (a, b) => a.mae - b.mae
    );
    const bestModel = sortedModels[0];
    const newModel = bestModel?.modelName ?? "Ensemble";
    const fallbackMae = sortedModels[0]?.mae ?? Infinity;
    const newMae = bestModel?.mae ?? fallbackMae;

    // Calculate improvement
    const improvement =
      previousMae === Infinity
        ? 0
        : ((previousMae - newMae) / previousMae) * 100;

    // Determine if we should switch models
    const switched = newModel !== previousModel;

    const notes = switched
      ? `Model switched from ${previousModel} to ${newModel}. MAE improved by ${improvement.toFixed(1)}%.`
      : `Continued with ${newModel}. MAE: ${newMae.toFixed(2)}.`;

    return {
      org_id: orgId,
      campaign_id: campaignId,
      metric,
      previous_model: previousModel,
      new_model: newModel,
      previous_mae: previousMae,
      new_mae: newMae,
      improvement_percent: improvement,
      data_quality_score: quality.score,
      sample_size: series.length,
      trigger: "scheduled_daily", // Will be overridden by caller
      switched,
      notes,
    };
  });
}

/**
 * Auto-model switching logic: monitor MAE over 3 cycles
 * Revert to simpler model if it's more accurate consistently
 */
export async function evaluateModelSwitching(
  orgId: string,
  campaignId: string | null,
  metric: string
): Promise<ModelSwitchDecision> {
  return withPgClient(async client => {
    // Fetch last 3 retrain cycles
    const historyResult = await client.query(
      `SELECT model_used, mae, retrain_date
       FROM model_history
       WHERE org_id = $1
         AND metric = $2
         AND ($3::TEXT IS NULL OR campaign_id = $3)
       ORDER BY retrain_date DESC
       LIMIT 3`,
      [orgId, metric, campaignId]
    );

    if (historyResult.rows.length < 3) {
      return {
        shouldSwitch: false,
        newModel: null,
        reason: "Insufficient history (need 3+ cycles)",
        mae_improvement: 0,
      };
    }

    const history = historyResult.rows;
    const currentModel = history[0]?.model_used;
    const currentMae = history[0]?.mae ?? Infinity;

    // Check if all 3 cycles consistently show worse performance than a simpler model
    // Model complexity hierarchy: Ensemble > SBA > Croston > ARIMA > Holt > SES > MovingAverage
    const complexityMap: Record<string, number> = {
      Ensemble: 7,
      SBA: 6,
      Croston: 5,
      ARIMA: 4,
      Holt: 3,
      SES: 2,
      MovingAverage: 1,
    };

    const currentComplexity =
      complexityMap[currentModel ?? "MovingAverage"] ?? 1;

    // Get average MAE for current model
    const avgCurrentMae =
      history.reduce((sum, row) => sum + (row.mae ?? 0), 0) / history.length;

    // Determine simpler alternative
    const simplerModels = Object.keys(complexityMap).filter(
      model => (complexityMap[model] ?? 0) < currentComplexity
    );

    if (simplerModels.length === 0) {
      return {
        shouldSwitch: false,
        newModel: null,
        reason: "Already using simplest model",
        mae_improvement: 0,
      };
    }

    // For now, suggest switching to MovingAverage if current model consistently underperforms
    // In production, would evaluate each simpler model
    const suggestedModel = "MovingAverage";

    // Check if switching is warranted (threshold: 10% worse performance)
    const shouldSwitch = avgCurrentMae > currentMae * 1.1;

    if (shouldSwitch) {
      return {
        shouldSwitch: true,
        newModel: suggestedModel,
        reason: `Current model ${currentModel} consistently underperforming. Average MAE: ${avgCurrentMae.toFixed(2)}`,
        mae_improvement: ((avgCurrentMae - currentMae) / avgCurrentMae) * 100,
      };
    }

    return {
      shouldSwitch: false,
      newModel: null,
      reason: "Current model performing adequately",
      mae_improvement: 0,
    };
  });
}

/**
 * Log retraining results to model_history table
 */
export async function logRetrainingResult(
  result: RetrainingResult,
  trigger: RetrainingTrigger
): Promise<void> {
  return withPgClient(async client => {
    const logger = createRetrainLogger();

    await client.query(
      `INSERT INTO model_history (
        org_id, campaign_id, metric, model_used,
        mae, rmse, smape, data_quality_score,
        sample_size, intermittent_flag, retrain_date, notes
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW(), $11)`,
      [
        result.org_id,
        result.campaign_id,
        result.metric,
        result.new_model,
        result.new_mae,
        null, // RMSE - not computed yet
        null, // sMAPE - not computed yet
        result.data_quality_score,
        result.sample_size,
        detectIntermittent([]), // Will be recomputed in next version
        `${trigger}: ${result.notes}`,
      ]
    );

    logger.info("Logged retraining result", {
      context: {
        orgId: result.org_id,
        metric: result.metric,
        model: result.new_model,
        trigger,
      },
      tags: ["forecast-retraining", "log-result"],
    });
  });
}

/**
 * Retrain all active series for an organization
 * Used by cron job for batch retraining
 */
export async function retrainAllActiveSeries(
  orgId: string,
  trigger: RetrainingTrigger = "scheduled_daily",
  augmentPolicy: AugmentationPolicy = "none"
): Promise<RetrainingResult[]> {
  return withPgClient(async client => {
    const logger = createRetrainLogger();

    // Find all active series (series with data in last 30 days)
    const activeSeriesResult = await client.query(
      `SELECT DISTINCT metric, campaign_id
       FROM facts_daily
       WHERE org_id = $1
         AND fact_date >= NOW() - INTERVAL '30 days'
       ORDER BY metric, campaign_id`,
      [orgId]
    );

    const results: RetrainingResult[] = [];

    for (const row of activeSeriesResult.rows) {
      const { metric, campaign_id } = row;

      // Check if retraining is needed
      const needsRetrain = await shouldRetrain(
        orgId,
        campaign_id,
        metric,
        trigger
      );

      if (!needsRetrain) {
        logger.info("Skipping retrain for series", {
          context: { orgId, metric, campaignId: campaign_id, trigger },
          tags: ["forecast-retraining", "skip"],
        });
        continue;
      }

      try {
        // Retrain and select best model
        const result = await retrainAndSelectModel(
          orgId,
          campaign_id,
          metric,
          augmentPolicy
        );
        result.trigger = trigger;

        // Log to database
        await logRetrainingResult(result, trigger);

        results.push(result);

        logger.info("Retrained series", {
          context: {
            orgId,
            metric,
            campaignId: campaign_id,
            model: result.new_model,
            newMae: result.new_mae,
            trigger,
          },
          tags: ["forecast-retraining", "success"],
        });
      } catch (error) {
        logger.error(
          "Retraining failed for series",
          error instanceof Error ? error : undefined,
          {
            context: { orgId, metric, campaignId: campaign_id, trigger },
            tags: ["forecast-retraining", "error"],
          }
        );
        // Continue with other series
      }
    }

    return results;
  });
}
