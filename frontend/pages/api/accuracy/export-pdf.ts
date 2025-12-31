/**
 * Forecast Accuracy PDF Export API
 *
 * Generates and returns a PDF report of forecast accuracy metrics.
 *
 * USAGE:
 * ```
 * POST /api/accuracy/export-pdf
 * Body: { orgId, metric, windowDays, includeMethodology? }
 * ```
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { withPgClient } from "@/lib/server/db";
import { authenticateApiRequest } from "@/lib/server/auth";
import { requireAccess } from "@/lib/server/authz";
import { generateAccuracyReportPdf } from "@/lib/accuracy-report-pdf";
import type {
  AccuracyMetric,
  AccuracyReportData,
  AccuracyMetricPoint,
  AccuracyTrend,
  AccuracyBadge,
} from "@/types/accuracy-report";

const VALID_METRICS: AccuracyMetric[] = ["leads", "conversions", "revenue"];
const VALID_WINDOWS = [30, 60, 90];

/**
 * Thresholds for badge calculation
 */
const THRESHOLDS = {
  smape: { good: 20, fair: 40 },
  coverage: { min: 70, max: 95 },
};

const BENCHMARKS = {
  industryAvgSmape: 25,
  targetSmape: 20,
  targetCoverage: { min: 80, max: 90 },
};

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

  if (changePercent < -5) return "improving";
  if (changePercent > 5) return "declining";
  return "stable";
}

async function fetchDetailedSamples(
  metric: string,
  windowDays: number,
  orgId: string
): Promise<AccuracyMetricPoint[]> {
  return withPgClient(async (client) => {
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
      .filter((row) => row.smape !== null && row.interval_coverage !== null)
      .map((row) => ({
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

function buildReportData(
  metric: AccuracyMetric,
  windowDays: number,
  points: AccuracyMetricPoint[]
): AccuracyReportData {
  const now = new Date();
  const startDate = new Date(now.getTime() - windowDays * 24 * 60 * 60 * 1000);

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

async function getOrgName(orgId: string): Promise<string> {
  return withPgClient(async (client) => {
    const result = await client.query<{ name: string }>(
      "SELECT name FROM organizations WHERE clerk_org_id = $1",
      [orgId]
    );
    return result.rows[0]?.name ?? "Unknown Organization";
  });
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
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

  // Validate request body
  const { metric, windowDays, includeMethodology = true } = req.body || {};

  if (!metric || !VALID_METRICS.includes(metric)) {
    return res.status(400).json({
      error: `Invalid metric. Must be one of: ${VALID_METRICS.join(", ")}`,
    });
  }

  const windowNum = parseInt(windowDays, 10);
  if (isNaN(windowNum) || !VALID_WINDOWS.includes(windowNum)) {
    return res.status(400).json({
      error: `Invalid windowDays. Must be one of: ${VALID_WINDOWS.join(", ")}`,
    });
  }

  try {
    // Fetch data
    const [points, orgName] = await Promise.all([
      fetchDetailedSamples(metric, windowNum, orgId),
      getOrgName(orgId),
    ]);

    // Build report data
    const reportData = buildReportData(metric, windowNum, points);

    // Generate PDF
    const pdfBuffer = await generateAccuracyReportPdf({
      reportData,
      orgName,
      includeMethodology,
    });

    // Return PDF
    const filename = `accuracy-report-${metric}-${windowNum}d-${new Date().toISOString().split("T")[0]}.pdf`;

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.setHeader("Content-Length", pdfBuffer.length);

    return res.send(pdfBuffer);
  } catch (error) {
    console.error("PDF export error:", {
      metric,
      orgId,
      error: error instanceof Error ? error.message : "Unknown error",
      timestamp: new Date().toISOString(),
    });

    return res.status(500).json({
      error: "Failed to generate PDF",
    });
  }
}
