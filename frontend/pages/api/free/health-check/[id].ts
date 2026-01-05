/**
 * Health Check Result API
 *
 * GET /api/free/health-check/[id] - Get a health check result by ID
 *
 * This is a PUBLIC endpoint - no authentication required.
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { withPgClient } from "@/lib/server/db";
import type {
  HealthCheckResult,
  Insight,
  NextStep,
} from "@/types/health-check";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { id } = req.query;

  if (!id || typeof id !== "string") {
    return res.status(400).json({ error: "Invalid health check ID" });
  }

  // Validate UUID format
  const uuidRegex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuidRegex.test(id)) {
    return res.status(400).json({ error: "Invalid health check ID format" });
  }

  try {
    const result = await withPgClient(async client => {
      const { rows } = await client.query(
        `SELECT
          id, monthly_ad_spend, platforms, industry, primary_goal,
          metrics, score, confidence, insights, next_steps, created_at
        FROM public_health_checks
        WHERE id = $1`,
        [id]
      );

      if (rows.length === 0) {
        return null;
      }

      return rows[0];
    });

    if (!result) {
      return res.status(404).json({ error: "Health check not found" });
    }

    // Build response
    const healthCheckResult: HealthCheckResult = {
      id: result.id,
      score: result.score,
      confidence: result.confidence,
      insights: result.insights as Insight[],
      nextSteps: result.next_steps as NextStep[],
      input: {
        monthlyAdSpend: parseFloat(result.monthly_ad_spend),
        platforms: result.platforms,
        industry: result.industry,
        primaryGoal: result.primary_goal,
        advancedMetrics: result.metrics || undefined,
      },
      createdAt: result.created_at.toISOString(),
    };

    return res.status(200).json({ ok: true, result: healthCheckResult });
  } catch (error) {
    console.error("Health check fetch error:", error);
    return res.status(500).json({ error: "Failed to fetch health check" });
  }
}
