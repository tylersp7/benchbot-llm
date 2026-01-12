/**
 * Daily Cron Orchestrator
 *
 * REASONING:
 * Vercel Hobby plan limits to 2 cron jobs. This orchestrator consolidates
 * all daily jobs into a single 2 AM invocation, running them sequentially
 * to stay within tier limits while maintaining all functionality.
 *
 * DIRECT FUNCTION CALLS:
 * Uses direct function imports instead of HTTP requests to avoid:
 * 1. Vercel deployment protection blocking internal calls
 * 2. Authentication overhead
 * 3. Network latency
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
 * 12. process-scheduled-reports - Process scheduled reports (~30s)
 * 13. process-backfill - Process pending backfill jobs (~1m)
 * 14. cleanup-alerts - Clean up old alerts (~30s)
 *
 * NOTE: Weekly email jobs (founder-weekly-summary, weekly-report-card) run via
 * orchestrator-weekly at 8 AM Monday for better email delivery timing.
 *
 * TIMING:
 * - Schedule: 0 2 * * * (Daily at 2 AM UTC)
 * - Max Duration: ~10 minutes total (within Vercel Pro 300s function limit)
 *
 * @module pages/api/cron/orchestrator-daily
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { validateCronRequest, createCronTimer } from "@/lib/cron-middleware";

// Import job runners directly
import {
  runKeepaliveJob,
  runRefreshMetricsJob,
  runReportQueueBatch,
  calculateBenchmarks,
  runUpdateCohortBenchmarksJob,
  runCompetitorCreativesJob,
  runCalculateSignalCorrelationsJob,
  runSyncSimulationOutcomesJob,
  runMeasureForecastAccuracyJob,
  runMeasureRecommendationOutcomesJob,
  runCalculateHealthCheckAnalyticsJob,
  runDetectAnomaliesJob,
  runProcessScheduledReportsJob,
  runProcessBackfillJob,
  runCleanupAlertsJob,
} from "@/lib/server/cron-jobs";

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
 * Run a job function and capture results
 */
async function runJob(
  jobName: string,
  jobFn: () => Promise<{ ok: boolean; [key: string]: unknown }>
): Promise<JobResult> {
  const start = Date.now();

  try {
    const result = await jobFn();
    const durationMs = Date.now() - start;

    return {
      name: jobName,
      status: result.ok ? "success" : "error",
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

  console.log(
    JSON.stringify({
      evt: "orchestrator_start",
      kind: "daily",
      timestamp: new Date().toISOString(),
    })
  );

  // Define the daily jobs with their runner functions
  const dailyJobs: Array<{
    name: string;
    run: () => Promise<{ ok: boolean; [key: string]: unknown }>;
  }> = [
    // Keepalive runs FIRST to ensure databases stay active on free tiers
    {
      name: "keepalive",
      run: runKeepaliveJob,
    },
    {
      name: "refresh-metrics",
      run: async () => {
        const result = await runRefreshMetricsJob();
        return { ok: true, ...result };
      },
    },
    {
      name: "process-report-queue",
      run: async () => {
        const result = await runReportQueueBatch();
        return { ok: result.errors.length === 0, ...result };
      },
    },
    {
      name: "calculate-benchmarks",
      run: async () => {
        const rowsAffected = await calculateBenchmarks();
        return { ok: true, rowsAffected };
      },
    },
    {
      name: "update-cohort-benchmarks",
      run: runUpdateCohortBenchmarksJob,
    },
    {
      name: "competitor-creatives",
      run: runCompetitorCreativesJob,
    },
    {
      name: "calculate-signal-correlations",
      run: runCalculateSignalCorrelationsJob,
    },
    {
      name: "sync-simulation-outcomes",
      run: runSyncSimulationOutcomesJob,
    },
    {
      name: "measure-forecast-accuracy",
      run: runMeasureForecastAccuracyJob,
    },
    {
      name: "measure-recommendation-outcomes",
      run: runMeasureRecommendationOutcomesJob,
    },
    {
      name: "calculate-health-check-analytics",
      run: runCalculateHealthCheckAnalyticsJob,
    },
    {
      name: "detect-anomalies",
      run: runDetectAnomaliesJob,
    },
    {
      name: "process-scheduled-reports",
      run: runProcessScheduledReportsJob,
    },
    {
      name: "process-backfill",
      run: runProcessBackfillJob,
    },
    {
      name: "cleanup-alerts",
      run: runCleanupAlertsJob,
    },
  ];

  // Execute jobs sequentially
  for (const job of dailyJobs) {
    console.log(
      JSON.stringify({
        evt: "job_start",
        orchestrator: "daily",
        job: job.name,
        timestamp: new Date().toISOString(),
      })
    );

    const result = await runJob(job.name, job.run);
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

  // Log completion
  timer.logComplete("orchestrator-daily", {
    jobsRun: results.length,
    jobsSucceeded,
    jobsFailed,
  });

  console.log(
    JSON.stringify({
      evt: "orchestrator_complete",
      kind: "daily",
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
