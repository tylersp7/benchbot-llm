/**
 * Weekly Cron Orchestrator
 *
 * REASONING:
 * Vercel Hobby plan limits to 2 cron jobs. This orchestrator handles
 * weekly email jobs at 8 AM Monday - a reasonable time for email delivery.
 *
 * JOB EXECUTION ORDER:
 * 1. founder-weekly-summary - Send founder metrics email (~1m)
 * 2. weekly-report-card - Send weekly summary to users (~1m)
 *
 * TIMING:
 * - Schedule: 0 8 * * 1 (Monday at 8 AM UTC)
 * - Max Duration: ~3 minutes total
 *
 * @module pages/api/cron/orchestrator-weekly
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
 */
async function runInternalJob(
  jobPath: string,
  jobName: string,
  cronToken: string,
  method: "GET" | "POST" = "POST"
): Promise<JobResult> {
  const start = Date.now();

  try {
    const baseUrl = process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : process.env.NEXTAUTH_URL || "http://localhost:3000";

    const url = `${baseUrl}${jobPath}`;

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

  console.log(
    JSON.stringify({
      evt: "orchestrator_start",
      kind: "weekly",
      timestamp: new Date().toISOString(),
    })
  );

  // Weekly email jobs
  const weeklyJobs: Array<{
    path: string;
    name: string;
    method?: "GET" | "POST";
  }> = [
    {
      path: "/api/cron/founder-weekly-summary",
      name: "founder-weekly-summary",
      method: "POST",
    },
    {
      path: "/api/cron/weekly-report-card",
      name: "weekly-report-card",
      method: "POST",
    },
  ];

  // Execute jobs sequentially
  for (const job of weeklyJobs) {
    console.log(
      JSON.stringify({
        evt: "job_start",
        orchestrator: "weekly",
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
        orchestrator: "weekly",
        job: job.name,
        status: result.status,
        durationMs: result.durationMs,
        error: result.error,
        timestamp: new Date().toISOString(),
      })
    );
  }

  const totalDurationMs = timer.getResult().durationMs;
  const jobsSucceeded = results.filter(r => r.status === "success").length;
  const jobsFailed = results.filter(r => r.status === "error").length;

  timer.logComplete("orchestrator-weekly", {
    jobsRun: results.length,
    jobsSucceeded,
    jobsFailed,
  });

  console.log(
    JSON.stringify({
      evt: "orchestrator_complete",
      kind: "weekly",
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
