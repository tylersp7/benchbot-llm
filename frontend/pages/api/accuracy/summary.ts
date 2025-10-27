/**
 * Forecast Accuracy Summary API (Spec #4: Sparkline Rollups)
 *
 * REASONING:
 * Provides aggregated accuracy metrics for visualization in sparklines.
 * Returns recent forecast accuracy trends (sMAPE, interval coverage) for a metric.
 *
 * DESIGN DECISIONS:
 * - Returns last N completed samples (configurable via `window` param)
 * - Ordered chronologically (oldest to newest) for sparkline rendering
 * - Includes badge classification (Good/Fair/Poor) based on thresholds
 * - Lightweight JSON response optimized for UI consumption
 *
 * (Code Review Recommendation: Function Decomposition)
 * Handler refactored into smaller, focused helper functions for better readability.
 *
 * USAGE:
 * ```
 * GET /api/accuracy/summary?metric=leads&window=8
 * ```
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { withPgClient } from "../../../lib/server/db";
import { authenticateApiRequest } from "@/lib/server/auth";
import { requireAccess } from "@/lib/server/authz";

/**
 * Accuracy data point for sparkline
 */
interface AccuracyPoint {
  computedAt: string; // ISO timestamp when accuracy was computed
  smape: number | null; // Symmetric MAPE (0-200%, lower is better)
  coverage: number | null; // Interval coverage (0-100%, target 80-90%)
}

/**
 * API response structure
 */
interface AccuracySummaryResponse {
  metric: string;
  window: number;
  count: number;
  points: AccuracyPoint[];
  badge: "good" | "fair" | "poor" | "unknown";
  averageSmape: number | null;
  averageCoverage: number | null;
}

/**
 * Accuracy badge thresholds
 *
 * REASONING:
 * Based on forecasting literature and practical experience:
 * - Good: sMAPE < 20%, coverage 70-95%
 * - Fair: sMAPE 20-40%, coverage 60-70% or 95%+
 * - Poor: sMAPE > 40%, coverage < 60%
 *
 * (Code Review Recommendation: Magic Number Documentation)
 */
const BADGE_THRESHOLDS = {
  smape: {
    good: 20, // < 20% sMAPE
    fair: 40, // < 40% sMAPE
  },
  coverage: {
    min: 70, // >= 70% coverage
    max: 95, // <= 95% coverage (too tight = overfitting)
    fairTolerance: 10, // Allow 10% below min for "fair" badge (60% still acceptable)
  },
};

/**
 * Validation constants
 */
const VALID_METRICS = ["leads", "conversions", "spend"] as const;
const DEFAULT_WINDOW = 8;
const MAX_WINDOW = 100;

/**
 * Calculate badge classification from average metrics
 */
function calculateBadge(
  avgSmape: number | null,
  avgCoverage: number | null
): "good" | "fair" | "poor" | "unknown" {
  if (avgSmape === null || avgCoverage === null) {
    return "unknown";
  }

  const smapeGood = avgSmape < BADGE_THRESHOLDS.smape.good;
  const smapeFair = avgSmape < BADGE_THRESHOLDS.smape.fair;
  const coverageGood =
    avgCoverage >= BADGE_THRESHOLDS.coverage.min &&
    avgCoverage <= BADGE_THRESHOLDS.coverage.max;

  if (smapeGood && coverageGood) {
    return "good";
  }

  // Allow slightly lower coverage for "fair" rating (Code Review Recommendation: Magic Number Documentation)
  const coverageFair =
    avgCoverage >=
    BADGE_THRESHOLDS.coverage.min - BADGE_THRESHOLDS.coverage.fairTolerance;

  if (smapeFair && coverageFair) {
    return "fair";
  }

  return "poor";
}

/**
 * Helper: Validate request parameters
 * (Code Review Recommendation: Function Decomposition)
 */
interface ValidatedParams {
  metric: string;
  window: number;
}

function validateParams(
  req: NextApiRequest
): ValidatedParams | { error: string; status: number } {
  const { metric, window = String(DEFAULT_WINDOW) } = req.query;

  // Validate metric
  if (
    !metric ||
    typeof metric !== "string" ||
    !VALID_METRICS.some(validMetric => validMetric === metric)
  ) {
    return {
      error: `Invalid metric. Must be one of: ${VALID_METRICS.join(", ")}`,
      status: 400,
    };
  }

  // Validate window
  const windowNum = parseInt(window as string, 10);
  if (isNaN(windowNum) || windowNum < 1 || windowNum > MAX_WINDOW) {
    return {
      error: `Invalid window. Must be a number between 1 and ${MAX_WINDOW}`,
      status: 400,
    };
  }

  return {
    metric,
    window: windowNum,
  };
}

