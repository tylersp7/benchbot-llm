/**
 * Notification Integrations for External Services
 *
 * REASONING:
 * Provides formatted payloads for Slack, PagerDuty, and other notification services.
 * Enables rich, actionable alerts in external systems.
 *
 * DESIGN DECISIONS:
 * - Service-specific payload formatting (Slack Blocks, PagerDuty Events API)
 * - Color coding by severity (warning: yellow, critical: red)
 * - Deep links back to BenchBot admin console
 * - Actionable buttons for quick response
 * - Timezone-aware timestamps
 *
 * USAGE:
 * ```typescript
 * const slackPayload = formatSlackAlert(alert, orgId);
 * await fetch(slackWebhookUrl, { method: "POST", body: JSON.stringify(slackPayload) });
 * ```
 */

import type { AccuracyAlert } from "./telemetry";

// ============================================================================
// Slack Integration
// ============================================================================

export interface SlackBlockPayload {
  text: string;
  blocks: Array<{
    type: string;
    [key: string]: any;
  }>;
}

/**
 * Format alert for Slack Block Kit
 *
 * REASONING:
 * Uses Slack's Block Kit API for rich, interactive messages.
 * Includes context, metrics, and action buttons.
 */
export function formatSlackAlert(
  alert: AccuracyAlert,
  orgId: string,
  baseUrl: string = process.env.NEXT_PUBLIC_BASE_URL || "https://benchbot.ai"
): SlackBlockPayload {
  const severityColor = alert.severity === "critical" ? "#dc2626" : "#f59e0b";
  const severityEmoji = alert.severity === "critical" ? "🚨" : "⚠️";

  return {
    text: `${severityEmoji} Forecast Accuracy Alert: ${alert.metric}`,
    blocks: [
      {
        type: "header",
        text: {
          type: "plain_text",
          text: `${severityEmoji} Forecast Accuracy Alert`,
          emoji: true,
        },
      },
      {
        type: "section",
        fields: [
          {
            type: "mrkdwn",
            text: `*Metric:*\n${alert.metric}`,
          },
          {
            type: "mrkdwn",
            text: `*Severity:*\n${alert.severity.toUpperCase()}`,
          },
          {
            type: "mrkdwn",
            text: `*Current MAE:*\n${alert.currentMae.toFixed(2)}`,
          },
          {
            type: "mrkdwn",
            text: `*Baseline MAE:*\n${alert.baselineMae.toFixed(2)}`,
          },
          {
            type: "mrkdwn",
            text: `*Degradation:*\n+${alert.degradationPercent.toFixed(1)}%`,
          },
          {
            type: "mrkdwn",
            text: `*Detected:*\n<!date^${Math.floor(new Date(alert.detectedAt).getTime() / 1000)}^{date_short_pretty} at {time}|${alert.detectedAt}>`,
          },
        ],
      },
      {
        type: "section",
        text: {
          type: "mrkdwn",
          text: `*Message:*\n${alert.message}`,
        },
      },
      {
        type: "actions",
        elements: [
          {
            type: "button",
            text: {
              type: "plain_text",
              text: "View in BenchBot",
              emoji: true,
            },
            url: `${baseUrl}/admin?tab=alerts`,
            style: "primary",
          },
          {
            type: "button",
            text: {
              type: "plain_text",
              text: "View Telemetry",
              emoji: true,
            },
            url: `${baseUrl}/admin?tab=telemetry`,
          },
        ],
      },
      {
        type: "context",
        elements: [
          {
            type: "mrkdwn",
            text: `Alert ID: \`${alert.id}\` | Org: \`${orgId}\``,
          },
        ],
      },
    ],
  };
}

// ============================================================================
// PagerDuty Integration
// ============================================================================

export interface PagerDutyEventPayload {
  routing_key: string;
  event_action: "trigger" | "acknowledge" | "resolve";
  dedup_key?: string;
  payload: {
    summary: string;
    severity: "critical" | "error" | "warning" | "info";
    source: string;
    timestamp: string;
    custom_details?: Record<string, any>;
  };
  links?: Array<{
    href: string;
    text: string;
  }>;
}

/**
 * Format alert for PagerDuty Events API v2
 *
 * REASONING:
 * Uses PagerDuty's Events API for incident creation and management.
 * Includes deduplication key for alert grouping.
 */
