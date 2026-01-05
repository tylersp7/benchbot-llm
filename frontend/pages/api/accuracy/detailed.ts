/**
 * Forecast Accuracy Detailed API
 *
 * Returns time-series accuracy data for visualization in the accuracy report page.
 * Extends the summary endpoint with more granular data points.
 *
 * USAGE:
 * ```
 * GET /api/accuracy/detailed?metric=leads&windowDays=90
 * ```
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { withPgClient } from "@/lib/server/db";
import { authenticateApiRequest } from "@/lib/server/auth";
import { requireAccess } from "@/lib/server/authz";
import type {
  AccuracyMetric,
  AccuracyReportData,
  AccuracyMetricPoint,
  AccuracyTrend,
  AccuracyBadge,
  AccuracyDetailedResponse,
} from "@/types/accuracy-report";

/**
 * Valid metrics for accuracy reports
 */
const VALID_METRICS: AccuracyMetric[] = ["leads", "conversions", "revenue"];
const VALID_WINDOWS = [30, 60, 90];
const DEFAULT_WINDOW_DAYS = 90;

/**
 * Accuracy thresholds for badge classification
 */
const THRESHOLDS = {
  smape: { good: 20, fair: 40 },
  coverage: { min: 70, max: 95 },
};

/**
 * Industry benchmark values
 */
const BENCHMARKS = {
  industryAvgSmape: 25,
  targetSmape: 20,
  targetCoverage: { min: 80, max: 90 },
};

/**
 * Calculate badge from sMAPE and coverage
 */
function calculateBadge(smape: number, coverage: number): AccuracyBadge {
  const smapeGood = smape < THRESHOLDS.smape.good;
  const smapeFair = smape < THRESHOLDS.smape.fair;
  const coverageGood =
    coverage >= THRESHOLDS.coverage.min && coverage <= THRESHOLDS.coverage.max;
  const coverageFair = coverage >= THRESHOLDS.coverage.min - 10;

  if (smapeGood && coverageGood) return "good";
  if (smapeFair && coverageFair) return "fair";
  return "poor";
}

/**
 * Calculate trend from data points (comparing first half to second half)
 */
function calculateTrend(points: AccuracyMetricPoint[]): AccuracyTrend {
  if (points.length < 4) return "stable";

  const midpoint = Math.floor(points.length / 2);
  const firstHalf = points.slice(0, midpoint);
  const secondHalf = points.slice(midpoint);

  const avgFirst =
    firstHalf.reduce((sum, p) => sum + p.smape, 0) / firstHalf.length;
  const avgSecond =
    secondHalf.reduce((sum, p) => sum + p.smape, 0) / secondHalf.length;

  const changePercent = ((avgSecond - avgFirst) / avgFirst) * 100;

  // Consider >5% change as significant
  if (changePercent < -5) return "improving"; // sMAPE decreased = improving
  if (changePercent > 5) return "declining"; // sMAPE increased = declining
  return "stable";
}

/**
 * Validate request parameters
 */
function validateParams(req: NextApiRequest):
  | {
      metric: AccuracyMetric;
      windowDays: number;
    }
  | { error: string; status: number } {
  const { metric, windowDays = String(DEFAULT_WINDOW_DAYS) } = req.query;

  // Validate metric
  if (
    !metric ||
    typeof metric !== "string" ||
    !VALID_METRICS.includes(metric as AccuracyMetric)
  ) {
    return {
      error: `Invalid metric. Must be one of: ${VALID_METRICS.join(", ")}`,
      status: 400,
    };
  }

  // Validate window
  const windowNum = parseInt(windowDays as string, 10);
  if (isNaN(windowNum) || !VALID_WINDOWS.includes(windowNum)) {
    return {
      error: `Invalid windowDays. Must be one of: ${VALID_WINDOWS.join(", ")}`,
      status: 400,
    };
  }

  return { metric: metric as AccuracyMetric, windowDays: windowNum };
}

/**
 * Fetch detailed accuracy samples from database
 */
