/**
 * Anomaly Detection API
 *
 * GET: Fetch detected anomalies for the organization
 * POST: Trigger anomaly detection analysis
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { getAuth } from "@clerk/nextjs/server";
import {
  runAnomalyDetection,
  loadRecentAnomalies,
  type AnomalyDetectionConfig,
  type AnomalySeverity,
} from "@/lib/server/anomaly-detection";
import { trackServerEvent } from "@/lib/analytics";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  const { userId, orgId } = getAuth(req);
  if (!userId || !orgId) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  // GET: Fetch recent anomalies
  if (req.method === "GET") {
    try {
      const {
        metric,
        severity,
        limit = "50",
      } = req.query as {
        metric?: string;
        severity?: AnomalySeverity;
        limit?: string;
      };

      const anomalies = await loadRecentAnomalies(orgId, {
        metric,
        severity,
        limit: parseInt(limit, 10),
      });

      // Group by severity for summary
      const summary = {
        critical: anomalies.filter((a) => a.severity === "critical").length,
        warning: anomalies.filter((a) => a.severity === "warning").length,
        info: anomalies.filter((a) => a.severity === "info").length,
        total: anomalies.length,
      };

      trackServerEvent("anomalies_viewed", {
        orgId,
        anomalyCount: anomalies.length,
      });

      return res.status(200).json({
        success: true,
        data: {
          anomalies,
          summary,
        },
      });
    } catch (error) {
      console.error("Failed to fetch anomalies:", error);
      return res.status(500).json({ error: "Failed to fetch anomalies" });
    }
  }

  // POST: Run anomaly detection
  if (req.method === "POST") {
    try {
      const {
        metrics,
        sensitivity = "medium",
      } = req.body as {
        metrics?: string[];
        sensitivity?: "high" | "medium" | "low";
      };

      const config: AnomalyDetectionConfig = {
        sensitivityLevel: sensitivity,
      };

      const results = await runAnomalyDetection(orgId, {
        metrics,
        config,
        saveResults: true,
      });

      // Calculate totals
      const totalAnomalies = results.reduce(
        (sum, r) => sum + r.anomalies.length,
        0
      );
      const criticalCount = results.reduce(
        (sum, r) =>
          sum + r.anomalies.filter((a) => a.severity === "critical").length,
        0
      );

      trackServerEvent("anomaly_detection_run", {
        orgId,
        metricsAnalyzed: results.length,
        anomaliesFound: totalAnomalies,
        criticalAnomalies: criticalCount,
      });

      return res.status(200).json({
        success: true,
        data: {
          results,
          summary: {
            metricsAnalyzed: results.length,
            totalAnomalies,
            criticalCount,
          },
        },
      });
    } catch (error) {
      console.error("Anomaly detection failed:", error);
      return res.status(500).json({ error: "Anomaly detection failed" });
    }
  }

  res.setHeader("Allow", ["GET", "POST"]);
  return res.status(405).json({ error: `Method ${req.method} not allowed` });
}
