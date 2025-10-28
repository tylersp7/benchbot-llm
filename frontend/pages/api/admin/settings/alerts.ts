/**
 * Alert Settings Management API
 *
 * REASONING:
 * Allows admins to configure organization-level alert notification settings.
 * Enables/disables alert channels and sets custom thresholds.
 *
 * DESIGN DECISIONS:
 * - Requires ADMIN+ role authorization
 * - Org-scoped (can only modify own org's settings)
 * - Audit logging for configuration changes
 * - Returns masked webhook URLs for security
 * - Validates webhook URLs and email addresses
 *
 * ENDPOINTS:
 * - GET  /api/admin/settings/alerts - Retrieve current settings
 * - POST /api/admin/settings/alerts - Update settings
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { authenticateApiRequest } from "@/lib/server/auth";
import { requireAccess, logAudit } from "@/lib/server/authz";
import { withPgClient } from "@/lib/server/db";
import { createLogger } from "@/lib/logger";

const logger = createLogger();

interface AlertSettings {
  alertEmail?: string;
  alertWebhookUrl?: string;
  alertSlackWebhookUrl?: string;
  alertPagerdutyRoutingKey?: string;
  alertThresholdPercent?: number;
  alertEnabled?: boolean;
  notifyOnWarning?: boolean;
  notifyOnCritical?: boolean;
}

interface AlertSettingsResponse {
  ok: boolean;
  settings?: AlertSettings;
  message?: string;
  error?: string;
}

/**
 * Mask sensitive webhook URLs for display
 */
function maskWebhookUrl(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  try {
    const parsed = new URL(url);
    return `${parsed.protocol}//${parsed.host}/***`;
  } catch {
    return "***";
  }
}

/**
 * GET handler - Retrieve current alert settings
 */
async function handleGet(
  req: NextApiRequest,
  res: NextApiResponse<AlertSettingsResponse>,
  orgId: string
) {
  try {
    const settings = await withPgClient(async (client) => {
      const result = await client.query(
        `
        SELECT
          alert_email,
          alert_webhook_url,
          alert_slack_webhook_url,
          alert_pagerduty_routing_key,
          alert_threshold_percent,
          alert_enabled,
          notify_on_warning,
          notify_on_critical
        FROM org_settings
        WHERE org_id = $1
        `,
        [orgId]
      );

      if (result.rows.length === 0) {
        // Return default settings if not configured yet
        return {
          alertEmail: undefined,
          alertWebhookUrl: undefined,
          alertSlackWebhookUrl: undefined,
          alertPagerdutyRoutingKey: undefined,
          alertThresholdPercent: 20,
          alertEnabled: true,
          notifyOnWarning: true,
          notifyOnCritical: true,
        };
      }

      const row = result.rows[0];
      return {
        alertEmail: row.alert_email || undefined,
        alertWebhookUrl: maskWebhookUrl(row.alert_webhook_url),
        alertSlackWebhookUrl: maskWebhookUrl(row.alert_slack_webhook_url),
        alertPagerdutyRoutingKey: row.alert_pagerduty_routing_key
          ? "***"
          : undefined,
        alertThresholdPercent: row.alert_threshold_percent,
        alertEnabled: row.alert_enabled,
        notifyOnWarning: row.notify_on_warning,
        notifyOnCritical: row.notify_on_critical,
      };
    });

    return res.status(200).json({
      ok: true,
      settings,
    });
  } catch (error) {
    logger.error(
      "Failed to retrieve alert settings",
      error as Error,
      {
        context: { orgId },
        tags: ["alert-settings", "error"],
      }
    );

    return res.status(500).json({
      ok: false,
      error: "Failed to retrieve alert settings",
    });
  }
}

/**
 * POST handler - Update alert settings
 */
