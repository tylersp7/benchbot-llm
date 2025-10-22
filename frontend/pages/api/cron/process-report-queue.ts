import type { NextApiRequest, NextApiResponse } from "next";
import {
  validateCronRequest,
  createCronTimer,
  validateCronMethod,
} from "@/lib/cron-middleware";
import { runReportQueueBatch } from "../maintenance/process-report-queue";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  // Validate HTTP method
  if (!validateCronMethod(req)) {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  // Validate authorization
  const auth = validateCronRequest(req);
  if (!auth.authorized) {
    return res.status(auth.status).json({ error: auth.error ?? "Unauthorized" });
  }

  // Start timer for duration tracking
  const timer = createCronTimer();

  try {
    const result = await runReportQueueBatch();
    const duration = timer.getResult();

    // Log completion with structured JSON
    timer.logComplete("process-report-queue", {
      processed: result.processed,
      errors: result.errors.length,
    });

    return res
      .status(result.errors.length ? 207 : 200)
      .json({
        ok: true,
        durationMs: duration.durationMs,
        ...result,
      });
  } catch (error) {
    console.error(
      JSON.stringify({
        evt: "cron_error",
        kind: "process-report-queue",
        error: error instanceof Error ? error.message : "Unknown error",
        timestamp: new Date().toISOString(),
      })
    );

    return res.status(500).json({
      ok: false,
      error: "Failed to process report queue",
    });
  }
}
