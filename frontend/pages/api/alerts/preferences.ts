import type { NextApiRequest, NextApiResponse } from "next";
import { getAuth } from "@clerk/nextjs/server";
import { getPool } from "@/lib/server/db";

/**
 * GET /api/alerts/preferences
 * Get alert notification preferences
 *
 * POST /api/alerts/preferences
 * Update alert notification preferences
 */

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  const { orgId, userId } = getAuth(req);
  if (!orgId || !userId) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const pool = getPool();

  if (req.method === "GET") {
    try {
      const result = await pool.query(
        `
        SELECT
          anomaly_alerts,
          forecast_alerts,
          threshold_alerts,
          email_notifications
        FROM user_alert_preferences
        WHERE org_id = $1 AND user_id = $2
        `,
        [orgId, userId]
      );

      // Default preferences if none exist
      const preferences = result.rows[0] || {
        anomaly_alerts: true,
        forecast_alerts: true,
        threshold_alerts: true,
        email_notifications: true,
      };

      // Convert snake_case to camelCase for frontend
      return res.status(200).json({
        success: true,
        preferences: {
          anomalyAlerts: preferences.anomaly_alerts,
          forecastAlerts: preferences.forecast_alerts,
          thresholdAlerts: preferences.threshold_alerts,
          emailNotifications: preferences.email_notifications,
        },
      });
    } catch (error) {
      console.error("[alerts/preferences] GET Error:", error);
      return res.status(500).json({
        error: "Failed to fetch preferences",
        details: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }

  if (req.method === "POST") {
    try {
      const {
        anomalyAlerts,
        forecastAlerts,
        thresholdAlerts,
        emailNotifications,
      } = req.body;

      // Validate boolean fields
      if (
        typeof anomalyAlerts !== "boolean" ||
        typeof forecastAlerts !== "boolean" ||
        typeof thresholdAlerts !== "boolean" ||
        typeof emailNotifications !== "boolean"
      ) {
        return res.status(400).json({
          error: "All preference fields must be boolean values",
        });
      }

      const result = await pool.query(
        `
        INSERT INTO user_alert_preferences (
          org_id,
          user_id,
          anomaly_alerts,
          forecast_alerts,
          threshold_alerts,
          email_notifications
        ) VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT (org_id, user_id)
        DO UPDATE SET
          anomaly_alerts = EXCLUDED.anomaly_alerts,
          forecast_alerts = EXCLUDED.forecast_alerts,
          threshold_alerts = EXCLUDED.threshold_alerts,
          email_notifications = EXCLUDED.email_notifications,
          updated_at = NOW()
        RETURNING *
        `,
        [
          orgId,
          userId,
          anomalyAlerts,
          forecastAlerts,
          thresholdAlerts,
          emailNotifications,
        ]
      );

      return res.status(200).json({
        success: true,
        preferences: {
          anomalyAlerts: result.rows[0].anomaly_alerts,
          forecastAlerts: result.rows[0].forecast_alerts,
          thresholdAlerts: result.rows[0].threshold_alerts,
          emailNotifications: result.rows[0].email_notifications,
        },
      });
    } catch (error) {
      console.error("[alerts/preferences] POST Error:", error);
      return res.status(500).json({
        error: "Failed to save preferences",
        details: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }

  return res.status(405).json({ error: "Method not allowed" });
}
