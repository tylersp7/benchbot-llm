/**
 * Smart Alerts API
 *
 * GET /api/dashboard/smart-alerts
 *
 * Returns smart alerts based on forecasts, goal progress, and external signals.
 *
 * @see docs/ENHANCEMENT_ROADMAP.md - Enhancement #7
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { authenticateApiRequest } from "@/lib/server/auth";
import { withPgClient } from "@/lib/server/db";
import { createLogger, toError } from "@/lib/logger";
import {
  generateForecastAlerts,
  generateGoalProgressAlerts,
  generateExternalSignalAlerts,
  aggregateAlerts,
  getAlertSummary,
  type SmartAlert,
  type ForecastAlertInput,
} from "@/lib/server/smart-alerts";
import {
  calculateMultiGoalProgress,
  type GoalProgress,
  type PrimaryGoal,
} from "@/lib/server/goal-progress";
import {
  loadExternalSignals,
  type StoredExternalSignal,
} from "@/lib/server/external-signals-service";
import type { ExternalSignal } from "@/lib/external/types";
import { cacheGetOrCompute } from "@/lib/redis";

/**
 * Convert stored external signals to the format expected by alert generation
 */
function mapStoredSignalsToExternalSignals(
  stored: StoredExternalSignal[]
): ExternalSignal[] {
  const signalTypeToSource: Record<string, ExternalSignal["source"]> = {
    google_trends: "gtrends",
    bls: "bls",
    census: "census",
    fred: "fred",
    seasonality: "calendar",
  };

  const signalTypeToMetric: Record<string, ExternalSignal["metric"]> = {
    google_trends: "demand_index",
    bls: "unemployment_rate",
    census: "retail_sales",
    fred: "consumer_confidence",
    seasonality: "seasonality",
  };

  return stored.map(s => ({
    source: signalTypeToSource[s.signalType] || "internal",
    metric: signalTypeToMetric[s.signalType] || "demand_index",
    label: s.category || s.signalType,
    value: s.signalValue,
    ts: s.signalDate,
  }));
}

interface SmartAlertsResponse {
  ok: boolean;
  data?: {
    alerts: SmartAlert[];
    summary: {
      total: number;
      critical: number;
      warnings: number;
      opportunities: number;
      overallStatus: "healthy" | "attention" | "critical";
      headline: string;
    };
  };
  error?: string;
}

