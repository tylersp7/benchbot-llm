/**
 * Alert Resolution API
 *
 * REASONING:
 * Allows admins to manually mark forecast accuracy alerts as resolved.
 * Tracks resolution timestamp for auditing and historical analysis.
 *
 * DESIGN DECISIONS:
 * - Requires ADMIN+ role authorization
 * - Org-scoped security (can only resolve own org's alerts)
 * - Audit logging for compliance
 * - Idempotent (can be called multiple times safely)
 *
 * ENDPOINT: POST /api/alerts/[id]/resolve
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { authenticateApiRequest } from "@/lib/server/auth";
import { requireAccess, logAudit } from "@/lib/server/authz";
import { getAlertingService } from "@/lib/server/alerting";
import { createLogger } from "@/lib/logger";

const logger = createLogger();

interface ResolveAlertResponse {
  ok: boolean;
  message?: string;
  error?: string;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<ResolveAlertResponse>
) {
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  // Authenticate and authorize
  let auth;
  try {
    auth = await authenticateApiRequest(req, ["ADMIN", "OWNER"]);
    await requireAccess(auth, "alert", "write", {
      fallbackRoles: ["ADMIN", "OWNER"],
    });
  } catch (error) {
    const err = error as { status?: number; message?: string };
    return res
      .status(err.status ?? 401)
      .json({ ok: false, error: err.message ?? "Unauthorized" });
  }

  try {
    const { id } = req.query;

    if (typeof id !== "string") {
      return res.status(400).json({
        ok: false,
        error: "Invalid alert ID",
      });
    }

    // Verify alert belongs to user's org (alert ID format: orgId:metric:model:timestamp)
    const alertOrgId = id.split(":")[0];
    if (alertOrgId !== auth.orgId) {
      return res.status(403).json({
        ok: false,
        error: "Cannot resolve alerts from other organizations",
      });
    }

    // Resolve the alert
    const alertingService = getAlertingService();
    await alertingService.resolveAlert(id);

    // Audit log
    await logAudit({
      userId: auth.userId,
      orgId: auth.orgId!,
      action: "alert.resolved",
      resource: id, // Use alert ID as resource for specificity
      refId: id,
      meta: { // Corrected from metadata
        resolvedAt: new Date().toISOString(),
      },
    });

    logger.info("Alert resolved successfully", {
      context: {
        alertId: id,
        orgId: auth.orgId,
        userId: auth.userId,
      },
      tags: ["alerting", "resolution"],
    });

    return res.status(200).json({
      ok: true,
      message: "Alert resolved successfully",
    });
  } catch (error) {
    logger.error(
      "Failed to resolve alert",
      error as Error,
      {
        context: { alertId: req.query.id, orgId: auth?.orgId },
        tags: ["alerting", "error"],
      }
    );

    return res.status(500).json({
      ok: false,
      error: "Failed to resolve alert",
    });
  }
}
