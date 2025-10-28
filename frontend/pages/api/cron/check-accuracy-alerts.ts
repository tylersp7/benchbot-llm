/**
 * Automated Forecast Accuracy Alert Cron Job
 *
 * REASONING:
 * Runs scheduled checks for forecast accuracy degradation across all organizations.
 * Detects issues proactively and sends notifications before customers notice problems.
 *
 * DESIGN DECISIONS:
 * - Checks all active organizations (or specific org if provided)
 * - Uses telemetry service for degradation detection
 * - Uses alerting service for notification dispatch
 * - Creates job ledger entries for tracking
 * - Configurable alert threshold (default: 20%)
 * - Parallel org processing for performance
 *
 * SCHEDULE: Recommended daily (e.g., 6:00 AM UTC)
 *
 * ENDPOINT: GET /api/cron/check-accuracy-alerts
 *
 * NOTE: This endpoint is ready to use but not registered in vercel.json yet.
 * Add to vercel.json when ready:
 * {
 *   "crons": [{
 *     "path": "/api/cron/check-accuracy-alerts",
 *     "schedule": "0 6 * * *"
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
import { getTelemetryService } from "@/lib/server/telemetry";
import { getAlertingService } from "@/lib/server/alerting";
import { createJob, updateJobStatus } from "@/lib/server/job-ledger";
import { createLogger } from "@/lib/logger";

const logger = createLogger();

interface CronResult {
  ok: boolean;
  jobId?: string;
  orgsChecked: number;
  alertsTriggered: number;
  notificationsSent: number;
  durationMs?: number;
  errors?: string[];
}

/**
 * Get list of active organizations to check
 */
async function getActiveOrgs(): Promise<Array<{ org_id: string; org_name: string }>> {
  return withPgClient(async (client) => {
    const result = await client.query(`
      SELECT org_id, org_name
      FROM orgs
      WHERE active = true
      ORDER BY org_id
    `);
    return result.rows;
  });
}

/**
 * Get notification configuration for an organization
 */
async function getOrgNotificationConfig(orgId: string): Promise<{
  email?: string;
  webhookUrl?: string;
  slackWebhookUrl?: string;
  pagerdutyRoutingKey?: string;
}> {
  return withPgClient(async (client) => {
    // Query org settings table for notification configuration
    const result = await client.query(
      `
      SELECT
        alert_email,
        alert_webhook_url,
        alert_slack_webhook_url,
        alert_pagerduty_routing_key
      FROM org_settings
      WHERE org_id = $1
      `,
      [orgId]
    );

    if (result.rows.length === 0) {
      return {}; // No configuration, alerts will be logged only
    }

    const row = result.rows[0];
    return {
      email: row.alert_email || undefined,
      webhookUrl: row.alert_webhook_url || undefined,
      slackWebhookUrl: row.alert_slack_webhook_url || undefined,
      pagerdutyRoutingKey: row.alert_pagerduty_routing_key || undefined,
    };
  });
}

/**
 * Check accuracy and send alerts for a single organization
 */
