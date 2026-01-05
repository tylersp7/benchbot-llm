/**
 * Frequent Cron Orchestrator
 *
 * REASONING:
 * Vercel Hobby plan limits to 2 cron jobs. This orchestrator consolidates
 * high-frequency jobs into a single hourly invocation that handles:
 * 1. Scheduled report processing (hourly check)
 * 2. Backfill job processing (runs each invocation)
 * 3. Cleanup tasks (periodic maintenance)
 *
 * Schedule: 0 * * * * (Hourly at :00)
 *
 * NOTE: On Hobby plan, the minimum schedule is hourly. Jobs that previously
 * ran every 10 minutes (like process-backfill) will now run hourly but
 * process multiple chunks to compensate.
 *
 * @module pages/api/cron/orchestrator-frequent
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { validateCronRequest, createCronTimer } from "@/lib/cron-middleware";

interface JobResult {
  name: string;
  status: "success" | "error" | "skipped";
  durationMs: number;
  error?: string;
  details?: Record<string, unknown>;
}

interface OrchestratorResponse {
  ok: boolean;
  totalDurationMs: number;
  jobsRun: number;
  jobsSucceeded: number;
  jobsFailed: number;
  results: JobResult[];
}

/**
 * Helper to fetch an internal cron endpoint
 *
 * NOTE: Different cron endpoints use different auth patterns.
 * We send multiple headers to ensure compatibility with all patterns.
 */
async function runInternalJob(
  jobPath: string,
  jobName: string,
  cronToken: string,
  method: "GET" | "POST" = "GET"
): Promise<JobResult> {
  const start = Date.now();

  try {
    const baseUrl = process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : process.env.NEXTAUTH_URL || "http://localhost:3000";

    const url = `${baseUrl}${jobPath}`;

    // Send multiple auth headers for compatibility with different auth patterns
    const response = await fetch(url, {
      method,
      headers: {
        "x-cron-token": cronToken,
        Authorization: `Bearer ${cronToken}`,
        "Content-Type": "application/json",
      },
    });

    const durationMs = Date.now() - start;

    if (!response.ok) {
      const errorText = await response.text();
      return {
        name: jobName,
        status: "error",
        durationMs,
        error: `HTTP ${response.status}: ${errorText.slice(0, 200)}`,
      };
    }

    const result = await response.json();

    return {
      name: jobName,
      status: "success",
      durationMs,
      details: result,
    };
  } catch (error) {
    return {
      name: jobName,
      status: "error",
      durationMs: Date.now() - start,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
}

/**
 * Check if we should run cleanup (once per day, at midnight hour)
 */
function isCleanupHour(): boolean {
  return new Date().getUTCHours() === 0;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<OrchestratorResponse | { error: string }>
) {
  // Validate HTTP method
  if (req.method !== "GET" && req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  // Validate authorization
  const auth = validateCronRequest(req);
  if (!auth.authorized) {
    return res
      .status(auth.status)
      .json({ error: auth.error ?? "Unauthorized" });
  }

  const timer = createCronTimer();
  const results: JobResult[] = [];

  const cronToken = process.env.CRON_SECRET || "";
  const currentHour = new Date().getUTCHours();

  console.log(
    JSON.stringify({
      evt: "orchestrator_start",
      kind: "frequent",
      hour: currentHour,
      timestamp: new Date().toISOString(),
    })
  );

  // Define the frequent jobs
  const frequentJobs: Array<{
    path: string;
    name: string;
    method?: "GET" | "POST";
    condition?: () => boolean;
  }> = [
    // Always run scheduled reports (hourly check)
    {
      path: "/api/cron/process-scheduled-reports",
      name: "process-scheduled-reports",
    },

    // Always run backfill processor (handles pending backfill jobs)
    // Note: Uses POST method based on existing implementation
    {
      path: "/api/cron/process-backfill",
      name: "process-backfill",
      method: "POST",
    },

    // Run cleanup once per day at midnight
    {
      path: "/api/cron/cleanup-alerts",
      name: "cleanup-alerts",
      condition: isCleanupHour,
    },
  ];

  // Execute jobs sequentially
  for (const job of frequentJobs) {
    // Check condition if present
    if (job.condition && !job.condition()) {
      results.push({
        name: job.name,
        status: "skipped",
        durationMs: 0,
        details: { reason: "Condition not met (not cleanup hour)" },
      });
      continue;
    }

    console.log(
      JSON.stringify({
        evt: "job_start",
        orchestrator: "frequent",
        job: job.name,
        timestamp: new Date().toISOString(),
      })
    );

    const result = await runInternalJob(
      job.path,
      job.name,
      cronToken,
      job.method || "GET"
    );
    results.push(result);

    console.log(
      JSON.stringify({
        evt: "job_complete",
        orchestrator: "frequent",
        job: job.name,
        status: result.status,
        durationMs: result.durationMs,
        timestamp: new Date().toISOString(),
      })
    );
  }

  // For backfill: since we now run hourly instead of every 10 min,
  // run additional iterations if there's pending work (up to 5 more)
  const backfillResult = results.find(r => r.name === "process-backfill");
  if (
    backfillResult?.status === "success" &&
    backfillResult.details &&
    typeof backfillResult.details === "object" &&
    "processed" in backfillResult.details &&
    Array.isArray(backfillResult.details.processed) &&
    backfillResult.details.processed.length > 0
  ) {
    // Run up to 5 more backfill iterations to compensate for less frequent runs
    for (let i = 0; i < 5; i++) {
      console.log(
        JSON.stringify({
          evt: "backfill_extra_iteration",
          iteration: i + 1,
          timestamp: new Date().toISOString(),
        })
      );

      const extraResult = await runInternalJob(
        "/api/cron/process-backfill",
        `process-backfill-extra-${i + 1}`,
        cronToken,
        "POST"
      );

      results.push(extraResult);

      // Stop if no more work or error
      if (
        extraResult.status === "error" ||
        !extraResult.details ||
        !("processed" in extraResult.details) ||
        !Array.isArray(extraResult.details.processed) ||
        extraResult.details.processed.length === 0
      ) {
        break;
      }
    }
  }

  const totalDurationMs = timer.getResult().durationMs;
  const jobsSucceeded = results.filter(r => r.status === "success").length;
  const jobsFailed = results.filter(r => r.status === "error").length;

  timer.logComplete("orchestrator-frequent", {
    jobsRun: results.length,
    jobsSucceeded,
    jobsFailed,
    hour: currentHour,
  });

  console.log(
    JSON.stringify({
      evt: "orchestrator_complete",
      kind: "frequent",
      totalDurationMs,
      jobsRun: results.length,
      jobsSucceeded,
      jobsFailed,
      timestamp: new Date().toISOString(),
    })
  );

  return res.status(200).json({
    ok: jobsFailed === 0,
    totalDurationMs,
    jobsRun: results.length,
    jobsSucceeded,
    jobsFailed,
    results,
  });
}