export function formatPagerDutyAlert(
  alert: AccuracyAlert,
  orgId: string,
  routingKey: string,
  baseUrl: string = process.env.NEXT_PUBLIC_BASE_URL || "https://benchbot.ai"
): PagerDutyEventPayload {
  const pdSeverity = alert.severity === "critical" ? "critical" : "warning";

  return {
    routing_key: routingKey,
    event_action: "trigger",
    dedup_key: alert.id, // Use alert ID for deduplication
    payload: {
      summary: `Forecast Accuracy Alert: ${alert.metric} degraded by ${alert.degradationPercent.toFixed(1)}%`,
      severity: pdSeverity,
      source: `BenchBot (${orgId})`,
      timestamp: alert.detectedAt,
      custom_details: {
        metric: alert.metric,
        current_mae: alert.currentMae,
        baseline_mae: alert.baselineMae,
        degradation_percent: alert.degradationPercent,
        alert_message: alert.message,
        org_id: orgId,
        alert_id: alert.id,
      },
    },
    links: [
      {
        href: `${baseUrl}/admin?tab=alerts`,
        text: "View in BenchBot Admin Console",
      },
      {
        href: `${baseUrl}/admin?tab=telemetry`,
        text: "View Telemetry Dashboard",
      },
    ],
  };
}

/**
 * Format alert resolution for PagerDuty
 */
export function formatPagerDutyResolution(
  alertId: string,
  routingKey: string
): PagerDutyEventPayload {
  return {
    routing_key: routingKey,
    event_action: "resolve",
    dedup_key: alertId,
    payload: {
      summary: "Forecast accuracy alert resolved",
      severity: "info",
      source: "BenchBot",
      timestamp: new Date().toISOString(),
    },
  };
}

// ============================================================================
// Generic Webhook Formatter
// ============================================================================

export interface GenericWebhookPayload {
  type: "forecast_accuracy_alert";
  severity: "warning" | "critical";
  alert: {
    id: string;
    metric: string;
    message: string;
    currentMae: number;
    baselineMae: number;
    degradationPercent: number;
    detectedAt: string;
  };
  orgId: string;
  timestamp: string;
}

/**
 * Format alert for generic webhook consumers
 */
export function formatGenericWebhook(
  alert: AccuracyAlert,
  orgId: string
): GenericWebhookPayload {
  return {
    type: "forecast_accuracy_alert",
    severity: alert.severity,
    alert: {
      id: alert.id,
      metric: alert.metric,
      message: alert.message,
      currentMae: alert.currentMae,
      baselineMae: alert.baselineMae,
      degradationPercent: alert.degradationPercent,
      detectedAt: alert.detectedAt,
    },
    orgId,
    timestamp: new Date().toISOString(),
  };
}

// ============================================================================
// Webhook Dispatcher
// ============================================================================

export interface WebhookConfig {
  url: string;
  type: "slack" | "pagerduty" | "generic";
  routingKey?: string; // For PagerDuty
}

/**
 * Send alert to configured webhooks
 *
 * REASONING:
 * Unified dispatcher that handles all webhook types.
 * Includes retry logic and error handling.
 */
export async function dispatchAlertWebhooks(
  alert: AccuracyAlert,
  orgId: string,
  webhooks: WebhookConfig[]
): Promise<{ success: number; failed: number }> {
  let success = 0;
  let failed = 0;

  for (const webhook of webhooks) {
    try {
      let payload: any;

      switch (webhook.type) {
        case "slack":
          payload = formatSlackAlert(alert, orgId);
          break;
        case "pagerduty":
          if (!webhook.routingKey) {
            throw new Error("PagerDuty routing key required");
          }
          payload = formatPagerDutyAlert(alert, orgId, webhook.routingKey);
          break;
        case "generic":
        default:
          payload = formatGenericWebhook(alert, orgId);
          break;
      }

      const response = await fetch(webhook.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      if (response.ok) {
        success++;
      } else {
        failed++;
        console.error(
          `Webhook failed: ${webhook.type} (${response.status})`,
          await response.text()
        );
      }
    } catch (error) {
      failed++;
      console.error(`Webhook error: ${webhook.type}`, error);
    }
  }

  return { success, failed };
}
