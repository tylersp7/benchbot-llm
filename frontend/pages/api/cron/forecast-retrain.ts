/**
 * Forecast Retraining Cron Endpoint
 *
 * SPEC: BenchBot_Forecast_Enhancements_Spec.md - Section 3
 * PURPOSE: Automated daily/weekly model retraining and performance tracking
 *
 * SCHEDULE:
 * - Daily: 04:00 UTC (incremental retrain for new data)
 * - Weekly: Sunday 04:00 UTC (full retrain with error threshold checks)
 *
 * SECURITY: Requires X-Cron-Token header for authentication
 * INTEGRATION: Logs results to model_history table
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { validateCronRequest } from "@/lib/cron-middleware";
import {
  retrainAllActiveSeries,
  type RetrainingTrigger,
  type AugmentationPolicy,
} from "@/lib/server/forecast-retraining";
import { withPgClient } from "@/lib/server/db";
import { createLogger } from "@/lib/logger";

export interface ForecastRetrainResponse {
  success: boolean;
  trigger: RetrainingTrigger;
  orgs_processed: number;
  series_retrained: number;
  total_improvements: number;
  average_mae_improvement: number;
  errors: string[];
  duration_ms: number;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<ForecastRetrainResponse | { error: string }>
) {
  const logger = createLogger();
  logger.setContext("route", "api/cron/forecast-retrain");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  // Validate cron token
  try {
    validateCronRequest(req);
  } catch (error) {
    const err = error as { status?: number; message?: string };
    return res
      .status(err.status ?? 401)
      .json({ error: err.message ?? "Unauthorized" });
  }

  const startTime = Date.now();

  try {
    // Parse request body for trigger type and augmentation policy
    const {
      trigger = "scheduled_daily",
      augment_policy = "none",
      org_id,
    } = req.body as {
      trigger?: RetrainingTrigger;
      augment_policy?: AugmentationPolicy;
      org_id?: string; // Optional: retrain specific org only
    };

    logger.info("Starting forecast retraining", {
      context: { trigger, augmentPolicy: augment_policy },
      tags: ["cron", "forecast-retrain", "start"],
    });

    // Fetch all active orgs (or specific org if provided)
    const activeOrgs = await getActiveOrgs(org_id);

    if (activeOrgs.length === 0) {
      logger.info("No active organizations found for retraining", {
        tags: ["cron", "forecast-retrain", "noop"],
      });
      return res.status(200).json({
        success: true,
        trigger,
        orgs_processed: 0,
        series_retrained: 0,
        total_improvements: 0,
        average_mae_improvement: 0,
        errors: [],
        duration_ms: Date.now() - startTime,
      });
    }

    let totalSeriesRetrained = 0;
    let totalImprovements = 0;
    let sumMaeImprovement = 0;
    const errors: string[] = [];

    // Retrain all active series for each org
    for (const orgId of activeOrgs) {
      try {
        logger.info("Retraining series for organization", {
          context: { orgId },
          tags: ["cron", "forecast-retrain", "org-start"],
        });

        const results = await retrainAllActiveSeries(
          orgId,
          trigger,
          augment_policy
        );

        totalSeriesRetrained += results.length;

        // Count improvements (positive improvement_percent)
        const improvements = results.filter(r => r.improvement_percent > 0);
        totalImprovements += improvements.length;

        // Sum MAE improvements
        sumMaeImprovement += results.reduce(
          (sum, r) => sum + r.improvement_percent,
          0
        );

        logger.info("Organization retraining completed", {
          context: {
            orgId,
            seriesRetrained: results.length,
            improvements: improvements.length,
          },
          tags: ["cron", "forecast-retrain", "org-complete"],
        });
      } catch (error) {
        const errorMsg = `Failed to retrain org ${orgId}: ${error instanceof Error ? error.message : String(error)}`;
        logger.error(
          "Organization retraining failed",
          error instanceof Error ? error : undefined,
          {
            context: { orgId },
            tags: ["cron", "forecast-retrain", "error"],
          }
        );
        errors.push(errorMsg);
      }
    }

    const averageMaeImprovement =
      totalSeriesRetrained > 0 ? sumMaeImprovement / totalSeriesRetrained : 0;

    const duration = Date.now() - startTime;

    logger.info("Forecast retraining completed", {
      context: {
        seriesRetrained: totalSeriesRetrained,
        improvements: totalImprovements,
        averageMaeImprovement,
        durationMs: duration,
        orgsProcessed: activeOrgs.length,
      },
      tags: ["cron", "forecast-retrain", "complete"],
    });

    return res.status(200).json({
      success: true,
      trigger,
      orgs_processed: activeOrgs.length,
      series_retrained: totalSeriesRetrained,
      total_improvements: totalImprovements,
      average_mae_improvement: averageMaeImprovement,
      errors,
      duration_ms: duration,
    });
  } catch (error) {
    logger.error(
      "Forecast retraining cron failed",
      error instanceof Error ? error : undefined,
      {
        tags: ["cron", "forecast-retrain", "fatal"],
      }
    );
    return res.status(500).json({
      error:
        error instanceof Error ? error.message : "Failed to retrain forecasts",
    });
  }
}

/**
 * Fetch all active organizations (organizations with recent data)
 */
async function getActiveOrgs(orgId?: string): Promise<string[]> {
  return withPgClient(async client => {
    if (orgId) {
      // Return specific org if provided
      return [orgId];
    }

    // Fetch all orgs with data in last 30 days
    const result = await client.query(
      `SELECT DISTINCT org_id
       FROM facts_daily
       WHERE fact_date >= NOW() - INTERVAL '30 days'
       ORDER BY org_id`
    );

    return result.rows.map(row => row.org_id);
  });
}
