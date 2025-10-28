/**
 * Alert Cleanup Cron Job
 *
 * REASONING:
 * Automatically removes old resolved alerts to prevent database bloat and maintain
 * optimal query performance. Keeps recent alerts for audit trail while archiving
 * or deleting older ones.
 *
 * DESIGN DECISIONS:
 * - Runs scheduled (recommended: daily or weekly)
 * - Default retention: 90 days for resolved alerts, indefinite for unresolved
 * - Soft delete approach: marks alerts as archived rather than hard delete
 * - Configurable retention period via query params
 * - Tracks cleanup stats in job ledger
 *
 * SCHEDULE: Recommended weekly (e.g., Sunday 3:00 AM UTC)
 *
 * ENDPOINT: GET /api/cron/cleanup-alerts
 *
 * NOTE: This endpoint is ready to use but not registered in vercel.json yet.
 * Add to vercel.json when ready:
 * {
 *   "crons": [{
 *     "path": "/api/cron/cleanup-alerts",
 *     "schedule": "0 3 * * 0"
 *   }]
 * }
 */

import type { NextApiRequest, NextApiResponse } from "next";
import {
  validateCronRequest,
  createCronTimer,
  validateCronMethod,
} from "@/lib/cron-middleware";
import { withPgClient } from "@/lib/server/db";
import { createJob, updateJobStatus } from "@/lib/server/job-ledger";
import { createLogger } from "@/lib/logger";

const logger = createLogger();

interface CleanupResult {
  ok: boolean;
  jobId?: string;
  alertsArchived: number;
  alertsDeleted: number;
  retentionDays: number;
  durationMs?: number;
  errors?: string[];
}

/**
 * Archive old resolved alerts (soft delete)
 */
async function archiveResolvedAlerts(
  retentionDays: number
): Promise<{ archived: number; deleted: number }> {
  return withPgClient(async (client) => {
    // Calculate cutoff date
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - retentionDays);

    // Archive old resolved alerts (soft delete by setting archived_at timestamp)
    const archiveResult = await client.query(
      `
      UPDATE forecast_accuracy_alerts
      SET archived_at = NOW()
      WHERE resolved_at IS NOT NULL
        AND resolved_at < $1
        AND archived_at IS NULL
      RETURNING alert_id
      `,
      [cutoffDate]
    );

    const archivedCount = archiveResult.rowCount || 0;

    // Optionally: Hard delete very old archived alerts (e.g., >365 days)
    const hardDeleteCutoff = new Date();
    hardDeleteCutoff.setDate(hardDeleteCutoff.getDate() - 365);

    const deleteResult = await client.query(
      `
      DELETE FROM forecast_accuracy_alerts
      WHERE archived_at IS NOT NULL
        AND archived_at < $1
      RETURNING alert_id
      `,
      [hardDeleteCutoff]
    );

    const deletedCount = deleteResult.rowCount || 0;

    return {
      archived: archivedCount,
      deleted: deletedCount,
    };
  });
}

/**
 * Main cron job handler
 */
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<CleanupResult>
) {
  // Validate HTTP method
  if (!validateCronMethod(req)) {
    res.setHeader("Allow", "GET");
    return res.status(405).json({
      ok: false,
      alertsArchived: 0,
      alertsDeleted: 0,
      retentionDays: 0,
      errors: ["Method not allowed"],
    });
  }

  // Validate authorization
  const auth = validateCronRequest(req);
  if (!auth.authorized) {
    return res.status(auth.status).json({
      ok: false,
      alertsArchived: 0,
      alertsDeleted: 0,
      retentionDays: 0,
      errors: [auth.error ?? "Unauthorized"],
    });
  }

  // Start timer for duration tracking
  const timer = createCronTimer();

  // Get configuration from query params
  const retentionDays = req.query.retention
    ? parseInt(req.query.retention as string)
    : 90; // Default: 90 days

  // Create job ledger entry
  const job = await createJob({
    orgId: "system", // System-level job
    jobType: "alert_cleanup",
    status: "running",
    params: {
      triggeredAt: new Date().toISOString(),
      retentionDays,
    },
  });

  try {
    logger.info("Starting alert cleanup", {
      context: {
        jobId: job.id,
        retentionDays,
      },
      tags: ["cron", "alert-cleanup", "start"],
    });

    // Archive old resolved alerts
    const { archived, deleted } = await archiveResolvedAlerts(retentionDays);

    const duration = timer.getResult();

    // Update job status
    await updateJobStatus({
      jobId: job.id,
      orgId: "system",
      status: "success",
      payloadPatch: {
        alertsArchived: archived,
        alertsDeleted: deleted,
        retentionDays,
      },
    });

    // Log completion
    timer.logComplete("cleanup-alerts", {
      jobId: job.id,
      alertsArchived: archived,
      alertsDeleted: deleted,
      retentionDays,
    });

    logger.info("Alert cleanup completed", {
      context: {
        jobId: job.id,
        alertsArchived: archived,
        alertsDeleted: deleted,
        retentionDays,
      },
      tags: ["cron", "alert-cleanup", "success"],
    });

    return res.status(200).json({
      ok: true,
      jobId: job.id,
      alertsArchived: archived,
      alertsDeleted: deleted,
      retentionDays,
      durationMs: duration.durationMs,
    });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Unknown error";

    logger.error(
      "Alert cleanup failed",
      error as Error,
      {
        context: { jobId: job.id },
        tags: ["cron", "alert-cleanup", "error"],
      }
    );

    // Update job status
    await updateJobStatus({
      jobId: job.id,
      orgId: "system",
      status: "error",
      errorMessage,
    });

    return res.status(500).json({
      ok: false,
      jobId: job.id,
      alertsArchived: 0,
      alertsDeleted: 0,
      retentionDays,
      errors: [errorMessage],
    });
  }
}