async function handlePost(
  req: NextApiRequest,
  res: NextApiResponse<AlertSettingsResponse>,
  orgId: string,
  userId: string
) {
  try {
    const updates: AlertSettings = req.body;

    // Validate inputs
    if (
      updates.alertThresholdPercent !== undefined &&
      (updates.alertThresholdPercent < 1 || updates.alertThresholdPercent > 100)
    ) {
      return res.status(400).json({
        ok: false,
        error: "Alert threshold must be between 1 and 100",
      });
    }

    if (updates.alertEmail !== undefined && updates.alertEmail.length > 0) {
      // Basic email validation
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(updates.alertEmail)) {
        return res.status(400).json({
          ok: false,
          error: "Invalid email address",
        });
      }
    }

    // Validate webhook URLs
    for (const key of ["alertWebhookUrl", "alertSlackWebhookUrl"] as const) {
      if (updates[key] !== undefined && updates[key]!.length > 0) {
        try {
          new URL(updates[key]!);
        } catch {
          return res.status(400).json({
            ok: false,
            error: `Invalid ${key}`,
          });
        }
      }
    }

    // Upsert settings
    await withPgClient(async (client) => {
      await client.query(
        `
        INSERT INTO org_settings (
          org_id,
          alert_email,
          alert_webhook_url,
          alert_slack_webhook_url,
          alert_pagerduty_routing_key,
          alert_threshold_percent,
          alert_enabled,
          notify_on_warning,
          notify_on_critical
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        ON CONFLICT (org_id) DO UPDATE SET
          alert_email = COALESCE($2, org_settings.alert_email),
          alert_webhook_url = COALESCE($3, org_settings.alert_webhook_url),
          alert_slack_webhook_url = COALESCE($4, org_settings.alert_slack_webhook_url),
          alert_pagerduty_routing_key = COALESCE($5, org_settings.alert_pagerduty_routing_key),
          alert_threshold_percent = COALESCE($6, org_settings.alert_threshold_percent),
          alert_enabled = COALESCE($7, org_settings.alert_enabled),
          notify_on_warning = COALESCE($8, org_settings.notify_on_warning),
          notify_on_critical = COALESCE($9, org_settings.notify_on_critical),
          updated_at = NOW()
        `,
        [
          orgId,
          updates.alertEmail || null,
          updates.alertWebhookUrl || null,
          updates.alertSlackWebhookUrl || null,
          updates.alertPagerdutyRoutingKey || null,
          updates.alertThresholdPercent || null,
          updates.alertEnabled !== undefined ? updates.alertEnabled : null,
          updates.notifyOnWarning !== undefined ? updates.notifyOnWarning : null,
          updates.notifyOnCritical !== undefined ? updates.notifyOnCritical : null,
        ]
      );
    });

    // Audit log
    await logAudit({
      userId,
      orgId,
      action: "alert_settings.updated",
      resource: "org_settings",
      resourceId: orgId,
      metadata: {
        updates: {
          ...updates,
          // Mask sensitive data in audit log
          alertWebhookUrl: maskWebhookUrl(updates.alertWebhookUrl),
          alertSlackWebhookUrl: maskWebhookUrl(updates.alertSlackWebhookUrl),
          alertPagerdutyRoutingKey: updates.alertPagerdutyRoutingKey
            ? "***"
            : undefined,
        },
      },
    });

    logger.info("Alert settings updated", {
      context: {
        orgId,
        userId,
        updatedFields: Object.keys(updates),
      },
      tags: ["alert-settings", "update"],
    });

    return res.status(200).json({
      ok: true,
      message: "Alert settings updated successfully",
    });
  } catch (error) {
    logger.error(
      "Failed to update alert settings",
      error as Error,
      {
        context: { orgId },
        tags: ["alert-settings", "error"],
      }
    );

    return res.status(500).json({
      ok: false,
      error: "Failed to update alert settings",
    });
  }
}

/**
 * Main handler
 */
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<AlertSettingsResponse>
) {
  // Authenticate and authorize
  let auth;
  try {
    auth = await authenticateApiRequest(req, ["ADMIN", "OWNER"]);
    await requireAccess(auth, "settings", "write", {
      fallbackRoles: ["ADMIN", "OWNER"],
    });
  } catch (error) {
    const err = error as { status?: number; message?: string };
    return res
      .status(err.status ?? 401)
      .json({ ok: false, error: err.message ?? "Unauthorized" });
  }

  // Route by method
  if (req.method === "GET") {
    return handleGet(req, res, auth.orgId!);
  } else if (req.method === "POST") {
    return handlePost(req, res, auth.orgId!, auth.userId);
  } else {
    res.setHeader("Allow", ["GET", "POST"]);
    return res.status(405).json({
      ok: false,
      error: "Method not allowed",
    });
  }
}
