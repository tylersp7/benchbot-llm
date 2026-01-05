/**
 * Sync Simulation Outcomes Cron Job
 *
 * POST /api/cron/sync-simulation-outcomes
 *
 * Automatically syncs actual performance metrics to past simulation scenarios.
 * Runs daily to find simulations that:
 * 1. Were created 7-30 days ago (enough time for results)
 * 2. Don't yet have actual outcomes recorded
 * 3. Have sufficient actual metrics data available
 *
 * This enables continuous model improvement by comparing predictions to reality.
 *
 * @module pages/api/cron/sync-simulation-outcomes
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
      // Find simulations eligible for outcome sync:
      // - Created 7-30 days ago
      // - No outcomes recorded yet
      // - Has org_id for metrics lookup
      const eligibleScenarios = await client.query<{
        id: string;
        org_id: string;
        created_at: string;
        date_range_start: string;
        date_range_end: string;
        total_projected_conversions: string;
        total_projected_revenue: string;
        projected_cpa: string;
      }>(
        `SELECT
          id,
          org_id,
          created_at,
          date_range_start,
          date_range_end,
          total_projected_conversions,
          total_projected_revenue,
          projected_cpa
        FROM budget_scenarios
        WHERE actual_conversions IS NULL
          AND created_at >= NOW() - INTERVAL '30 days'
          AND created_at <= NOW() - INTERVAL '7 days'
          AND org_id IS NOT NULL
        ORDER BY created_at DESC
        LIMIT 100`
      );

      let synced = 0;
      let skipped = 0;
      const errors: string[] = [];

      for (const scenario of eligibleScenarios.rows) {
        try {
          // Get actual metrics for the period after simulation was created
          // Look at 7 days after the simulation end date
          const metricsResult = await client.query<{
            total_conversions: string;
            total_revenue: string;
            total_spend: string;
          }>(
            `SELECT
              COALESCE(SUM(CASE WHEN metric_type = 'conversions' THEN metric_value ELSE 0 END), 0) as total_conversions,
              COALESCE(SUM(CASE WHEN metric_type = 'revenue' THEN metric_value ELSE 0 END), 0) as total_revenue,
              COALESCE(SUM(CASE WHEN metric_type = 'spend' THEN metric_value ELSE 0 END), 0) as total_spend
            FROM normalized_metrics_unified
            WHERE org_id = $1
              AND date >= ($2::date + INTERVAL '1 day')
              AND date <= ($2::date + INTERVAL '8 days')`,
            [scenario.org_id, scenario.date_range_end || scenario.created_at]
          );

          const metrics = metricsResult.rows[0];
          const actualConversions = parseFloat(
            metrics?.total_conversions || "0"
          );
          const actualRevenue = parseFloat(metrics?.total_revenue || "0");
          const actualSpend = parseFloat(metrics?.total_spend || "0");

          // Skip if no meaningful data
          if (actualConversions === 0 && actualRevenue === 0) {
            skipped++;
            continue;
          }

          // Calculate CPA and ROAS
          const actualCpa =
            actualConversions > 0 ? actualSpend / actualConversions : null;
          const actualRoas =
            actualSpend > 0 ? actualRevenue / actualSpend : null;

          // Calculate prediction accuracy
          const projectedConversions = parseFloat(
            scenario.total_projected_conversions || "0"
          );
          const projectedRevenue = parseFloat(
            scenario.total_projected_revenue || "0"
          );
          const projectedCpa = parseFloat(scenario.projected_cpa || "0");

          let accuracySum = 0;
          let metricCount = 0;

          if (projectedConversions > 0 && actualConversions > 0) {
            const convAccuracy =
              1 -
              Math.abs(actualConversions - projectedConversions) /
                Math.max(actualConversions, projectedConversions);
            accuracySum += Math.max(0, convAccuracy);
            metricCount++;
          }

          if (projectedRevenue > 0 && actualRevenue > 0) {
            const revAccuracy =
              1 -
              Math.abs(actualRevenue - projectedRevenue) /
                Math.max(actualRevenue, projectedRevenue);
            accuracySum += Math.max(0, revAccuracy);
            metricCount++;
          }

          if (projectedCpa > 0 && actualCpa && actualCpa > 0) {
            const cpaAccuracy =
              1 -
              Math.abs(actualCpa - projectedCpa) /
                Math.max(actualCpa, projectedCpa);
            accuracySum += Math.max(0, cpaAccuracy);
            metricCount++;
          }

          const predictionAccuracy =
            metricCount > 0 ? accuracySum / metricCount : null;

          // Update scenario with actual outcomes
          await client.query(
            `UPDATE budget_scenarios
             SET
               actual_conversions = $2,
               actual_revenue = $3,
               actual_cpa = $4,
               actual_roas = $5,
               prediction_accuracy = $6,
               outcome_recorded_at = NOW()
             WHERE id = $1`,
            [
              scenario.id,
              actualConversions,
              actualRevenue,
              actualCpa,
              actualRoas,
              predictionAccuracy,
            ]
          );

          synced++;
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Unknown error";
          errors.push(`Scenario ${scenario.id}: ${msg}`);
        }
      }

      return {
        eligible: eligibleScenarios.rows.length,
        synced,
        skipped,
        errors: errors.length > 0 ? errors.slice(0, 5) : undefined,
      };
    });

    const duration = Date.now() - start;

    console.log("[cron/sync-simulation-outcomes] Complete:", {
      ...result,
      duration_ms: duration,
    });

    return res.status(200).json({
      ok: true,
      ...result,
      duration_ms: duration,
    });
  } catch (error) {
    console.error("[cron/sync-simulation-outcomes] Failed:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return res.status(500).json({ error: message });
  }
}
