import type { NextApiRequest, NextApiResponse } from "next";
import { getAuth } from "@clerk/nextjs/server";
import { getPool } from "@/lib/server/db";

/**
 * POST /api/alerts/dismiss-all
 * Dismiss all active alerts for the organization
 */

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const { orgId } = getAuth(req);
    if (!orgId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const pool = getPool();

    const result = await pool.query(
      `
      UPDATE alerts
      SET dismissed = true, dismissed_at = NOW()
      WHERE org_id = $1 AND dismissed = false
      RETURNING alert_id
      `,
      [orgId]
    );

    return res.status(200).json({
      success: true,
      dismissedCount: result.rows.length,
    });
  } catch (error) {
    console.error("[alerts/dismiss-all] Error:", error);
    return res.status(500).json({
      error: "Failed to dismiss alerts",
      details: error instanceof Error ? error.message : "Unknown error",
    });
  }
}
