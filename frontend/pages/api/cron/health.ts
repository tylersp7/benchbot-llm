/**
 * Cron Health Check Endpoint
 *
 * REASONING:
 * Provides visibility into cron job execution status and recent activity.
 * Useful for monitoring, alerting, and troubleshooting.
 *
 * DESIGN DECISIONS:
 * - Queries job_ledger for recent cron job runs
 * - Shows last run times, success/failure rates, average duration
 * - No authentication required (read-only status endpoint)
 * - Returns structured JSON for monitoring tools
 *
 * USAGE:
 * GET /api/cron/health
 *
 * Returns:
 * {
 *   "ok": true,
 *   "jobs": [
 *     {
 *       "kind": "refresh-metrics",
 *       "lastRun": "2025-10-19T12:00:00Z",
 *       "lastStatus": "success",
 *       "runs24h": 24,
 *       "successRate": 1.0,
 *       "avgDurationMs": 1234
 *     }
 *   ]
 * }
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { withPgClient } from "../../../lib/server/db";
import { createLogger } from "@/lib/logger";

interface CronJobHealth {
  kind: string;
  lastRun: string | null;
  lastStatus: string | null;
  runs24h: number;
  successRate: number;
  avgDurationMs: number | null;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  const logger = createLogger();
  logger.setContext("route", "api/cron/health");

  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const jobHealthStats = await withPgClient(async client => {
      // Query job_ledger for cron job stats
      const result = await client.query<{
        kind: string;
        last_run: string | null;
        last_status: string | null;
        runs_24h: string;
        success_rate: string;
        avg_duration_ms: string | null;
      }>(
        `
        WITH cron_jobs AS (
          SELECT 
            kind,
            status,
            created_at,
            payload
          FROM job_ledger
          WHERE kind IN ('refresh-metrics', 'forecast-accuracy', 'process-report-queue')
            AND created_at > NOW() - INTERVAL '24 hours'
        ),
        latest_runs AS (
          SELECT DISTINCT ON (kind)
            kind,
            created_at AS last_run,
            status AS last_status
          FROM cron_jobs
          ORDER BY kind, created_at DESC
        ),
        stats_24h AS (
          SELECT
            kind,
            COUNT(*) AS runs_24h,
            SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END)::float / NULLIF(COUNT(*), 0) AS success_rate,
            AVG((payload->>'duration_ms')::numeric) AS avg_duration_ms
          FROM cron_jobs
          GROUP BY kind
        )
        SELECT
          latest_runs.kind,
          latest_runs.last_run,
          latest_runs.last_status,
          COALESCE(stats_24h.runs_24h, 0) AS runs_24h,
          COALESCE(stats_24h.success_rate, 0) AS success_rate,
          stats_24h.avg_duration_ms
        FROM latest_runs
        LEFT JOIN stats_24h ON latest_runs.kind = stats_24h.kind
        ORDER BY latest_runs.kind
        `
      );

      return result.rows.map<CronJobHealth>(row => ({
        kind: row.kind,
        lastRun: row.last_run,
        lastStatus: row.last_status,
        runs24h: parseInt(row.runs_24h, 10),
        successRate: parseFloat(row.success_rate),
        avgDurationMs: row.avg_duration_ms
          ? parseFloat(row.avg_duration_ms)
          : null,
      }));
    });

    return res.status(200).json({
      ok: true,
      timestamp: new Date().toISOString(),
      jobs: jobHealthStats,
    });
  } catch (error) {
    logger.error(
      "Cron health check failed",
      error instanceof Error ? error : undefined,
      {
        tags: ["cron", "health", "error"],
      }
    );
    return res.status(500).json({
      ok: false,
      error: "Failed to fetch cron job health status",
    });
  }
}
