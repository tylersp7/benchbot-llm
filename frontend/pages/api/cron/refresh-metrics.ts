import type { NextApiRequest, NextApiResponse } from "next";
import {
  validateCronRequest,
  createCronTimer,
  validateCronMethod,
} from "@/lib/cron-middleware";
import { runRefreshMetricsJob } from "../maintenance/refresh-metrics";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  // Validate HTTP method
  if (!validateCronMethod(req)) {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  // Validate authorization
  const auth = validateCronRequest(req);
  if (!auth.authorized) {
    return res
      .status(auth.status)
      .json({ error: auth.error ?? "Unauthorized" });
  }

  // Start timer for duration tracking
  const timer = createCronTimer();

  try {
    const { jobId } = await runRefreshMetricsJob();
    const duration = timer.getResult();

    // Log completion with structured JSON
    timer.logComplete("refresh-metrics", {
      jobId,
      processed: 1,
    });

    return res.status(200).json({
      ok: true,
      jobId,
      processed: 1,
      durationMs: duration.durationMs,
    });
  } catch (error) {
    console.error(
      JSON.stringify({
        evt: "cron_error",
        kind: "refresh-metrics",
        error: error instanceof Error ? error.message : "Unknown error",
        timestamp: new Date().toISOString(),
      })
    );

    return res.status(500).json({
      ok: false,
      error: "Failed to refresh KPI materialized views",
    });
  }
}
