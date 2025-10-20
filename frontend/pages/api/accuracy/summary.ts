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
 * USAGE:
 * ```
 * GET /api/accuracy/summary?metric=leads&window=8
 * ```
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { withPgClient } from "../../../lib/db/client";

/**
 * Accuracy data point for sparkline
 */
interface AccuracyPoint {
  computedAt: string;        // ISO timestamp when accuracy was computed
  smape: number | null;      // Symmetric MAPE (0-200%, lower is better)
  coverage: number | null;   // Interval coverage (0-100%, target 80-90%)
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
 */
const BADGE_THRESHOLDS = {
  smape: {
    good: 20,    // < 20% sMAPE
    fair: 40,    // < 40% sMAPE
  },
  coverage: {
    min: 70,     // >= 70% coverage
    max: 95,     // <= 95% coverage (too tight = overfitting)
  },
};

/**
 * Calculate badge classification from average metrics
 */
function calculateBadge(avgSmape: number | null, avgCoverage: number | null): "good" | "fair" | "poor" | "unknown" {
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

  if (smapeFair && avgCoverage >= BADGE_THRESHOLDS.coverage.min - 10) {
    return "fair";
  }

  return "poor";
}

/**
 * GET /api/accuracy/summary
 *
 * Query Params:
 * - metric: "leads" | "conversions" | "spend" (required)
 * - window: number of recent samples to return (default: 8)
 * - orgId: organization ID (optional, for multi-tenancy)
 */
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<AccuracySummaryResponse | { error: string }>
) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { metric, window = "8", orgId } = req.query;

  // Validate metric parameter
  const validMetrics = ["leads", "conversions", "spend"];
  if (!metric || typeof metric !== "string" || !validMetrics.includes(metric)) {
    return res.status(400).json({
      error: `Invalid metric. Must be one of: ${validMetrics.join(", ")}`,
    });
  }

  // Validate window parameter
  const windowNum = parseInt(window as string, 10);
  if (isNaN(windowNum) || windowNum < 1 || windowNum > 100) {
    return res.status(400).json({
      error: "Invalid window. Must be a number between 1 and 100",
    });
  }

  try {
    const result = await withPgClient(async client => {
      // Query last N completed accuracy samples for the metric
      // Ordered by computed_at ASC for sparkline (left-to-right chronological)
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
        ORDER BY fas.computed_at DESC
        LIMIT $2
      `;

      const params = orgId
        ? [metric, windowNum, orgId]
        : [metric, windowNum];

      const result = await client.query<{
        computed_at: Date;
        smape: number | null;
        interval_coverage: number | null;
      }>(query, params);

      // Reverse to get chronological order (oldest to newest)
      const rows = result.rows.reverse();

      const points: AccuracyPoint[] = rows.map(row => ({
        computedAt: row.computed_at.toISOString(),
        smape: row.smape !== null ? row.smape * 100 : null, // Convert to percentage
        coverage: row.interval_coverage !== null ? row.interval_coverage * 100 : null, // Convert to percentage
      }));

      // Calculate averages
      const validSmapes = points.map(p => p.smape).filter((s): s is number => s !== null);
      const validCoverages = points.map(p => p.coverage).filter((c): c is number => c !== null);

      const avgSmape = validSmapes.length > 0
        ? validSmapes.reduce((sum, v) => sum + v, 0) / validSmapes.length
        : null;

      const avgCoverage = validCoverages.length > 0
        ? validCoverages.reduce((sum, v) => sum + v, 0) / validCoverages.length
        : null;

      const badge = calculateBadge(avgSmape, avgCoverage);

      return {
        metric,
        window: windowNum,
        count: points.length,
        points,
        badge,
        averageSmape: avgSmape !== null ? Math.round(avgSmape * 10) / 10 : null,
        averageCoverage: avgCoverage !== null ? Math.round(avgCoverage * 10) / 10 : null,
      };
    });

    return res.status(200).json(result);
  } catch (error) {
    console.error("Accuracy summary error:", error);
    return res.status(500).json({
      error: "Failed to fetch accuracy summary",
    });
  }
}
