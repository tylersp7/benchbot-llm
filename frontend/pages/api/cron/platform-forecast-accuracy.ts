/**
 * Cron Job: Platform Forecast Accuracy Processing
 *
 * Runs periodically to:
 * 1. Find pending platform_forecast_accuracy_samples where target period has passed
 * 2. Query actual values from normalized_metrics_unified
 * 3. Calculate accuracy metrics (MAPE, sMAPE, CRPS, coverage)
 * 4. Update samples with computed accuracy
 *
 * Schedule: Run daily after actuals are typically available
 * Recommended: 6:00 AM UTC (allows overnight ETL to complete)
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { processPlatformForecastAccuracy } from "@/lib/server/platform-forecast-accuracy";

interface CronResponse {
  success: boolean;
  processed?: number;
  completed?: number;
  skipped?: number;
  errors?: string[];
  error?: string;
  duration_ms?: number;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<CronResponse>
) {
  // Only allow POST or GET for cron jobs
  if (req.method !== "POST" && req.method !== "GET") {
    return res
      .status(405)
      .json({ success: false, error: "Method not allowed" });
  }

  // Verify cron secret for production
  const cronSecret = req.headers["x-cron-secret"] || req.query.cron_secret;
  const expectedSecret = process.env.CRON_SECRET;

  if (expectedSecret && cronSecret !== expectedSecret) {
    return res.status(401).json({ success: false, error: "Unauthorized" });
  }

  const startTime = Date.now();

  try {
    const result = await processPlatformForecastAccuracy();

    const duration = Date.now() - startTime;

    console.log(
      `[platform-forecast-accuracy] Processed: ${result.processed}, ` +
        `Completed: ${result.completed}, Skipped: ${result.skipped}, ` +
        `Duration: ${duration}ms`
    );

    if (result.errors.length > 0) {
      console.warn("[platform-forecast-accuracy] Errors:", result.errors);
    }

    return res.status(200).json({
      success: true,
      processed: result.processed,
      completed: result.completed,
      skipped: result.skipped,
      errors: result.errors.length > 0 ? result.errors : undefined,
      duration_ms: duration,
    });
  } catch (error) {
    console.error("[platform-forecast-accuracy] Error:", error);

    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : "Internal server error",
      duration_ms: Date.now() - startTime,
    });
  }
}
