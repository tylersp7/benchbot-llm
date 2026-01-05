/**
 * Cohort Benchmark API
 *
 * GET /api/benchmarks/cohort
 *
 * Returns benchmark data for the user's cohort (similar organizations).
 * Provides context like "Orgs like yours average X, you're at Y".
 *
 * @module pages/api/benchmarks/cohort
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { getAuth } from "@clerk/nextjs/server";
import { withPgClient } from "@/lib/server/db";

export interface CohortBenchmarkResponse {
  cohortKey: string;
  cohortDescription: string;
  orgCount: number;
  benchmarks: {
    cpa: { p25: number; p50: number; p75: number; p90: number };
    roas: { p25: number; p50: number; p75: number; p90: number };
    ctr: { p25: number; p50: number; p75: number; p90: number };
    cvr: { p25: number; p50: number; p75: number; p90: number };
  };
  yourPosition: {
    cpaPercentile: number;
    roasPercentile: number;
    cpaVsMedian: number; // Positive = higher than median (worse for CPA)
    roasVsMedian: number; // Positive = higher than median (better for ROAS)
  };
  insights: string[];
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  // Authenticate
  const { userId, orgId } = getAuth(req);
  if (!userId || !orgId) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  try {
    const result = await withPgClient(async client => {
      // Get cohort benchmark for this org
      const benchmarkResult = await client.query<{
        cohort_key: string;
        org_count: number;
        cpa_p25: string;
        cpa_p50: string;
        cpa_p75: string;
        cpa_p90: string;
        roas_p25: string;
        roas_p50: string;
        roas_p75: string;
        roas_p90: string;
        ctr_p25: string;
        ctr_p50: string;
        ctr_p75: string;
        ctr_p90: string;
        cvr_p25: string;
        cvr_p50: string;
        cvr_p75: string;
        cvr_p90: string;
        your_cpa_percentile: number;
        your_roas_percentile: number;
      }>(`SELECT * FROM get_cohort_benchmark($1)`, [orgId]);

      if (benchmarkResult.rows.length === 0) {
        // No cohort data yet - return null
        return null;
      }

      const row = benchmarkResult.rows[0];

      // Get org's current metrics for comparison
      const orgMetricsResult = await client.query<{
        cpa: string;
        roas: string;
      }>(
        `SELECT
          AVG(metric_value) FILTER (WHERE metric_type = 'cpa') as cpa,
          AVG(metric_value) FILTER (WHERE metric_type = 'roas') as roas
        FROM normalized_metrics_unified
        WHERE org_id = $1
          AND date >= CURRENT_DATE - INTERVAL '30 days'`,
        [orgId]
      );

      const orgCpa = parseFloat(orgMetricsResult.rows[0]?.cpa || "0");
      const orgRoas = parseFloat(orgMetricsResult.rows[0]?.roas || "0");
      const cohortCpaMedian = parseFloat(row.cpa_p50 || "0");
      const cohortRoasMedian = parseFloat(row.roas_p50 || "0");

      // Parse cohort key for description
      const [industry, spendBucket, platformMix, goal] =
        row.cohort_key.split("|");
      const cohortDescription = formatCohortDescription(
        industry,
        spendBucket,
        platformMix,
        goal
      );

      // Generate insights
      const insights: string[] = [];

      if (row.your_cpa_percentile <= 25) {
        insights.push(
          "Your CPA is in the top 25% of similar organizations - excellent efficiency!"
        );
      } else if (row.your_cpa_percentile >= 75) {
        insights.push(
          `Similar orgs achieve a CPA of $${cohortCpaMedian.toFixed(2)} on average. Consider reviewing your targeting.`
        );
      }

      if (row.your_roas_percentile >= 75) {
        insights.push(
          "Your ROAS is in the top 25% of your cohort - you're outperforming peers!"
        );
      } else if (row.your_roas_percentile <= 25) {
        insights.push(
          `Top performers in your cohort achieve ${parseFloat(row.roas_p75 || "0").toFixed(1)}x ROAS. There's room to optimize.`
        );
      }

      return {
        cohortKey: row.cohort_key,
        cohortDescription,
        orgCount: row.org_count,
        benchmarks: {
          cpa: {
            p25: parseFloat(row.cpa_p25 || "0"),
            p50: parseFloat(row.cpa_p50 || "0"),
            p75: parseFloat(row.cpa_p75 || "0"),
            p90: parseFloat(row.cpa_p90 || "0"),
          },
          roas: {
            p25: parseFloat(row.roas_p25 || "0"),
            p50: parseFloat(row.roas_p50 || "0"),
            p75: parseFloat(row.roas_p75 || "0"),
            p90: parseFloat(row.roas_p90 || "0"),
          },
          ctr: {
            p25: parseFloat(row.ctr_p25 || "0"),
            p50: parseFloat(row.ctr_p50 || "0"),
            p75: parseFloat(row.ctr_p75 || "0"),
            p90: parseFloat(row.ctr_p90 || "0"),
          },
          cvr: {
            p25: parseFloat(row.cvr_p25 || "0"),
            p50: parseFloat(row.cvr_p50 || "0"),
            p75: parseFloat(row.cvr_p75 || "0"),
            p90: parseFloat(row.cvr_p90 || "0"),
          },
        },
        yourPosition: {
          cpaPercentile: row.your_cpa_percentile,
          roasPercentile: row.your_roas_percentile,
          cpaVsMedian:
            cohortCpaMedian > 0
              ? ((orgCpa - cohortCpaMedian) / cohortCpaMedian) * 100
              : 0,
          roasVsMedian:
            cohortRoasMedian > 0
              ? ((orgRoas - cohortRoasMedian) / cohortRoasMedian) * 100
              : 0,
        },
        insights,
      } as CohortBenchmarkResponse;
    });

    if (!result) {
      return res.status(200).json({
        ok: true,
        cohort: null,
        message:
          "Cohort data not yet available. Check back after more data is collected.",
      });
    }

    return res.status(200).json({ ok: true, cohort: result });
  } catch (error) {
    console.error("[api/benchmarks/cohort] Error:", error);
    return res.status(500).json({ error: "Failed to fetch cohort benchmarks" });
  }
}

function formatCohortDescription(
  industry: string,
  spendBucket: string,
  platformMix: string,
  goal: string
): string {
  const parts: string[] = [];

  if (industry && industry !== "unknown") {
    parts.push(industry.replace(/_/g, " "));
  }

  if (spendBucket && spendBucket !== "unknown") {
    parts.push(`$${spendBucket}/mo spend`);
  }

  if (platformMix && platformMix !== "unknown") {
    const platformLabel =
      {
        google_only: "Google Ads",
        meta_only: "Meta Ads",
        both: "Google + Meta",
        multi: "multiple platforms",
      }[platformMix] || platformMix;
    parts.push(`using ${platformLabel}`);
  }

  if (goal && goal !== "unknown") {
    parts.push(`focused on ${goal}`);
  }

  return parts.length > 0
    ? `${parts[0]} businesses ${parts.slice(1).join(", ")}`
    : "Similar organizations";
}
