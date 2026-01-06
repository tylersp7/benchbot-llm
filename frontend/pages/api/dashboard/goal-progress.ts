/**
 * Goal Progress API
 *
 * GET /api/dashboard/goal-progress
 *
 * Returns progress toward user-stated goals with trend analysis
 * and milestone tracking.
 *
 * @see docs/ENHANCEMENT_ROADMAP.md - Enhancement #6
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { authenticateApiRequest } from "@/lib/server/auth";
import { withPgClient } from "@/lib/server/db";
import { createLogger, toError } from "@/lib/logger";
import {
  calculateMultiGoalProgress,
  getOverallProgressSummary,
  type GoalProgress,
  type PrimaryGoal,
} from "@/lib/server/goal-progress";
import { cacheGetOrCompute } from "@/lib/redis";

interface GoalProgressResponse {
  ok: boolean;
  data?: {
    goals: GoalProgress[];
    summary: {
      totalGoals: number;
      achieved: number;
      onTrack: number;
      atRisk: number;
      offTrack: number;
      overallStatus: "excellent" | "good" | "needs_attention" | "critical";
      summary: string;
    };
    periodLabel: string;
  };
  error?: string;
}

type GoalTargetRow = { goal: string; target_value: number };

const MISSING_RELATION = "42P01";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<GoalProgressResponse>
) {
  if (req.method !== "GET") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  const logger = createLogger();
  logger.setContext("route", "api/dashboard/goal-progress");

  try {
    const { orgId } = await authenticateApiRequest(req);

    // Use Redis cache for goal progress data (60s TTL)
    const cacheResult = await cacheGetOrCompute(
      orgId,
      "goals",
      {}, // No additional params needed - data is org-scoped
      async () => {
        // Fetch user goals from onboarding answers
        const goalsResult = await withPgClient(async client => {
          return client.query<{ goals: string[]; primary_goal: string | null }>(
            `SELECT goals, primary_goal
             FROM user_onboarding_answers
             WHERE org_id = $1
             ORDER BY created_at DESC
             LIMIT 1`,
            [orgId]
          );
        });

        const goalsRow = goalsResult.rows[0];
        let userGoals: PrimaryGoal[] = [];

        if (goalsRow?.primary_goal) {
          userGoals.push(goalsRow.primary_goal as PrimaryGoal);
        }
        if (goalsRow?.goals && Array.isArray(goalsRow.goals)) {
          for (const g of goalsRow.goals) {
            if (!userGoals.includes(g as PrimaryGoal)) {
              userGoals.push(g as PrimaryGoal);
            }
          }
        }

        // Default to leads if no goals set
        if (userGoals.length === 0) {
          userGoals = ["leads"];
        }

        // Fetch user targets (if set)
        const userTargets = await fetchGoalTargets(orgId, logger);

        // Fetch current period metrics (last 7 days)
        const currentMetricsResult = await withPgClient(async client => {
          return client.query<{
            spend: number;
            impressions: number;
            clicks: number;
            conversions: number;
            revenue: number;
          }>(
            `SELECT
               COALESCE(SUM(CASE WHEN metric_type = 'spend' THEN metric_value END), 0) as spend,
               COALESCE(SUM(CASE WHEN metric_type = 'impressions' THEN metric_value END), 0) as impressions,
               COALESCE(SUM(CASE WHEN metric_type = 'clicks' THEN metric_value END), 0) as clicks,
               COALESCE(SUM(CASE WHEN metric_type = 'conversions' THEN metric_value END), 0) as conversions,
               COALESCE(SUM(CASE WHEN metric_type = 'revenue' THEN metric_value END), 0) as revenue
             FROM normalized_metrics_unified
             WHERE org_id = $1
               AND date >= CURRENT_DATE - INTERVAL '7 days'`,
            [orgId]
          );
        });

        // Fetch previous period metrics (7-14 days ago)
        const previousMetricsResult = await withPgClient(async client => {
          return client.query<{
            spend: number;
            impressions: number;
            clicks: number;
            conversions: number;
            revenue: number;
          }>(
            `SELECT
               COALESCE(SUM(CASE WHEN metric_type = 'spend' THEN metric_value END), 0) as spend,
               COALESCE(SUM(CASE WHEN metric_type = 'impressions' THEN metric_value END), 0) as impressions,
               COALESCE(SUM(CASE WHEN metric_type = 'clicks' THEN metric_value END), 0) as clicks,
               COALESCE(SUM(CASE WHEN metric_type = 'conversions' THEN metric_value END), 0) as conversions,
               COALESCE(SUM(CASE WHEN metric_type = 'revenue' THEN metric_value END), 0) as revenue
             FROM normalized_metrics_unified
             WHERE org_id = $1
               AND date >= CURRENT_DATE - INTERVAL '14 days'
               AND date < CURRENT_DATE - INTERVAL '7 days'`,
            [orgId]
          );
        });

        const currentRow = currentMetricsResult.rows[0];
        const previousRow = previousMetricsResult.rows[0];

        // Build metrics objects with derived metrics
        const currentMetrics: Record<string, number> = {
          spend: Number(currentRow?.spend) || 0,
          impressions: Number(currentRow?.impressions) || 0,
          clicks: Number(currentRow?.clicks) || 0,
          conversions: Number(currentRow?.conversions) || 0,
          revenue: Number(currentRow?.revenue) || 0,
          // Derived metrics
          ctr:
            currentRow?.impressions > 0
              ? (currentRow.clicks / currentRow.impressions) * 100
              : 0,
          cpc:
            currentRow?.clicks > 0 ? currentRow.spend / currentRow.clicks : 0,
          cpa:
            currentRow?.conversions > 0
              ? currentRow.spend / currentRow.conversions
              : 0,
          roas:
            currentRow?.spend > 0 ? currentRow.revenue / currentRow.spend : 0,
          cvr:
            currentRow?.clicks > 0
              ? (currentRow.conversions / currentRow.clicks) * 100
              : 0,
        };

        const previousMetrics: Record<string, number> = {
          spend: Number(previousRow?.spend) || 0,
          impressions: Number(previousRow?.impressions) || 0,
          clicks: Number(previousRow?.clicks) || 0,
          conversions: Number(previousRow?.conversions) || 0,
          revenue: Number(previousRow?.revenue) || 0,
          // Derived metrics
          ctr:
            previousRow?.impressions > 0
              ? (previousRow.clicks / previousRow.impressions) * 100
              : 0,
          cpc:
            previousRow?.clicks > 0
              ? previousRow.spend / previousRow.clicks
              : 0,
          cpa:
            previousRow?.conversions > 0
              ? previousRow.spend / previousRow.conversions
              : 0,
          roas:
            previousRow?.spend > 0
              ? previousRow.revenue / previousRow.spend
              : 0,
          cvr:
            previousRow?.clicks > 0
              ? (previousRow.conversions / previousRow.clicks) * 100
              : 0,
        };

        // Calculate goal progress
        const goalProgress = calculateMultiGoalProgress(
          userGoals,
          currentMetrics,
          previousMetrics,
          userTargets
        );

        const summary = getOverallProgressSummary(goalProgress);

        return {
          goals: goalProgress,
          summary,
          periodLabel: "Last 7 days vs. previous 7 days",
        };
      },
      { ttl: 60 } // 60 second TTL for goal progress
    );

    logger.info("Goal progress returned", {
      context: {
        orgId,
        cached: cacheResult.cached,
        goalCount: cacheResult.data.goals.length,
        overallStatus: cacheResult.data.summary.overallStatus,
      },
    });

    // Set cache status header for debugging
    res.setHeader("X-Cache", cacheResult.cached ? "HIT" : "MISS");

    // Add CDN caching headers (60s cache, 5min stale-while-revalidate)
    res.setHeader("Cache-Control", "s-maxage=60, stale-while-revalidate=300");

    return res.status(200).json({
      ok: true,
      data: cacheResult.data,
    });
  } catch (err) {
    // Check if this is an auth error with a status code
    const authError = err as { status?: number; message?: string };
    if (authError.status && authError.message) {
      return res
        .status(authError.status)
        .json({ ok: false, error: authError.message });
    }
    // Otherwise treat as unexpected error
    const error = toError(err);
    logger.error("Error fetching goal progress:", error);
    return res.status(500).json({ ok: false, error: error.message });
  }
}

async function fetchGoalTargets(
  orgId: string,
  logger: ReturnType<typeof createLogger>
): Promise<Partial<Record<PrimaryGoal, number>>> {
  try {
    const targetsResult = await withPgClient(async client => {
      return client.query<GoalTargetRow>(
        `SELECT goal, target_value
         FROM goal_targets
         WHERE org_id = $1`,
        [orgId]
      );
    });

    const userTargets: Partial<Record<PrimaryGoal, number>> = {};
    for (const row of targetsResult.rows) {
      userTargets[row.goal as PrimaryGoal] = row.target_value;
    }
    return userTargets;
  } catch (error) {
    const err = error as { code?: string };
    if (err.code === MISSING_RELATION) {
      logger.info("Goal targets table missing; returning defaults", {
        context: { orgId },
      });
      return {};
    }
    throw error;
  }
}
