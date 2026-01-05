import type { NextApiRequest, NextApiResponse } from "next";
import { getAuth } from "@clerk/nextjs/server";
import { getPool } from "@/lib/server/db";

/**
 * GET /api/alerts
 * List alerts with optional filtering
 *
 * POST /api/alerts
 * Create a new alert
 */

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  const { orgId, userId } = getAuth(req);
  if (!orgId) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const pool = getPool();

  if (req.method === "GET") {
    try {
      const { status, type } = req.query;

      let query = `
        SELECT
          a.alert_id as id,
          a.alert_type as type,
          a.severity,
          a.title,
          a.message,
          a.metric_name as metric,
          a.current_value as value,
          a.threshold_value as threshold,
          a.created_at as timestamp,
          a.dismissed,
          a.action_url,
          a.action_label
        FROM alerts a
        WHERE a.org_id = $1
      `;

      const params: any[] = [orgId];

      if (status === "active") {
        query += ` AND a.dismissed = false`;
      } else if (status === "dismissed") {
        query += ` AND a.dismissed = true`;
      }

      if (type && type !== "all") {
        query += ` AND a.alert_type = $${params.length + 1}`;
        params.push(type);
      }

      query += ` ORDER BY a.created_at DESC LIMIT 100`;

      const result = await pool.query(query, params);

      return res.status(200).json({
        success: true,
        alerts: result.rows,
        count: result.rows.length,
      });
    } catch (error) {
      console.error("[alerts] GET Error:", error);
      return res.status(500).json({
        error: "Failed to fetch alerts",
        details: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }

  if (req.method === "POST") {
    try {
      const {
        type,
        severity,
        title,
        message,
        metric,
        value,
        threshold,
        actionUrl,
        actionLabel,
      } = req.body;

      // Validate required fields
      if (!type || !severity || !title || !message) {
        return res.status(400).json({
          error: "Missing required fields: type, severity, title, message",
        });
      }

      const result = await pool.query(
        `
        INSERT INTO alerts (
          org_id,
          user_id,
          alert_type,
          severity,
          title,
          message,
          metric_name,
          current_value,
          threshold_value,
          action_url,
          action_label,
          dismissed
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, false)
        RETURNING alert_id as id, created_at as timestamp
        `,
        [
          orgId,
          userId,
          type,
          severity,
          title,
          message,
          metric || null,
          value || null,
          threshold || null,
          actionUrl || null,
          actionLabel || null,
        ]
      );

      return res.status(201).json({
        success: true,
        alert: {
          id: result.rows[0].id,
          timestamp: result.rows[0].timestamp,
          ...req.body,
        },
      });
    } catch (error) {
      console.error("[alerts] POST Error:", error);
      return res.status(500).json({
        error: "Failed to create alert",
        details: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }

  return res.status(405).json({ error: "Method not allowed" });
}
