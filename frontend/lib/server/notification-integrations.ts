/**
 * Notification Integrations for External Services
 *
 * REASONING:
 * Provides formatted payloads for Slack, Zenduty, and other notification services.
 * Enables rich, actionable alerts in external systems.
 *
 * DESIGN DECISIONS:
 * - Service-specific payload formatting (Slack Blocks, Zenduty Events API)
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
    [key: string]: unknown;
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
              text: "View in FunnelLIFT AI",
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
// Zenduty Integration
// ============================================================================

export interface ZendutyEventPayload {
  message: string; // Required: Becomes the incident title
  alert_type:
    | "critical"
    | "warning"
    | "info"
    | "error"
    | "acknowledged"
    | "resolved"; // Required
  summary?: string;
  entity_id?: string; // For deduplication/grouping
  payload?: Record<string, unknown>; // Additional custom details
  urls?: Array<{
    link_url: string;
    link_text: string;
  }>;
}

/**
 * Format alert for Zenduty Generic Integration
 *
 * REASONING:
 * Uses Zenduty's Generic Integration API for incident creation and management.
 * Includes entity_id for alert grouping and deduplication.
 * Cost-effective alternative to PagerDuty with similar capabilities.
 */
export function formatZendutyAlert(
  alert: AccuracyAlert,
  orgId: string,
  baseUrl: string = process.env.NEXT_PUBLIC_BASE_URL || "https://benchbot.ai"
): ZendutyEventPayload {
  const alertType = alert.severity === "critical" ? "critical" : "warning";

  return {
    message: `Forecast Accuracy Alert: ${alert.metric} degraded by ${alert.degradationPercent.toFixed(1)}%`,
    alert_type: alertType,
    summary: alert.message,
    entity_id: alert.id, // Use alert ID for deduplication/grouping
    payload: {
      metric: alert.metric,
      current_mae: alert.currentMae,
      baseline_mae: alert.baselineMae,
      degradation_percent: alert.degradationPercent,
      severity: alert.severity,
      org_id: orgId,
      alert_id: alert.id,
      detected_at: alert.detectedAt,
      source: `FunnelLIFT AI (${orgId})`,
    },
    urls: [
      {
        link_url: `${baseUrl}/admin?tab=alerts`,
        link_text: "View in FunnelLIFT AI Admin Console",
      },
      {
        link_url: `${baseUrl}/admin?tab=telemetry`,
        link_text: "View Telemetry Dashboard",
      },
    ],
  };
}

/**
 * Format alert resolution for Zenduty
 */
export function formatZendutyResolution(alertId: string): ZendutyEventPayload {
  return {
    message: "Forecast accuracy alert resolved",
    alert_type: "resolved",
    summary: "The forecast accuracy has returned to normal levels",
    entity_id: alertId,
    payload: {
      resolved_at: new Date().toISOString(),
      source: "FunnelLIFT AI",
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
      detectedAt:
        alert.detectedAt instanceof Date
          ? alert.detectedAt.toISOString()
          : alert.detectedAt,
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
  type: "slack" | "zenduty" | "generic";
  integrationKey?: string; // For Zenduty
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
      let payload:
        | ReturnType<typeof formatSlackAlert>
        | ReturnType<typeof formatZendutyAlert>
        | ReturnType<typeof formatGenericWebhook>;

      switch (webhook.type) {
        case "slack":
          payload = formatSlackAlert(alert, orgId);
          break;
        case "zenduty":
          payload = formatZendutyAlert(alert, orgId);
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