const MISSING_RELATION = "42P01";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<SmartAlertsResponse>
) {
  if (req.method !== "GET") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  const logger = createLogger();
  logger.setContext("route", "api/dashboard/smart-alerts");

  try {
    const { orgId } = await authenticateApiRequest(req);

    // Use Redis cache for smart alerts (120s TTL - alerts change less frequently)
    const cacheResult = await cacheGetOrCompute(
      orgId,
      "alerts",
      {}, // No additional params needed - data is org-scoped
      async () => {
        // Fetch all data sources in parallel
        const [forecastData, goalData, onboardingData, storedSignals] =
          await Promise.all([
            fetchForecastData(orgId),
            fetchGoalProgressData(orgId),
            fetchOnboardingData(orgId),
            loadExternalSignals(orgId).catch(
              () => [] as StoredExternalSignal[]
            ),
          ]);

        // Convert stored signals to the format expected by alert generation
        const externalSignals =
          mapStoredSignalsToExternalSignals(storedSignals);

        // Generate forecast alerts
        const forecastAlerts = generateForecastAlerts(forecastData);

        // Generate goal progress alerts
        const goalAlerts = generateGoalProgressAlerts(goalData);

        // Generate external signal alerts
        const externalAlerts = generateExternalSignalAlerts(
          externalSignals,
          onboardingData.industry
        );

        // Aggregate and prioritize all alerts
        const allAlerts = aggregateAlerts(
          forecastAlerts,
          goalAlerts,
          externalAlerts
        );

        // Get summary for dashboard header
        const summary = getAlertSummary(allAlerts);

        return {
          alerts: allAlerts,
          summary,
        };
      },
      { ttl: 120 } // 120 second TTL for alerts
    );

    logger.info("Smart alerts returned", {
      context: {
        orgId,
        cached: cacheResult.cached,
        totalAlerts: cacheResult.data.alerts.length,
        critical: cacheResult.data.summary.critical,
        warnings: cacheResult.data.summary.warnings,
        opportunities: cacheResult.data.summary.opportunities,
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
    logger.error("Error generating smart alerts:", error);
    return res.status(500).json({ ok: false, error: error.message });
  }
}

/**
 * Fetch forecast data for alert generation
 */
async function fetchForecastData(orgId: string): Promise<ForecastAlertInput[]> {
  try {
    const result = await withPgClient(async client => {
      return client.query<{
        platform: string;
        metric: string;
        confidence: number | null;
        horizon_days: number;
        forecast_json: { p50?: number[] } | string | null;
      }>(
        `SELECT
           platform,
           metric,
           confidence,
           horizon_days,
           forecast_json
         FROM platform_forecast_runs
         WHERE org_id = $1
           AND issued_at >= CURRENT_DATE - INTERVAL '7 days'
         ORDER BY issued_at DESC`,
        [orgId]
      );
    });

    if (result.rows.length === 0) {
      return [];
    }

    const currentValues = await fetchCurrentMetricAverages(orgId);

    return result.rows.map(row => {
      const parsed =
        typeof row.forecast_json === "string"
          ? JSON.parse(row.forecast_json)
          : row.forecast_json ?? {};
      const p50 = Array.isArray(parsed?.p50) ? parsed.p50 : [];
      const forecastValue = p50.length ? Number(p50[p50.length - 1]) : 0;
      const currentValue =
        currentValues.get(`${row.platform}:${row.metric}`) ?? 0;
      const changePercent =
        currentValue > 0
          ? ((forecastValue - currentValue) / currentValue) * 100
          : 0;

      let trend: "increasing" | "stable" | "declining";
      if (changePercent > 5) trend = "increasing";
      else if (changePercent < -5) trend = "declining";
      else trend = "stable";

      return {
        platform: row.platform,
        metric: row.metric,
        currentValue,
        forecastValue,
        changePercent,
        confidence: Number(row.confidence ?? 0),
        trend,
        horizon: row.horizon_days as 7 | 14 | 30,
      };
    });
  } catch (error) {
    const err = error as { code?: string };
    if (err.code === MISSING_RELATION) {
      return [];
    }
    throw error;
  }
}

/**
 * Fetch goal progress data for alert generation
 */
async function fetchGoalProgressData(orgId: string): Promise<GoalProgress[]> {
  // Fetch user goals from onboarding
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
  const userGoals: PrimaryGoal[] = [];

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

  if (userGoals.length === 0) {
    userGoals.push("leads");
  }

  // Fetch targets
  const userTargets = await fetchGoalTargets(orgId);

  // Fetch current and previous period metrics
  const [currentResult, previousResult] = await Promise.all([
    withPgClient(async client => {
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
    }),
    withPgClient(async client => {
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
    }),
  ]);

  const currentRow = currentResult.rows[0];
  const previousRow = previousResult.rows[0];

  // Build metrics with derived values
  const buildMetrics = (row: typeof currentRow) => ({
    spend: Number(row?.spend) || 0,
    impressions: Number(row?.impressions) || 0,
    clicks: Number(row?.clicks) || 0,
    conversions: Number(row?.conversions) || 0,
    revenue: Number(row?.revenue) || 0,
    ctr: row?.impressions > 0 ? (row.clicks / row.impressions) * 100 : 0,
    cpc: row?.clicks > 0 ? row.spend / row.clicks : 0,
    cpa: row?.conversions > 0 ? row.spend / row.conversions : 0,
    roas: row?.spend > 0 ? row.revenue / row.spend : 0,
    cvr: row?.clicks > 0 ? (row.conversions / row.clicks) * 100 : 0,
  });

  return calculateMultiGoalProgress(
    userGoals,
    buildMetrics(currentRow),
    buildMetrics(previousRow),
    userTargets
  );
}

async function fetchCurrentMetricAverages(
  orgId: string
): Promise<Map<string, number>> {
  const rows = await withPgClient(async client => {
    return client.query<{
      platform: string;
      metric_type: string;
      avg_value: number | null;
    }>(
      `SELECT
         platform,
         metric_type,
         AVG(metric_value) as avg_value
       FROM normalized_metrics_unified
       WHERE org_id = $1
         AND date >= CURRENT_DATE - INTERVAL '7 days'
       GROUP BY platform, metric_type`,
      [orgId]
    );
  });

  const map = new Map<string, number>();
  for (const row of rows.rows) {
    if (!row.platform) continue;
    map.set(
      `${row.platform}:${row.metric_type}`,
      Number(row.avg_value) || 0
    );
  }
  return map;
}

async function fetchGoalTargets(
  orgId: string
): Promise<Partial<Record<PrimaryGoal, number>>> {
  try {
    const targetsResult = await withPgClient(async client => {
      return client.query<{ goal: string; target_value: number }>(
        `SELECT goal, target_value FROM goal_targets WHERE org_id = $1`,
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
      return {};
    }
    throw error;
  }
}

/**
 * Fetch onboarding data for context
 */
async function fetchOnboardingData(
  orgId: string
): Promise<{ industry?: string }> {
  const result = await withPgClient(async client => {
    return client.query<{ industry: string | null }>(
      `SELECT industry
       FROM user_onboarding_answers
       WHERE org_id = $1
       ORDER BY created_at DESC
       LIMIT 1`,
      [orgId]
    );
  });

  return {
    industry: result.rows[0]?.industry ?? undefined,
  };
}
