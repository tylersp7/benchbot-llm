/**
 * Enhanced Guidance API
 *
 * Unified endpoint that combines Zero Lead Guidance with accuracy context
 * for confidence-based priority adjustment.
 *
 * ENHANCEMENTS (Session 24 - A/B Testing):
 * - Assigns experiment variant based on org ID
 * - Returns experimentVariant in response for client tracking
 * - Records observation for A/B testing framework (when enabled)
 *
 * USAGE:
 * ```
 * GET /api/guidance/enhanced?metric=leads&includeAccuracy=true
 * ```
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { withPgClient } from "@/lib/server/db";
import { authenticateApiRequest } from "@/lib/server/auth";
import { requireAccess } from "@/lib/server/authz";
import { buildEnhancedGuidance } from "@/lib/zero-lead-guidance";
import { buildAccuracyContext, createEmptyAccuracyContext } from "@/lib/accuracy-context";
import type { AccuracyContext } from "@/lib/accuracy-context";
import type { PriorityAction } from "@/lib/priority-types";
import type { ZeroLeadGuidance, ReliabilityWarning } from "@/lib/report-dto";
import {
  assignGuidanceVariant,
  isExperimentActive,
  GUIDANCE_EXPERIMENT_KEY,
  type GuidanceVariant,
} from "@/lib/guidance-experiment";
import { addObservation } from "@/lib/server/ab-testing";

type AccuracyMetric = "leads" | "conversions" | "revenue";

interface EnhancedGuidanceResponse {
  guidance: ZeroLeadGuidance | null;
  actions: PriorityAction[];
  accuracyContext?: AccuracyContext;
  experimentVariant: GuidanceVariant;
  metadata: {
    generatedAt: string;
    confidenceAdjusted: boolean;
    metric: AccuracyMetric;
    windowDays: number;
    experimentActive: boolean;
  };
}

const VALID_METRICS: AccuracyMetric[] = ["leads", "conversions", "revenue"];
const DEFAULT_WINDOW_DAYS = 30;

/**
 * Fetch KPIs for the organization
 */
async function fetchKpis(orgId: string): Promise<Record<string, number>> {
  return withPgClient(async (client) => {
    const query = `
      SELECT
        COALESCE(SUM(CASE WHEN metric_type = 'leads' THEN metric_value ELSE 0 END), 0)::int AS leads,
        COALESCE(SUM(CASE WHEN metric_type = 'conversions' THEN metric_value ELSE 0 END), 0)::int AS conversions,
        COALESCE(SUM(CASE WHEN metric_type = 'clicks' THEN metric_value ELSE 0 END), 0)::int AS clicks,
        COALESCE(SUM(CASE WHEN metric_type = 'spend' THEN metric_value ELSE 0 END), 0)::numeric AS spend
      FROM normalized_metrics_unified
      WHERE org_id = $1
        AND date >= NOW() - INTERVAL '30 days'
    `;

    const result = await client.query<{
      leads: number;
      conversions: number;
      clicks: number;
      spend: number;
    }>(query, [orgId]);

    if (result.rows.length === 0) {
      return { Leads: 0, Conversions: 0, Clicks: 0, Spend: 0 };
    }

    const row = result.rows[0];
    return {
      Leads: row.leads,
      Conversions: row.conversions,
      Clicks: row.clicks,
      Spend: Number(row.spend),
    };
  });
}

/**
 * Fetch reliability warnings for the organization
 */
async function fetchReliabilityWarnings(
  orgId: string
): Promise<ReliabilityWarning[]> {
  return withPgClient(async (client) => {
    const query = `
      SELECT code, message, level, created_at
      FROM reliability_warnings
      WHERE org_id = $1
        AND resolved_at IS NULL
        AND created_at >= NOW() - INTERVAL '7 days'
      ORDER BY
        CASE level
          WHEN 'critical' THEN 1
          WHEN 'caution' THEN 2
          ELSE 3
        END,
        created_at DESC
      LIMIT 10
    `;

    const result = await client.query<{
      code: string;
      message: string;
      level: string;
      created_at: Date;
    }>(query, [orgId]);

    return result.rows.map((row) => ({
      code: row.code as ReliabilityWarning["code"],
      message: row.message,
      level: row.level as ReliabilityWarning["level"],
    }));
  });
}

/**
 * Fetch accuracy metrics for context
 */
