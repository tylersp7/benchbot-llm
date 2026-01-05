/**
 * Calculate Health Check Conversion Analytics Cron Job
 *
 * POST /api/cron/calculate-health-check-analytics
 *
 * Aggregates health check conversion funnel data to identify
 * which lead segments have the highest conversion rates and LTV.
 *
 * @module pages/api/cron/calculate-health-check-analytics
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { withPgClient } from "@/lib/server/db";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  // Authenticate cron request
  const authHeader = req.headers.authorization;
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const start = Date.now();

    const result = await withPgClient(async client => {
      // First, update LTV for health check leads with Stripe data
      const ltvUpdate = await client.query(
        `UPDATE public_health_checks h
         SET
           lifetime_value = sub.total_revenue,
           ltv_last_updated_at = NOW()
         FROM (
           SELECT
             o.id as org_id,
             SUM(COALESCE((s.status->>'amount_total')::numeric / 100, 0)) as total_revenue
           FROM orgs o
           LEFT JOIN stripe_subscriptions s ON o.stripe_customer_id = s.customer_id
           WHERE o.id IN (
             SELECT DISTINCT converted_org_id
             FROM public_health_checks
             WHERE converted_org_id IS NOT NULL
               AND (ltv_last_updated_at IS NULL OR ltv_last_updated_at < NOW() - INTERVAL '1 day')
           )
           GROUP BY o.id
         ) sub
         WHERE h.converted_org_id = sub.org_id`
      );

      // Calculate aggregate analytics
      const analyticsResult = await client.query<{ rows_updated: number }>(
        `SELECT calculate_health_check_conversion_analytics() as rows_updated`
      );

      // Get summary stats
      const summaryResult = await client.query<{
        total_segments: string;
        high_value_segments: string;
        avg_conversion_rate: string;
      }>(
        `SELECT
          COUNT(*) as total_segments,
          COUNT(*) FILTER (WHERE segment_value_score >= 70) as high_value_segments,
          AVG(paid_conversion_rate) FILTER (WHERE paid_conversion_rate IS NOT NULL) as avg_conversion_rate
         FROM health_check_conversion_analytics`
      );

      const summary = summaryResult.rows[0];

      return {
        ltvUpdated: ltvUpdate.rowCount ?? 0,
        segmentsCalculated: analyticsResult.rows[0]?.rows_updated ?? 0,
        totalSegments: parseInt(summary?.total_segments || "0", 10),
        highValueSegments: parseInt(summary?.high_value_segments || "0", 10),
        avgConversionRate: summary?.avg_conversion_rate
          ? `${(parseFloat(summary.avg_conversion_rate) * 100).toFixed(1)}%`
          : null,
      };
    });

    const duration = Date.now() - start;

    console.log("[cron/calculate-health-check-analytics] Complete:", {
      ...result,
      duration_ms: duration,
    });

    return res.status(200).json({
      ok: true,
      ...result,
      duration_ms: duration,
    });
  } catch (error) {
    console.error("[cron/calculate-health-check-analytics] Failed:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return res.status(500).json({ error: message });
  }
}
