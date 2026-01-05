/**
 * Record Simulation Outcome API
 *
 * POST /api/scenarios/[id]/outcome
 *
 * Records actual outcomes for a saved budget simulation scenario.
 * This data is used to:
 * 1. Calculate prediction accuracy per simulation model
 * 2. Calibrate platform-specific efficiency curves
 * 3. Improve industry benchmarks with real data
 *
 * @module pages/api/scenarios/[id]/outcome
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { getAuth } from "@clerk/nextjs/server";
import { withPgClient } from "@/lib/server/db";
import { z } from "zod";

const OutcomeSchema = z.object({
  actualConversions: z.number().min(0),
  actualRevenue: z.number().min(0),
  actualCpa: z.number().min(0).optional(),
  actualRoas: z.number().min(0).optional(),
});

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST" && req.method !== "PUT") {
    res.setHeader("Allow", ["POST", "PUT"]);
    return res.status(405).json({ error: "Method not allowed" });
  }

  // Authenticate
  const { userId, orgId } = getAuth(req);
  if (!userId || !orgId) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  // Get scenario ID from URL
  const { id: scenarioId } = req.query;
  if (!scenarioId || typeof scenarioId !== "string") {
    return res.status(400).json({ error: "Missing scenario ID" });
  }

  // Validate request body
  const parseResult = OutcomeSchema.safeParse(req.body);
  if (!parseResult.success) {
    return res.status(400).json({
      error: "Invalid request body",
      details: parseResult.error.errors,
    });
  }

  const { actualConversions, actualRevenue, actualCpa, actualRoas } =
    parseResult.data;

  try {
    const result = await withPgClient(async client => {
      // Verify scenario exists and belongs to org
      const scenarioCheck = await client.query<{
        id: string;
        total_projected_conversions: string;
        total_projected_revenue: string;
        projected_cpa: string;
      }>(
        `SELECT id, total_projected_conversions, total_projected_revenue, projected_cpa
         FROM budget_scenarios
         WHERE id = $1 AND org_id = $2`,
        [scenarioId, orgId]
      );

      if (scenarioCheck.rows.length === 0) {
        return { error: "Scenario not found", status: 404 };
      }

      const scenario = scenarioCheck.rows[0];

      // Calculate CPA if not provided
      const calculatedCpa =
        actualCpa ??
        (actualConversions > 0 ? actualRevenue / actualConversions : null);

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

      // Conversion accuracy
      if (projectedConversions > 0 && actualConversions > 0) {
        const convAccuracy =
          1 -
          Math.abs(actualConversions - projectedConversions) /
            Math.max(actualConversions, projectedConversions);
        accuracySum += convAccuracy;
        metricCount++;
      }

      // Revenue accuracy
      if (projectedRevenue > 0 && actualRevenue > 0) {
        const revAccuracy =
          1 -
          Math.abs(actualRevenue - projectedRevenue) /
            Math.max(actualRevenue, projectedRevenue);
        accuracySum += revAccuracy;
        metricCount++;
      }

      // CPA accuracy
      if (projectedCpa > 0 && calculatedCpa && calculatedCpa > 0) {
        const cpaAccuracy =
          1 -
          Math.abs(calculatedCpa - projectedCpa) /
            Math.max(calculatedCpa, projectedCpa);
        accuracySum += cpaAccuracy;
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
          scenarioId,
          actualConversions,
          actualRevenue,
          calculatedCpa,
          actualRoas ?? null,
          predictionAccuracy,
        ]
      );

      return {
        success: true,
        scenarioId,
        predictionAccuracy: predictionAccuracy
          ? Math.round(predictionAccuracy * 100)
          : null,
        comparison: {
          conversions: {
            projected: projectedConversions,
            actual: actualConversions,
            delta: actualConversions - projectedConversions,
            deltaPercent:
              projectedConversions > 0
                ? ((actualConversions - projectedConversions) /
                    projectedConversions) *
                  100
                : null,
          },
          revenue: {
            projected: projectedRevenue,
            actual: actualRevenue,
            delta: actualRevenue - projectedRevenue,
            deltaPercent:
              projectedRevenue > 0
                ? ((actualRevenue - projectedRevenue) / projectedRevenue) * 100
                : null,
          },
          cpa:
            projectedCpa > 0 && calculatedCpa
              ? {
                  projected: projectedCpa,
                  actual: calculatedCpa,
                  delta: calculatedCpa - projectedCpa,
                  deltaPercent:
                    ((calculatedCpa - projectedCpa) / projectedCpa) * 100,
                }
              : null,
        },
      };
    });

    if ("error" in result && "status" in result) {
      return res.status(result.status as number).json({ error: result.error });
    }

    return res.status(200).json({ ok: true, ...result });
  } catch (error) {
    console.error("[api/scenarios/outcome] Error:", error);
    return res.status(500).json({ error: "Failed to record outcome" });
  }
}
