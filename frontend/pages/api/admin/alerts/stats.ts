/**
 * Alert Statistics API
 *
 * REASONING:
 * Provides aggregated alert statistics for monitoring dashboard.
 * Helps operations teams understand alert patterns and system health.
 *
 * DESIGN DECISIONS:
 * - Requires ADMIN+ role authorization
 * - Org-scoped (can only view own org's stats unless OWNER)
 * - 30-day window for trending data
 * - Excludes archived alerts from active counts
 * - Efficient aggregation queries with indexes
 *
 * ENDPOINT: GET /api/admin/alerts/stats
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { authenticateApiRequest } from "@/lib/server/auth";
import { requireAccess } from "@/lib/server/authz";
import { withPgClient } from "@/lib/server/db";
import { createLogger } from "@/lib/logger";

const logger = createLogger();

interface AlertStats {
  total: number;
  critical: number;
  warning: number;
  active: number;
  resolved: number;
  archived: number;
  avgResolutionHours: number;
  topAlertingOrgs: Array<{
    orgName: string;
    alertCount: number;
    criticalCount: number;
  }>;
  dailyTrend: Array<{
    date: string;
    critical: number;
    warning: number;
  }>;
}

interface AlertStatsResponse {
  ok: boolean;
  stats?: AlertStats;
  error?: string;
}

/**
 * Get alert statistics for the last 30 days
 */
async function getAlertStats(orgId: string): Promise<AlertStats> {
  return withPgClient(async (client) => {
    // Get overall counts
    const countsResult = await client.query(
      `
      SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN severity = 'critical' THEN 1 ELSE 0 END) AS critical,
        SUM(CASE WHEN severity = 'warning' THEN 1 ELSE 0 END) AS warning,
        SUM(CASE WHEN resolved_at IS NULL AND archived_at IS NULL THEN 1 ELSE 0 END) AS active,
        SUM(CASE WHEN resolved_at IS NOT NULL THEN 1 ELSE 0 END) AS resolved,
        SUM(CASE WHEN archived_at IS NOT NULL THEN 1 ELSE 0 END) AS archived,
        AVG(
          CASE
            WHEN resolved_at IS NOT NULL
            THEN EXTRACT(EPOCH FROM (resolved_at - created_at)) / 3600
            ELSE NULL
          END
        ) AS avg_resolution_hours
      FROM forecast_accuracy_alerts
      WHERE org_id = $1
        AND created_at > NOW() - INTERVAL '30 days'
      `,
      [orgId]
    );

    const counts = countsResult.rows[0];

    // Get daily trend (last 30 days)
    const trendResult = await client.query(
      `
      SELECT
        DATE(created_at) AS date,
        SUM(CASE WHEN severity = 'critical' THEN 1 ELSE 0 END) AS critical,
        SUM(CASE WHEN severity = 'warning' THEN 1 ELSE 0 END) AS warning
      FROM forecast_accuracy_alerts
      WHERE org_id = $1
        AND created_at > NOW() - INTERVAL '30 days'
      GROUP BY DATE(created_at)
      ORDER BY DATE(created_at) DESC
      `,
      [orgId]
    );

    // Get top alerting orgs (only for OWNER role - cross-org view)
    // For now, just return empty array since we're org-scoped
    const topAlertingOrgs: Array<{
      orgName: string;
      alertCount: number;
      criticalCount: number;
    }> = [];

    return {
      total: parseInt(counts.total || "0"),
      critical: parseInt(counts.critical || "0"),
      warning: parseInt(counts.warning || "0"),
      active: parseInt(counts.active || "0"),
      resolved: parseInt(counts.resolved || "0"),
      archived: parseInt(counts.archived || "0"),
      avgResolutionHours: parseFloat(counts.avg_resolution_hours || "0"),
      topAlertingOrgs,
      dailyTrend: trendResult.rows.map((row) => ({
        date: row.date,
        critical: parseInt(row.critical || "0"),
        warning: parseInt(row.warning || "0"),
      })),
    };
  });
}

/**
 * Main handler
 */
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<AlertStatsResponse>
) {
  // Only allow GET
  if (req.method !== "GET") {
    res.setHeader("Allow", ["GET"]);
    return res.status(405).json({
      ok: false,
      error: "Method not allowed",
    });
  }

  // Authenticate and authorize
  let auth;
  try {
    auth = await authenticateApiRequest(req, ["ADMIN", "OWNER"]);
    await requireAccess(auth, "alerts", "view", {
      fallbackRoles: ["ADMIN", "OWNER"],
    });
  } catch (error) {
    const err = error as { status?: number; message?: string };
    return res
      .status(err.status ?? 401)
      .json({ ok: false, error: err.message ?? "Unauthorized" });
  }

  try {
    const stats = await getAlertStats(auth.orgId!);

    logger.info("Alert stats retrieved", {
      context: {
        orgId: auth.orgId,
        userId: auth.userId,
        total: stats.total,
      },
      tags: ["alert-stats", "success"],
    });

    return res.status(200).json({
      ok: true,
      stats,
    });
  } catch (error) {
    logger.error(
      "Failed to retrieve alert stats",
      error as Error,
      {
        context: { orgId: auth.orgId },
        tags: ["alert-stats", "error"],
      }
    );

    return res.status(500).json({
      ok: false,
      error: "Failed to retrieve alert statistics",
    });
  }
}
