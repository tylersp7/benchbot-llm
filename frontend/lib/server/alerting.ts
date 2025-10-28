/**
 * BenchBot Alerting Service
 *
 * REASONING:
 * Automated alerting system for forecast accuracy degradation.
 * Sends notifications when model performance drops below thresholds.
 *
 * DESIGN DECISIONS:
 * - Checks accuracy degradation on schedule (e.g., daily via cron)
 * - Sends email notifications via Resend
 * - Logs all alerts to database for tracking
 * - Prevents alert fatigue with cooldown periods
 */

import { withPgClient } from "./db";
import { getTelemetryService } from "./telemetry";
import type { AccuracyAlert } from "./telemetry";
import { createLogger } from "../logger";

const logger = createLogger();

// ============================================================================
// Alert Storage
// ============================================================================

interface AlertRecord {
  id: string;
  orgId: string;
  severity: "warning" | "critical";
  metric: string;
  message: string;
  degradationPercent: number;
  notified: boolean;
  resolvedAt: Date | null;
  createdAt: Date;
}

async function saveAlert(
  alert: AccuracyAlert,
  orgId: string
): Promise<void> {
  await withPgClient(async (client) => {
    await client.query(
      `
      INSERT INTO forecast_accuracy_alerts (
        id, org_id, severity, metric, message,
        degradation_percent, notified, created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, false, NOW())
      ON CONFLICT (id) DO NOTHING
      `,
      [
        alert.id,
        orgId,
        alert.severity,
        alert.metric,
        alert.message,
        alert.degradationPercent,
      ]
    );
  });
}

async function markAlertNotified(alertId: string): Promise<void> {
  await withPgClient(async (client) => {
    await client.query(
      `
      UPDATE forecast_accuracy_alerts
      SET notified = true,
          notified_at = NOW()
      WHERE id = $1
      `,
      [alertId]
    );
  });
}

async function getUnnotifiedAlerts(orgId: string): Promise<AlertRecord[]> {
  return withPgClient(async (client) => {
    const result = await client.query(
      `
      SELECT
        id, org_id, severity, metric, message,
        degradation_percent, notified, resolved_at, created_at
      FROM forecast_accuracy_alerts
      WHERE org_id = $1
        AND notified = false
        AND resolved_at IS NULL
        AND archived_at IS NULL
      ORDER BY severity DESC, created_at DESC
      `,
      [orgId]
    );

    return result.rows.map((row) => ({
      id: row.id,
      orgId: row.org_id,
      severity: row.severity,
      metric: row.metric,
      message: row.message,
      degradationPercent: parseFloat(row.degradation_percent),
      notified: row.notified,
      resolvedAt: row.resolved_at,
      createdAt: new Date(row.created_at),
    }));
  });
}

// ============================================================================
// Alert Notification
// ============================================================================

interface AlertNotificationOptions {
  email?: string;
  webhookUrl?: string;
  slackWebhookUrl?: string;
}