/**
 * Helper: Fetch accuracy samples from database
 * (Code Review Recommendation: Function Decomposition)
 */
async function fetchAccuracySamples(
  metric: string,
  window: number,
  orgId?: string
): Promise<AccuracyPoint[]> {
  return withPgClient(async client => {
    const query = `
      SELECT
        fas.computed_at,
        fas.smape::float8 AS smape,
        fas.interval_coverage::float8 AS interval_coverage
      FROM forecast_accuracy_samples fas
      JOIN forecast_runs fr ON fr.id = fas.run_id
      WHERE fr.metric = $1
        AND fas.status = 'complete'
        ${orgId ? "AND fr.org_id = $3" : ""}
      ORDER BY fas.computed_at ASC
      LIMIT $2
    `;

    const params = orgId ? [metric, window, orgId] : [metric, window];

    const result = await client.query<{
      computed_at: Date;
      smape: number | null;
      interval_coverage: number | null;
    }>(query, params);

    return result.rows.map(row => ({
      computedAt: row.computed_at.toISOString(),
      smape: row.smape !== null ? row.smape * 100 : null, // Convert to percentage
      coverage:
        row.interval_coverage !== null ? row.interval_coverage * 100 : null,
    }));
  });
}

/**
 * Helper: Calculate averages from data points
 * (Code Review Recommendation: Function Decomposition)
 */
function calculateAverages(points: AccuracyPoint[]): {
  avgSmape: number | null;
  avgCoverage: number | null;
} {
  const validSmapes = points
    .map(p => p.smape)
    .filter((s): s is number => s !== null);
  const validCoverages = points
    .map(p => p.coverage)
    .filter((c): c is number => c !== null);

  const avgSmape =
    validSmapes.length > 0
      ? validSmapes.reduce((sum, v) => sum + v, 0) / validSmapes.length
      : null;

  const avgCoverage =
    validCoverages.length > 0
      ? validCoverages.reduce((sum, v) => sum + v, 0) / validCoverages.length
      : null;

  return { avgSmape, avgCoverage };
}

/**
 * Helper: Format response with rounded values
 * (Code Review Recommendation: Function Decomposition)
 */
function formatResponse(
  metric: string,
  window: number,
  points: AccuracyPoint[],
  avgSmape: number | null,
  avgCoverage: number | null
): AccuracySummaryResponse {
  return {
    metric,
    window,
    count: points.length,
    points,
    badge: calculateBadge(avgSmape, avgCoverage),
    averageSmape: avgSmape !== null ? Math.round(avgSmape * 10) / 10 : null,
    averageCoverage:
      avgCoverage !== null ? Math.round(avgCoverage * 10) / 10 : null,
  };
}

/**
 * GET /api/accuracy/summary
 *
 * Query Params:
 * - metric: "leads" | "conversions" | "spend" (required)
 * - window: number of recent samples to return (default: 8)
 * - orgId: organization ID (optional, for multi-tenancy)
 *
 * (Code Review Recommendation: Function Decomposition)
 * Handler refactored into smaller, focused helper functions for better readability.
 */
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<AccuracySummaryResponse | { error: string }>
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

  // Validate parameters
  const validated = validateParams(req);
  if ("error" in validated) {
    return res.status(validated.status).json({ error: validated.error });
  }

  const { metric, window } = validated;

  try {
    // Fetch data using authenticated user's orgId
    const points = await fetchAccuracySamples(metric, window, orgId);

    // Calculate metrics
    const { avgSmape, avgCoverage } = calculateAverages(points);

    // Format response
    const response = formatResponse(
      metric,
      window,
      points,
      avgSmape,
      avgCoverage
    );

    return res.status(200).json(response);
  } catch {
    // Sanitized error logging (Code Review Recommendation: Error Information Disclosure)
    console.error("Accuracy summary error:", {
      metric,
      orgId,
      timestamp: new Date().toISOString(),
    });

    return res.status(500).json({
      error: "Failed to fetch accuracy summary",
    });
  }
}