async function fetchAccuracyMetrics(
  orgId: string,
  metric: AccuracyMetric,
  windowDays: number
): Promise<AccuracyContext | null> {
  return withPgClient(async (client) => {
    const query = `
      SELECT
        AVG(fas.smape::float8) * 100 AS avg_smape,
        AVG(fas.interval_coverage::float8) * 100 AS avg_coverage,
        COUNT(*)::int AS sample_count
      FROM forecast_accuracy_samples fas
      JOIN forecast_runs fr ON fr.id = fas.run_id
      WHERE fr.metric = $1
        AND fr.org_id = $2
        AND fas.status = 'complete'
        AND fas.computed_at >= NOW() - INTERVAL '${windowDays} days'
    `;

    const result = await client.query<{
      avg_smape: number | null;
      avg_coverage: number | null;
      sample_count: number;
    }>(query, [metric, orgId]);

    const row = result.rows[0];
    if (!row || row.sample_count === 0 || row.avg_smape === null) {
      return null;
    }

    // Get trend by comparing recent vs older data
    const trendQuery = `
      WITH recent AS (
        SELECT AVG(fas.smape::float8) * 100 AS smape
        FROM forecast_accuracy_samples fas
        JOIN forecast_runs fr ON fr.id = fas.run_id
        WHERE fr.metric = $1
          AND fr.org_id = $2
          AND fas.status = 'complete'
          AND fas.computed_at >= NOW() - INTERVAL '${Math.floor(windowDays / 2)} days'
      ),
      older AS (
        SELECT AVG(fas.smape::float8) * 100 AS smape
        FROM forecast_accuracy_samples fas
        JOIN forecast_runs fr ON fr.id = fas.run_id
        WHERE fr.metric = $1
          AND fr.org_id = $2
          AND fas.status = 'complete'
          AND fas.computed_at >= NOW() - INTERVAL '${windowDays} days'
          AND fas.computed_at < NOW() - INTERVAL '${Math.floor(windowDays / 2)} days'
      )
      SELECT
        recent.smape AS recent_smape,
        older.smape AS older_smape,
        CASE
          WHEN older.smape IS NULL OR older.smape = 0 THEN 0
          ELSE ((recent.smape - older.smape) / older.smape) * 100
        END AS smape_change
      FROM recent, older
    `;

    const trendResult = await client.query<{
      recent_smape: number | null;
      older_smape: number | null;
      smape_change: number;
    }>(trendQuery, [metric, orgId]);

    const smapeChange = trendResult.rows[0]?.smape_change;

    return buildAccuracyContext({
      metric,
      currentSmape: Math.round((row.avg_smape ?? 0) * 10) / 10,
      avgCoverage: Math.round((row.avg_coverage ?? 0) * 10) / 10,
      sampleCount: row.sample_count,
      windowDays,
      smapeChange: smapeChange ? Math.round(smapeChange * 10) / 10 : undefined,
    });
  });
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<EnhancedGuidanceResponse | { error: string }>
) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  // Authenticate and authorize
  let authContext;
  try {
    authContext = await authenticateApiRequest(req, [
      "VIEWER",
      "ANALYST",
      "ADMIN",
      "OWNER",
    ]);
    await requireAccess(authContext, "forecast", "read", {
      fallbackRoles: ["VIEWER", "ANALYST", "ADMIN", "OWNER"],
    });
  } catch (error) {
    const err = error as { status?: number; message?: string };
    return res
      .status(err.status ?? 401)
      .json({ error: err.message ?? "Unauthorized" });
  }

  const { orgId } = authContext;

  // Parse query params
  const metricParam = req.query.metric as string;
  const metric: AccuracyMetric = VALID_METRICS.includes(metricParam as AccuracyMetric)
    ? (metricParam as AccuracyMetric)
    : "leads";

  const includeAccuracy = req.query.includeAccuracy !== "false";
  const windowDays = parseInt(req.query.windowDays as string, 10) || DEFAULT_WINDOW_DAYS;

  try {
    // Assign experiment variant (deterministic based on org ID)
    const experimentActive = isExperimentActive();
    const experimentVariant = assignGuidanceVariant(orgId);

    // Fetch data in parallel
    const [kpis, reliabilityWarnings, accuracyContext] = await Promise.all([
      fetchKpis(orgId),
      fetchReliabilityWarnings(orgId),
      includeAccuracy
        ? fetchAccuracyMetrics(orgId, metric, windowDays)
        : Promise.resolve(null),
    ]);

    // Build enhanced guidance with accuracy gating and experiment variant
    const { guidance, actions, confidenceAdjusted } = buildEnhancedGuidance({
      kpis,
      reliabilityWarnings,
      accuracyContext: accuracyContext ?? undefined,
      experimentVariant,
    });

    // Record observation for A/B testing (fire-and-forget, don't block response)
    if (experimentActive && guidance !== null) {
      // Map 3-variant to 2-variant for existing A/B framework
      // control stays as "control", actionable/educational are both "variant"
      const abVariant = experimentVariant === "control" ? "control" : "variant";

      // Map experiment variant to numeric index for additionalMetrics
      const variantIndex = { control: 0, actionable: 1, educational: 2 }[experimentVariant];

      addObservation(orgId, GUIDANCE_EXPERIMENT_KEY, {
        date: new Date().toISOString().split("T")[0],
        variant: abVariant,
        visitors: 1,
        conversions: 0, // Will be updated when action is clicked
        additionalMetrics: {
          variantIndex,
          actionsCount: actions.length,
          hasGuidance: guidance !== null ? 1 : 0,
        },
      }).catch((err) => {
        console.error("Failed to record guidance observation:", err);
      });
    }

    return res.status(200).json({
      guidance,
      actions,
      accuracyContext: accuracyContext ?? createEmptyAccuracyContext(metric),
      experimentVariant,
      metadata: {
        generatedAt: new Date().toISOString(),
        confidenceAdjusted,
        metric,
        windowDays,
        experimentActive,
      },
    });
  } catch (error) {
    console.error("Enhanced guidance error:", {
      orgId,
      error: error instanceof Error ? error.message : "Unknown error",
      timestamp: new Date().toISOString(),
    });

    return res.status(500).json({
      error: "Failed to generate guidance",
    });
  }
}
