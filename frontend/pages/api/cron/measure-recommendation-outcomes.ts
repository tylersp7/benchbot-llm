/**
 * Measure Recommendation Outcomes Cron Job
 *
 * POST /api/cron/measure-recommendation-outcomes
 *
 * Measures the effectiveness of acted-upon recommendations by comparing
 * metrics before and after the action. This creates a feedback loop that
 * improves future recommendation ranking.
 *
 * Algorithm:
 * 1. Find recommendations acted upon 7-14 days ago (enough time for results)
 * 2. Get metrics from 7 days before the action (baseline)
 * 3. Get metrics from 7 days after the action (outcome)
 * 4. Calculate percent change in the target metric
 * 5. Determine success based on recommendation type expectations
 * 6. Update aggregate effectiveness table
 *
 * @module pages/api/cron/measure-recommendation-outcomes
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { withPgClient } from "@/lib/server/db";

// Define expected metric direction for each recommendation type
const RECOMMENDATION_EXPECTATIONS: Record<
  string,
  {
    metric: string;
    direction: "increase" | "decrease";
    minChangePct: number;
  }
> = {
  budget_reallocation: {
    metric: "roas",
    direction: "increase",
    minChangePct: 5,
  },
  pause_campaign: { metric: "cpa", direction: "decrease", minChangePct: 10 },
  increase_bid: {
    metric: "conversions",
    direction: "increase",
    minChangePct: 10,
  },
  decrease_bid: { metric: "cpa", direction: "decrease", minChangePct: 5 },
  expand_audience: {
    metric: "conversions",
    direction: "increase",
    minChangePct: 15,
  },
  narrow_audience: { metric: "ctr", direction: "increase", minChangePct: 10 },
  add_negative_keywords: {
    metric: "ctr",
    direction: "increase",
    minChangePct: 5,
  },
  increase_budget: {
    metric: "conversions",
    direction: "increase",
    minChangePct: 20,
  },
  decrease_budget: { metric: "spend", direction: "decrease", minChangePct: 15 },
  optimize_schedule: { metric: "cpa", direction: "decrease", minChangePct: 5 },
  refresh_creative: { metric: "ctr", direction: "increase", minChangePct: 10 },
  default: { metric: "roas", direction: "increase", minChangePct: 5 },
};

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
      // Find acted-upon recommendations ready for measurement
      const pendingMeasurements = await client.query<{
        id: string;
        org_id: string;
        recommendation_type: string;
        platform: string | null;
        interaction_at: string;
        context_metrics: Record<string, number> | null;
      }>(
        `SELECT id, org_id, recommendation_type, platform, interaction_at, context_metrics
         FROM recommendation_interactions
         WHERE interaction_type = 'acted_upon'
           AND outcome_measured_at IS NULL
           AND interaction_at >= NOW() - INTERVAL '14 days'
           AND interaction_at <= NOW() - INTERVAL '7 days'
         ORDER BY interaction_at ASC
         LIMIT 200`
      );

      let measured = 0;
      let skipped = 0;
      let successful = 0;
      const errors: string[] = [];

      for (const rec of pendingMeasurements.rows) {
        try {
          const expectation =
            RECOMMENDATION_EXPECTATIONS[rec.recommendation_type] ||
            RECOMMENDATION_EXPECTATIONS.default;

          // Get baseline metrics (7 days before action)
          const baselineResult = await client.query<{ avg_value: string }>(
            `SELECT AVG(metric_value) as avg_value
             FROM normalized_metrics_unified
             WHERE org_id = $1
               AND metric_type = $2
               AND date >= ($3::timestamptz - INTERVAL '7 days')::date
               AND date < $3::date`,
            [rec.org_id, expectation.metric, rec.interaction_at]
          );

          // Get outcome metrics (7 days after action)
          const outcomeResult = await client.query<{ avg_value: string }>(
            `SELECT AVG(metric_value) as avg_value
             FROM normalized_metrics_unified
             WHERE org_id = $1
               AND metric_type = $2
               AND date > $3::date
               AND date <= ($3::timestamptz + INTERVAL '7 days')::date`,
            [rec.org_id, expectation.metric, rec.interaction_at]
          );

          const baseline = parseFloat(baselineResult.rows[0]?.avg_value || "0");
          const outcome = parseFloat(outcomeResult.rows[0]?.avg_value || "0");

          // Skip if insufficient data
          if (baseline === 0 || outcome === 0) {
            skipped++;
            continue;
          }

          // Calculate change percentage
          const changePct = ((outcome - baseline) / baseline) * 100;

          // Determine success based on expectation
          let wasSuccessful = false;
          if (expectation.direction === "increase") {
            wasSuccessful = changePct >= expectation.minChangePct;
          } else {
            wasSuccessful = changePct <= -expectation.minChangePct;
          }

          // Update the interaction record
          await client.query(
            `UPDATE recommendation_interactions
             SET outcome_measured_at = NOW(),
                 outcome_metrics = $2,
                 metric_change_percent = $3,
                 was_successful = $4
             WHERE id = $1`,
            [
              rec.id,
              JSON.stringify({
                metric: expectation.metric,
                baseline,
                outcome,
                expected_direction: expectation.direction,
              }),
              changePct,
              wasSuccessful,
            ]
          );

          measured++;
          if (wasSuccessful) successful++;
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Unknown error";
          errors.push(`Rec ${rec.id}: ${msg}`);
        }
      }

      // Recalculate aggregate effectiveness
      let effectivenessUpdated = 0;
      if (measured > 0) {
        const effectivenessResult = await client.query<{
          rows_updated: number;
        }>(`SELECT calculate_recommendation_effectiveness() as rows_updated`);
        effectivenessUpdated = effectivenessResult.rows[0]?.rows_updated ?? 0;
      }

      return {
        pending: pendingMeasurements.rows.length,
        measured,
        skipped,
        successful,
        successRate:
          measured > 0 ? Math.round((successful / measured) * 100) : null,
        effectivenessUpdated,
        errors: errors.length > 0 ? errors.slice(0, 5) : undefined,
      };
    });

    const duration = Date.now() - start;

    console.log("[cron/measure-recommendation-outcomes] Complete:", {
      ...result,
      duration_ms: duration,
    });

    return res.status(200).json({
      ok: true,
      ...result,
      duration_ms: duration,
    });
  } catch (error) {
    console.error("[cron/measure-recommendation-outcomes] Failed:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return res.status(500).json({ error: message });
  }
}