async function fetchDetailedSamples(
  metric: string,
  windowDays: number,
  orgId: string
): Promise<AccuracyMetricPoint[]> {
  return withPgClient(async client => {
    const query = `
      SELECT
        DATE(fas.computed_at) as sample_date,
        AVG(fas.smape::float8) * 100 AS smape,
        AVG(fas.mape::float8) * 100 AS mape,
        AVG(fas.interval_coverage::float8) * 100 AS interval_coverage,
        AVG(fas.pinball_loss::float8) AS pinball_loss,
        COUNT(*)::int AS sample_count
      FROM forecast_accuracy_samples fas
      JOIN forecast_runs fr ON fr.id = fas.run_id
      WHERE fr.metric = $1
        AND fr.org_id = $2
        AND fas.status = 'complete'
        AND fas.computed_at >= NOW() - make_interval(days => $3)
      GROUP BY DATE(fas.computed_at)
      ORDER BY sample_date ASC
    `;

    const result = await client.query<{
      sample_date: Date;
      smape: number | null;
      mape: number | null;
      interval_coverage: number | null;
      pinball_loss: number | null;
      sample_count: number;
    }>(query, [metric, orgId, windowDays]);

    return result.rows
      .filter(row => row.smape !== null && row.interval_coverage !== null)
      .map(row => ({
        date: row.sample_date.toISOString().split("T")[0],
        smape: Math.round((row.smape ?? 0) * 10) / 10,
        mape: Math.round((row.mape ?? row.smape ?? 0) * 10) / 10,
        intervalCoverage: Math.round((row.interval_coverage ?? 0) * 10) / 10,
        pinballLoss: row.pinball_loss
          ? Math.round(row.pinball_loss * 1000) / 1000
          : undefined,
        sampleCount: row.sample_count,
      }));
  });
}

/**
 * Build complete accuracy report data
 */
function buildReportData(
  metric: AccuracyMetric,
  windowDays: number,
  points: AccuracyMetricPoint[]
): AccuracyReportData {
  const now = new Date();
  const startDate = new Date(now.getTime() - windowDays * 24 * 60 * 60 * 1000);

  // Calculate summary metrics
  const totalSamples = points.reduce((sum, p) => sum + p.sampleCount, 0);
  const avgSmape =
    points.length > 0
      ? points.reduce((sum, p) => sum + p.smape, 0) / points.length
      : 0;
  const avgCoverage =
    points.length > 0
      ? points.reduce((sum, p) => sum + p.intervalCoverage, 0) / points.length
      : 0;
  const currentSmape = points.length > 0 ? points[points.length - 1].smape : 0;

  // Calculate sMAPE change vs previous period
  let smapeChange: number | undefined;
  if (points.length >= 2) {
    const midpoint = Math.floor(points.length / 2);
    const firstHalfAvg =
      points.slice(0, midpoint).reduce((s, p) => s + p.smape, 0) / midpoint;
    const secondHalfAvg =
      points.slice(midpoint).reduce((s, p) => s + p.smape, 0) /
      (points.length - midpoint);
    smapeChange =
      Math.round(((secondHalfAvg - firstHalfAvg) / firstHalfAvg) * 1000) / 10;
  }

  return {
    metric,
    period: {
      start: startDate.toISOString().split("T")[0],
      end: now.toISOString().split("T")[0],
    },
    dataPoints: points,
    summary: {
      currentSmape: Math.round(currentSmape * 10) / 10,
      trend: calculateTrend(points),
      avgIntervalCoverage: Math.round(avgCoverage * 10) / 10,
      sampleCount: totalSamples,
      badge: calculateBadge(avgSmape, avgCoverage),
      smapeChange,
    },
    benchmarks: BENCHMARKS,
  };
}

/**
 * GET /api/accuracy/detailed
 *
 * Query Params:
 * - metric: "leads" | "conversions" | "revenue" (required)
 * - windowDays: 30 | 60 | 90 (default: 90)
 */
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<AccuracyDetailedResponse>
) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res
      .status(405)
      .json({ success: false, error: "Method not allowed" });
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
      .json({ success: false, error: err.message ?? "Unauthorized" });
  }

  const { orgId } = authContext;

  // Validate parameters
  const validated = validateParams(req);
  if ("error" in validated) {
    return res
      .status(validated.status)
      .json({ success: false, error: validated.error });
  }

  const { metric, windowDays } = validated;

  try {
    // Fetch detailed data
    const points = await fetchDetailedSamples(metric, windowDays, orgId);

    // Build report data
    const reportData = buildReportData(metric, windowDays, points);

    return res.status(200).json({
      success: true,
      data: reportData,
    });
  } catch (error) {
    console.error("Accuracy detailed error:", {
      metric,
      orgId,
      error: error instanceof Error ? error.message : "Unknown error",
      timestamp: new Date().toISOString(),
    });

    return res.status(500).json({
      success: false,
      error: "Failed to fetch accuracy data",
    });
  }
}
