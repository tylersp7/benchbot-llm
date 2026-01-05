/**
 * Forecast Telemetry Dashboard API
 *
 * REASONING:
 * Provides aggregated forecast performance metrics for observability dashboards.
 * Enables real-time monitoring of model accuracy, runtime, and costs.
 *
 * SECURITY:
 * - Requires authenticated user with ANALYST+ role
 * - Org-scoped data access enforced
 * - Audit logging for sensitive operations
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { authenticateApiRequest } from "@/lib/server/auth";
import { requireAccess, logAudit } from "@/lib/server/authz";
import { getTelemetryService } from "@/lib/server/telemetry";
import type {
  ForecastTelemetryStats,
  FoundationModelTelemetry,
  ModelPerformanceTrend,
  AccuracyAlert,
} from "@/lib/server/telemetry";

interface TelemetryResponse {
  ok: boolean;
  stats?: ForecastTelemetryStats;
  foundationModels?: FoundationModelTelemetry;
  modelTrends?: ModelPerformanceTrend[];
  alerts?: AccuracyAlert[];
  error?: string;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<TelemetryResponse>
) {
  if (req.method !== "GET") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  // Authenticate and authorize
  let auth;
  try {
    auth = await authenticateApiRequest(req, ["ANALYST", "ADMIN", "OWNER"]);
    await requireAccess(auth, "report", "view", {
      fallbackRoles: ["ANALYST", "ADMIN", "OWNER"],
    });
  } catch (error) {
    const err = error as { status?: number; message?: string };
    return res
      .status(err.status ?? 401)
      .json({ ok: false, error: err.message ?? "Unauthorized" });
  }

  try {
    const { orgId } = auth;
    const {
      daysBack = "30",
      includeFoundationModels = "true",
      includeModelTrends = "true",
      includeAlerts = "true",
      alertThreshold = "20",
    } = req.query;

    const daysBackNum = parseInt(daysBack as string);
    const alertThresholdNum = parseInt(alertThreshold as string);

    const telemetryService = getTelemetryService();

    // Fetch telemetry data (parallel requests for performance)
    const [stats, foundationModels, modelTrends, alerts] = await Promise.all([
      telemetryService.getForecastStats(orgId, daysBackNum),
      includeFoundationModels === "true"
        ? telemetryService.getFoundationModelTelemetry(orgId, daysBackNum)
        : Promise.resolve(undefined),
      includeModelTrends === "true"
        ? telemetryService.getModelPerformanceTrends(
            orgId,
            undefined,
            daysBackNum
          )
        : Promise.resolve(undefined),
      includeAlerts === "true"
        ? telemetryService.detectAccuracyDegradation(orgId, alertThresholdNum)
        : Promise.resolve(undefined),
    ]);

    // Log audit trail for sensitive queries
    if (includeAlerts === "true" && alerts && alerts.length > 0) {
      await logAudit({
        userId: auth.userId,
        orgId: auth.orgId!,
        action: "telemetry.alerts_viewed",
        resource: "forecast",
        refId: orgId,
        meta: {
          alertCount: alerts.length,
          criticalAlerts: alerts.filter(a => a.severity === "critical").length,
        },
      });
    }

    return res.status(200).json({
      ok: true,
      stats,
      foundationModels,
      modelTrends,
      alerts,
    });
  } catch (error) {
    console.error("[Telemetry API] Error fetching telemetry:", error);
    return res.status(500).json({
      ok: false,
      error: "Failed to fetch telemetry data",
    });
  }
}
