/**
 * Cron Job: Anomaly Detection
 *
 * Runs daily to detect anomalies across all organizations
 * with connected data sources.
 *
 * Schedule: Daily at 6 AM UTC
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { withPgClient } from "@/lib/server/db";
import {
  runAnomalyDetection,
  type AnomalyDetectionConfig,
} from "@/lib/server/anomaly-detection";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  // Verify cron secret for security
  const cronSecret = req.headers["x-cron-secret"];
  if (
    cronSecret !== process.env.CRON_SECRET &&
    process.env.NODE_ENV === "production"
  ) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  if (req.method !== "POST" && req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const startTime = Date.now();
  const results: {
    orgId: string;
    anomaliesFound: number;
    criticalCount: number;
    error?: string;
  }[] = [];

  try {
    // Get all organizations with active data
    const orgs = await withPgClient(async client => {
      const result = await client.query<{ org_id: string }>(
        `SELECT DISTINCT org_id
         FROM facts_daily
         WHERE day >= CURRENT_DATE - INTERVAL '7 days'`
      );
      return result.rows.map(r => r.org_id);
    });

    console.log(`[detect-anomalies] Running for ${orgs.length} organizations`);

    const config: AnomalyDetectionConfig = {
      sensitivityLevel: "medium",
      minDataPoints: 14,
    };

    // Process each organization
    for (const orgId of orgs) {
      try {
        const detection = await runAnomalyDetection(orgId, {
          metrics: [
            "spend",
            "conversions",
            "clicks",
            "impressions",
            "revenue",
            "cpa",
            "roas",
          ],
          config,
          saveResults: true,
        });

        const totalAnomalies = detection.reduce(
          (sum, r) => sum + r.anomalies.length,
          0
        );
        const criticalCount = detection.reduce(
          (sum, r) =>
            sum + r.anomalies.filter(a => a.severity === "critical").length,
          0
        );

        results.push({
          orgId,
          anomaliesFound: totalAnomalies,
          criticalCount,
        });

        // Create alerts for critical anomalies
        if (criticalCount > 0) {
          await createAnomalyAlerts(orgId, detection);
        }
      } catch (error) {
        console.error(`[detect-anomalies] Error for org ${orgId}:`, error);
        results.push({
          orgId,
          anomaliesFound: 0,
          criticalCount: 0,
          error: (error as Error).message,
        });
      }
    }

    const duration = Date.now() - startTime;
    const totalAnomalies = results.reduce(
      (sum, r) => sum + r.anomaliesFound,
      0
    );
    const totalCritical = results.reduce((sum, r) => sum + r.criticalCount, 0);

    console.log(
      `[detect-anomalies] Complete. Processed ${orgs.length} orgs, ` +
        `found ${totalAnomalies} anomalies (${totalCritical} critical) in ${duration}ms`
    );

    return res.status(200).json({
      success: true,
      summary: {
        organizationsProcessed: orgs.length,
        totalAnomalies,
        totalCritical,
        durationMs: duration,
      },
      results,
    });
  } catch (error) {
    console.error("[detect-anomalies] Cron job failed:", error);
    return res.status(500).json({
      error: "Anomaly detection cron failed",
      message: (error as Error).message,
    });
  }
}

async function createAnomalyAlerts(
  orgId: string,
  detection: { metric: string; anomalies: any[] }[]
): Promise<void> {
  await withPgClient(async client => {
    for (const { metric, anomalies } of detection) {
      const criticalAnomalies = anomalies.filter(
        a => a.severity === "critical"
      );

      for (const anomaly of criticalAnomalies) {
        // Check if alert already exists
        const existing = await client.query(
          `SELECT id FROM alerts
           WHERE org_id = $1
             AND alert_type = 'anomaly'
             AND metric_name = $2
             AND created_at > CURRENT_DATE - INTERVAL '1 day'`,
          [orgId, metric]
        );

        if (existing.rows.length === 0) {
          await client.query(
            `INSERT INTO alerts (org_id, alert_type, metric_name, severity, title, message, threshold_value, actual_value)
             VALUES ($1, 'anomaly', $2, $3, $4, $5, $6, $7)`,
            [
              orgId,
              metric,
              "critical",
              `Anomaly detected in ${metric}`,
              `${anomaly.anomalyType}: ${metric} is ${Math.abs(anomaly.deviation).toFixed(1)}% ${anomaly.deviation > 0 ? "above" : "below"} expected (${anomaly.algorithm})`,
              anomaly.expectedValue,
              anomaly.value,
            ]
          );
        }
      }
    }
  });
}
