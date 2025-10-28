/**
 * Test Zenduty Integration
 *
 * REASONING:
 * Allows admins to send a test alert to Zenduty to verify integration is working.
 *
 * DESIGN DECISIONS:
 * - Requires ADMIN+ role
 * - Uses mock alert data with clear "TEST ALERT" indication
 * - Returns success/failure status for debugging
 *
 * ENDPOINT: POST /api/admin/test-zenduty
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { authenticateApiRequest } from "@/lib/server/auth";
import { requireAccess } from "@/lib/server/authz";
import { createLogger } from "@/lib/logger";
import { formatZendutyAlert } from "@/lib/server/notification-integrations";

const logger = createLogger();

interface TestZendutyResponse {
  ok: boolean;
  message?: string;
  error?: string;
  details?: {
    webhookConfigured: boolean;
    webhookUrl?: string;
    statusCode?: number;
    responseBody?: string;
  };
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<TestZendutyResponse>
) {
  // Only allow POST
  if (req.method !== "POST") {
    res.setHeader("Allow", ["POST"]);
    return res.status(405).json({
      ok: false,
      error: "Method not allowed",
    });
  }

  // Authenticate and authorize
  let auth;
  try {
    auth = await authenticateApiRequest(req, ["ADMIN", "OWNER"]);
    await requireAccess(auth, "alerts", "write", {
      fallbackRoles: ["ADMIN", "OWNER"],
    });
  } catch (error) {
    const err = error as { status?: number; message?: string };
    return res
      .status(err.status ?? 401)
      .json({ ok: false, error: err.message ?? "Unauthorized" });
  }

  try {
    // Check if Zenduty webhook is configured
    const zendutyWebhookUrl = process.env.ZENDUTY_WEBHOOK_URL;

    if (!zendutyWebhookUrl) {
      return res.status(200).json({
        ok: false,
        error: "ZENDUTY_WEBHOOK_URL environment variable not configured",
        details: {
          webhookConfigured: false,
        },
      });
    }

    // Create a test alert
    const testAlert = {
      id: `test-alert-${Date.now()}`,
      metric: "TEST METRIC - Ignore",
      message: "🧪 This is a TEST alert from BenchBot. Please ignore.",
      severity: "warning" as const,
      currentMae: 0.25,
      baselineMae: 0.20,
      degradationPercent: 25.0,
      detectedAt: new Date().toISOString(),
    };

    // Format for Zenduty
    const zendutyPayload = formatZendutyAlert(testAlert, auth.orgId!);

    // Send to Zenduty
    const response = await fetch(zendutyWebhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(zendutyPayload),
    });

    const responseText = await response.text();

    if (response.ok) {
      logger.info("Test Zenduty alert sent successfully", {
        context: {
          orgId: auth.orgId,
          userId: auth.userId,
          alertId: testAlert.id,
        },
        tags: ["alerting", "zenduty", "test"],
      });

      return res.status(200).json({
        ok: true,
        message: "Test alert sent to Zenduty successfully! Check your Zenduty dashboard for the incident.",
        details: {
          webhookConfigured: true,
          webhookUrl: `${zendutyWebhookUrl.substring(0, 50)}...`,
          statusCode: response.status,
          responseBody: responseText,
        },
      });
    } else {
      logger.error("Test Zenduty alert failed", new Error(`HTTP ${response.status}`), {
        context: {
          orgId: auth.orgId,
          statusCode: response.status,
          responseBody: responseText,
        },
        tags: ["alerting", "zenduty", "test", "error"],
      });

      return res.status(200).json({
        ok: false,
        error: `Zenduty webhook returned error: ${response.status}`,
        details: {
          webhookConfigured: true,
          webhookUrl: `${zendutyWebhookUrl.substring(0, 50)}...`,
          statusCode: response.status,
          responseBody: responseText,
        },
      });
    }
  } catch (error) {
    logger.error("Failed to send test Zenduty alert", error as Error, {
      context: { orgId: auth.orgId },
      tags: ["alerting", "zenduty", "test", "error"],
    });

    return res.status(500).json({
      ok: false,
      error: "Failed to send test alert",
      details: {
        webhookConfigured: !!process.env.ZENDUTY_WEBHOOK_URL,
      },
    });
  }
}