async function sendAlertNotification(
  alert: AccuracyAlert,
  orgId: string,
  options: AlertNotificationOptions
): Promise<boolean> {
  try {
    // Email notification (if Resend is configured)
    if (options.email && process.env.RESEND_API_KEY) {
      const { Resend } = await import("resend");
      const resend = new Resend(process.env.RESEND_API_KEY);

      const subject = `[BenchBot Alert] ${alert.severity.toUpperCase()}: Forecast Accuracy Degradation`;
      const html = `
        <h2>Forecast Accuracy Alert</h2>
        <p><strong>Severity:</strong> ${alert.severity}</p>
        <p><strong>Message:</strong> ${alert.message}</p>
        <p><strong>Metric:</strong> ${alert.metric}</p>
        <p><strong>Current MAE:</strong> ${alert.currentMae.toFixed(2)}</p>
        <p><strong>Baseline MAE:</strong> ${alert.baselineMae.toFixed(2)}</p>
        <p><strong>Degradation:</strong> ${alert.degradationPercent}%</p>
        <p><strong>Detected At:</strong> ${alert.detectedAt.toISOString()}</p>
        <hr>
        <p>Please review your forecast models and consider retraining.</p>
        <p><em>This is an automated alert from BenchBot Forecasting Observability.</em></p>
      `;

      await resend.emails.send({
        from: process.env.AGENCY_EMAIL || "alerts@benchbot.ai",
        to: options.email,
        subject,
        html,
      });

      logger.info("Alert notification sent via email", {
        context: { alertId: alert.id, email: options.email },
        tags: ["alerting", "email"],
      });
    }

    // Slack notification (if configured)
    if (options.slackWebhookUrl) {
      const { formatSlackAlert } = await import("./notification-integrations");
      const slackPayload = formatSlackAlert(alert, orgId);

      await fetch(options.slackWebhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(slackPayload),
      });

      logger.info("Alert notification sent via Slack", {
        context: { alertId: alert.id },
        tags: ["alerting", "slack"],
      });
    }

    // Zenduty notification (global platform-level incident management)
    const zendutyWebhookUrl = process.env.ZENDUTY_WEBHOOK_URL;
    if (zendutyWebhookUrl) {
      const { formatZendutyAlert } = await import("./notification-integrations");
      const zendutyPayload = formatZendutyAlert(alert, orgId);

      await fetch(zendutyWebhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(zendutyPayload),
      });

      logger.info("Alert notification sent via Zenduty (platform)", {
        context: { alertId: alert.id, orgId },
        tags: ["alerting", "zenduty", "platform"],
      });
    }

    // Generic webhook notification (if configured)
    if (options.webhookUrl) {
      const { formatGenericWebhook } = await import("./notification-integrations");
      const webhookPayload = formatGenericWebhook(alert, orgId);

      await fetch(options.webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(webhookPayload),
      });

      logger.info("Alert notification sent via webhook", {
        context: { alertId: alert.id, webhookUrl: options.webhookUrl },
        tags: ["alerting", "webhook"],
      });
    }

    return true;
  } catch (error) {
    logger.error(
      "Failed to send alert notification",
      error as Error,
      {
        context: { alertId: alert.id, orgId },
        tags: ["alerting", "error"],
      }
    );
    return false;
  }
}

// ============================================================================
// Alert Service
// ============================================================================

export class AlertingService {
  /**
   * Check for accuracy degradation and send alerts if needed
   *
   * @param orgId - Organization ID
   * @param thresholdPercent - Alert if accuracy degrades by more than this %
   * @param notificationOptions - Email/webhook configuration
   * @returns Number of alerts triggered
   */
  async checkAndAlert(
    orgId: string,
    thresholdPercent: number = 20,
    notificationOptions: AlertNotificationOptions = {}
  ): Promise<number> {
    const telemetryService = getTelemetryService();

    // Detect accuracy degradation
    const alerts = await telemetryService.detectAccuracyDegradation(
      orgId,
      thresholdPercent
    );

    if (alerts.length === 0) {
      logger.info("No accuracy degradation detected", {
        context: { orgId },
        tags: ["alerting", "check"],
      });
      return 0;
    }

    logger.warn(`Detected ${alerts.length} accuracy alerts`, {
      context: {
        orgId,
        alerts: alerts.map((a) => ({
          severity: a.severity,
          metric: a.metric,
          degradation: a.degradationPercent,
        })),
      },
      tags: ["alerting", "degradation"],
    });

    // Save alerts to database and send notifications
    let notifiedCount = 0;

    for (const alert of alerts) {
      // Save alert
      await saveAlert(alert, orgId);

      // Send notification
      if (notificationOptions.email || notificationOptions.webhookUrl) {
        const success = await sendAlertNotification(
          alert,
          orgId,
          notificationOptions
        );

        if (success) {
          await markAlertNotified(alert.id);
          notifiedCount++;
        }
      }
    }

    return notifiedCount;
  }

  /**
   * Get all unnotified alerts for an org
   *
   * @param orgId - Organization ID
   * @returns Array of unnotified alerts
   */
  async getUnnotifiedAlerts(orgId: string): Promise<AlertRecord[]> {
    return getUnnotifiedAlerts(orgId);
  }

  /**
   * Mark alert as resolved (when accuracy improves)
   *
   * @param alertId - Alert ID
   */
  async resolveAlert(alertId: string): Promise<void> {
    await withPgClient(async (client) => {
      await client.query(
        `
        UPDATE forecast_accuracy_alerts
        SET resolved_at = NOW()
        WHERE id = $1
        `,
        [alertId]
      );
    });

    logger.info("Alert resolved", {
      context: { alertId },
      tags: ["alerting", "resolved"],
    });
  }
}

// Singleton instance
let alertingServiceInstance: AlertingService | null = null;

export function getAlertingService(): AlertingService {
  if (!alertingServiceInstance) {
    alertingServiceInstance = new AlertingService();
  }
  return alertingServiceInstance;
}