async function checkOrgAccuracy(
  orgId: string,
  thresholdPercent: number
): Promise<{ alertsTriggered: number; notificationsSent: number; errors: string[] }> {
  const errors: string[] = [];

  try {
    // Get notification configuration
    const notificationConfig = await getOrgNotificationConfig(orgId);

    // Check for accuracy degradation and send alerts
    const alertingService = getAlertingService();
    const notificationsSent = await alertingService.checkAndAlert(
      orgId,
      thresholdPercent,
      notificationConfig
    );

    // Get count of alerts triggered (for logging)
    const telemetryService = getTelemetryService();
    const alerts = await telemetryService.detectAccuracyDegradation(orgId, thresholdPercent);

    logger.info("Org accuracy check completed", {
      context: {
        orgId,
        alertsTriggered: alerts.length,
        notificationsSent,
      },
      tags: ["cron", "accuracy-alerts"],
    });

    return {
      alertsTriggered: alerts.length,
      notificationsSent,
      errors,
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    errors.push(`${orgId}: ${errorMessage}`);

    logger.error(
      "Failed to check accuracy for org",
      error as Error,
      {
        context: { orgId },
        tags: ["cron", "accuracy-alerts", "error"],
      }
    );

    return {
      alertsTriggered: 0,
      notificationsSent: 0,
      errors,
    };
  }
}

/**
 * Main cron job handler
 */
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<CronResult>
) {
  // Validate HTTP method
  if (!validateCronMethod(req)) {
    res.setHeader("Allow", "GET");
    return res.status(405).json({
      ok: false,
      orgsChecked: 0,
      alertsTriggered: 0,
      notificationsSent: 0,
      errors: ["Method not allowed"],
    });
  }

  // Validate authorization
  const auth = validateCronRequest(req);
  if (!auth.authorized) {
    return res.status(auth.status).json({
      ok: false,
      orgsChecked: 0,
      alertsTriggered: 0,
      notificationsSent: 0,
      errors: [auth.error ?? "Unauthorized"],
    });
  }

  // Start timer for duration tracking
  const timer = createCronTimer();

  // Create job ledger entry
  const job = await createJob({
    orgId: "system", // System-level job
    jobType: "accuracy_alert_check",
    status: "running",
    params: {
      triggeredAt: new Date().toISOString(),
      thresholdPercent: 20,
    },
  });

  try {
    // Get configuration from query params (optional)
    const thresholdPercent = req.query.threshold
      ? parseInt(req.query.threshold as string)
      : 20;
    const specificOrgId = req.query.orgId as string | undefined;

    // Get list of organizations to check
    let orgs: Array<{ org_id: string; org_name: string }>;
    if (specificOrgId) {
      // Check specific org only
      orgs = await withPgClient(async (client) => {
        const result = await client.query(
          `SELECT org_id, org_name FROM orgs WHERE org_id = $1`,
          [specificOrgId]
        );
        return result.rows;
      });
    } else {
      // Check all active orgs
      orgs = await getActiveOrgs();
    }

    logger.info("Starting accuracy alert check", {
      context: {
        jobId: job.id,
        orgsToCheck: orgs.length,
        thresholdPercent,
      },
      tags: ["cron", "accuracy-alerts", "start"],
    });

    // Check each organization (in parallel for performance)
    const results = await Promise.allSettled(
      orgs.map((org) => checkOrgAccuracy(org.org_id, thresholdPercent))
    );

    // Aggregate results
    let totalAlerts = 0;
    let totalNotifications = 0;
    const allErrors: string[] = [];

    results.forEach((result, index) => {
      if (result.status === "fulfilled") {
        totalAlerts += result.value.alertsTriggered;
        totalNotifications += result.value.notificationsSent;
        allErrors.push(...result.value.errors);
      } else {
        allErrors.push(`${orgs[index]?.org_id}: ${result.reason}`);
      }
    });

    const duration = timer.getResult();

    // Update job status
    await updateJobStatus({
      jobId: job.id,
      orgId: "system",
      status: allErrors.length === 0 ? "success" : "error",
      payloadPatch: {
        orgsChecked: orgs.length,
        alertsTriggered: totalAlerts,
        notificationsSent: totalNotifications,
        errors: allErrors.length > 0 ? allErrors : undefined,
      },
    });

    // Log completion
    timer.logComplete("check-accuracy-alerts", {
      jobId: job.id,
      orgsChecked: orgs.length,
      alertsTriggered: totalAlerts,
      notificationsSent: totalNotifications,
      errors: allErrors.length,
    });

    return res.status(200).json({
      ok: true,
      jobId: job.id,
      orgsChecked: orgs.length,
      alertsTriggered: totalAlerts,
      notificationsSent: totalNotifications,
      durationMs: duration.durationMs,
      errors: allErrors.length > 0 ? allErrors : undefined,
    });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Unknown error";

    logger.error(
      "Accuracy alert check failed",
      error as Error,
      {
        context: { jobId: job.id },
        tags: ["cron", "accuracy-alerts", "error"],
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
      orgsChecked: 0,
      alertsTriggered: 0,
      notificationsSent: 0,
      errors: [errorMessage],
    });
  }
}
