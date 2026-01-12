/**
 * Daily Cron Orchestrator
 *
 * REASONING:
 * Vercel Hobby plan limits to 2 cron jobs. This orchestrator consolidates
 * all daily jobs into a single 2 AM invocation, running them sequentially
 * to stay within tier limits while maintaining all functionality.
 *
 * STAGGERING:
 * Previously, multiple crons at the same time (e.g., 4 AM had 3 jobs) caused
 * resource contention. Sequential execution naturally staggers jobs—each waits
 * for the previous to complete, preventing database/API overload.
 *
 * JOB EXECUTION ORDER (with approximate durations):
 * 0. keepalive - Ping databases to prevent free-tier shutdown (~100ms)
 * 1. refresh-metrics - Refresh KPI materialized views (~30s)
 * 2. process-report-queue - Process pending report jobs (~1-2m)
 * 3. calculate-benchmarks - Calculate industry benchmarks (~30s)
 * 4. update-cohort-benchmarks - Update cohort comparisons (~30s)
 * 5. competitor-creatives - Fetch competitor ad creatives (~1-2m)
 * 6. calculate-signal-correlations - Analyze signal correlations (~30s)
 * 7. sync-simulation-outcomes - Sync budget simulation results (~30s)
 * 8. measure-forecast-accuracy - Record forecast accuracy (~30s)
 * 9. measure-recommendation-outcomes - Track recommendation success (~30s)
 * 10. calculate-health-check-analytics - Health score calculations (~30s)
 * 11. detect-anomalies - Run anomaly detection across orgs (~1-2m)
 * 12. weekly-report-card - Send weekly summaries (Monday only) (~1m)
 *
 * TIMING:
 * - Schedule: 0 2 * * * (Daily at 2 AM UTC)
 * - Max Duration: ~10 minutes total (within Vercel Pro 300s function limit)
 * - On Hobby plan (60s limit): May need to split into multiple orchestrators
 *
 * @module pages/api/cron/orchestrator-daily
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { validateCronRequest, createCronTimer } from "@/lib/cron-middleware";

// Import job runners - these are the actual implementations
import { runRefreshMetricsJob } from "../maintenance/refresh-metrics";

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
  jobsSkipped: number;
  results: JobResult[];
}

/**
 * Helper to fetch an internal cron endpoint
 * Uses localhost in development, relative URL in production
 *
 * NOTE: Different cron endpoints use different auth patterns:
 * - Some use x-cron-token header
 * - Some use Authorization: Bearer header with CRON_SECRET
 * - Some use x-vercel-cron header
 * We send multiple headers to ensure compatibility with all patterns.
 */
async function runInternalJob(
  jobPath: string,
  jobName: string,
  cronToken: string,
  method: "GET" | "POST" = "POST"
): Promise<JobResult> {
  const start = Date.now();

  try {
    // Construct the internal URL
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
 * Check if today is Monday (for weekly jobs)
 */
function isMonday(): boolean {
  return new Date().getUTCDay() === 1;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<OrchestratorResponse | { error: string }>
) {
  // Validate HTTP method - allow both GET and POST for flexibility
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

  // Get the cron token for internal calls
  const cronToken = process.env.CRON_SECRET || "";

  console.log(
    JSON.stringify({
      evt: "orchestrator_start",
      kind: "daily",
      timestamp: new Date().toISOString(),
      isMonday: isMonday(),
    })
  );

  // Define the daily jobs in execution order
  // HTTP methods are specified for each job based on their endpoint implementations
  const dailyJobs: Array<{
    path: string;
    name: string;
    method?: "GET" | "POST";
    condition?: () => boolean;
  }> = [
    // Keepalive runs FIRST to ensure databases stay active on free tiers
    {
      path: "/api/cron/keepalive",
      name: "keepalive",
      method: "GET",
    },
    {
      path: "/api/cron/refresh-metrics",
      name: "refresh-metrics",
      method: "GET",
    },
    {
      path: "/api/cron/process-report-queue",
      name: "process-report-queue",
      method: "POST",
    },
    {
      path: "/api/cron/calculate-benchmarks",
      name: "calculate-benchmarks",
      method: "POST",
    },
    {
      path: "/api/cron/update-cohort-benchmarks",
      name: "update-cohort-benchmarks",
      method: "POST",
    },
    {
      path: "/api/cron/competitor-creatives",
      name: "competitor-creatives",
      method: "POST",
    },
    {
      path: "/api/cron/calculate-signal-correlations",
      name: "calculate-signal-correlations",
      method: "POST",
    },
    {
      path: "/api/cron/sync-simulation-outcomes",
      name: "sync-simulation-outcomes",
      method: "POST",
    },
    {
      path: "/api/cron/measure-forecast-accuracy",
      name: "measure-forecast-accuracy",
      method: "POST",
    },
    {
      path: "/api/cron/measure-recommendation-outcomes",
      name: "measure-recommendation-outcomes",
      method: "POST",
    },
    {
      path: "/api/cron/calculate-health-check-analytics",
      name: "calculate-health-check-analytics",
      method: "POST",
    },
    {
      path: "/api/cron/detect-anomalies",
      name: "detect-anomalies",
      method: "POST",
    },
    // Weekly job - only runs on Monday
    {
      path: "/api/cron/weekly-report-card",
      name: "weekly-report-card",
      method: "POST",
      condition: isMonday,
    },
  ];

  // Execute jobs sequentially
  for (const job of dailyJobs) {
    // Check condition if present
    if (job.condition && !job.condition()) {
      results.push({
        name: job.name,
        status: "skipped",
        durationMs: 0,
        details: { reason: "Condition not met" },
      });
      continue;
    }

    console.log(
      JSON.stringify({
        evt: "job_start",
        orchestrator: "daily",
        job: job.name,
        timestamp: new Date().toISOString(),
      })
    );

    const result = await runInternalJob(
      job.path,
      job.name,
      cronToken,
      job.method || "POST"
    );
    results.push(result);

    console.log(
      JSON.stringify({
        evt: "job_complete",
        orchestrator: "daily",
        job: job.name,
        status: result.status,
        durationMs: result.durationMs,
        error: result.error,
        timestamp: new Date().toISOString(),
      })
    );

    // Continue even if individual jobs fail - we want to run all jobs
  }

  const totalDurationMs = timer.getResult().durationMs;
  const jobsSucceeded = results.filter(r => r.status === "success").length;
  const jobsFailed = results.filter(r => r.status === "error").length;
  const jobsSkipped = results.filter(r => r.status === "skipped").length;

  // Log completion
  timer.logComplete("orchestrator-daily", {
    jobsRun: results.length,
    jobsSucceeded,
    jobsFailed,
    jobsSkipped,
  });

  console.log(
    JSON.stringify({
      evt: "orchestrator_complete",
      kind: "daily",
      totalDurationMs,
      jobsRun: results.length,
      jobsSucceeded,
      jobsFailed,
      jobsSkipped,
      timestamp: new Date().toISOString(),
    })
  );

  return res.status(200).json({
    ok: jobsFailed === 0,
    totalDurationMs,
    jobsRun: results.length,
    jobsSucceeded,
    jobsFailed,
    jobsSkipped,
    results,
  });
}
