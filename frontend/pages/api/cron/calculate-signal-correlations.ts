/**
 * Calculate Signal Correlations Cron Job
 *
 * POST /api/cron/calculate-signal-correlations
 *
 * Calculates correlations between external signals and org performance
 * metrics to enable attribution analysis.
 *
 * @module pages/api/cron/calculate-signal-correlations
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { withPgClient } from "@/lib/server/db";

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
      // Calculate signal correlations
      const correlationsResult = await client.query<{ rows_updated: number }>(
        `SELECT calculate_signal_correlations() as rows_updated`
      );
      const correlationsCalculated =
        correlationsResult.rows[0]?.rows_updated ?? 0;

      // Get summary of strong correlations found
      const summaryResult = await client.query<{
        total_correlations: string;
        strong_correlations: string;
        top_signal: string;
        top_metric: string;
        top_correlation: string;
      }>(
        `SELECT
          COUNT(*) as total_correlations,
          COUNT(*) FILTER (WHERE correlation_strength = 'strong') as strong_correlations,
          (SELECT signal_label FROM signal_performance_correlations
           ORDER BY ABS(correlation_coefficient) DESC LIMIT 1) as top_signal,
          (SELECT performance_metric FROM signal_performance_correlations
           ORDER BY ABS(correlation_coefficient) DESC LIMIT 1) as top_metric,
          (SELECT correlation_coefficient::text FROM signal_performance_correlations
           ORDER BY ABS(correlation_coefficient) DESC LIMIT 1) as top_correlation
        FROM signal_performance_correlations`
      );

      const summary = summaryResult.rows[0];

      // Get breakdown by metric type
      const breakdownResult = await client.query<{
        performance_metric: string;
        correlation_count: string;
        avg_correlation: string;
      }>(
        `SELECT
          performance_metric,
          COUNT(*) as correlation_count,
          AVG(ABS(correlation_coefficient))::text as avg_correlation
        FROM signal_performance_correlations
        WHERE correlation_strength IN ('strong', 'moderate')
        GROUP BY performance_metric
        ORDER BY COUNT(*) DESC`
      );

      const byMetric = breakdownResult.rows.reduce(
        (acc, row) => {
          acc[row.performance_metric] = {
            count: parseInt(row.correlation_count, 10),
            avgCorrelation: parseFloat(row.avg_correlation).toFixed(3),
          };
          return acc;
        },
        {} as Record<string, { count: number; avgCorrelation: string }>
      );

      return {
        correlationsCalculated,
        totalCorrelations: parseInt(summary?.total_correlations || "0", 10),
        strongCorrelations: parseInt(summary?.strong_correlations || "0", 10),
        topCorrelation: summary?.top_signal
          ? {
              signal: summary.top_signal,
              metric: summary.top_metric,
              coefficient: parseFloat(summary.top_correlation || "0").toFixed(
                3
              ),
            }
          : null,
        byMetric,
      };
    });

    const duration = Date.now() - start;

    console.log("[cron/calculate-signal-correlations] Complete:", {
      ...result,
      duration_ms: duration,
    });

    return res.status(200).json({
      ok: true,
      ...result,
      duration_ms: duration,
    });
  } catch (error) {
    console.error("[cron/calculate-signal-correlations] Failed:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return res.status(500).json({ error: message });
  }
}
