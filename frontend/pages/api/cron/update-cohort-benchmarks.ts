/**
 * Update Cohort Benchmarks Cron Job
 *
 * POST /api/cron/update-cohort-benchmarks
 *
 * Updates org cohort attributes and calculates cohort benchmarks.
 *
 * @module pages/api/cron/update-cohort-benchmarks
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
      // Step 1: Update org cohort attributes
      const attributesResult = await client.query<{ rows_updated: number }>(
        `SELECT update_org_cohort_attributes() as rows_updated`
      );
      const orgsUpdated = attributesResult.rows[0]?.rows_updated ?? 0;

      // Step 2: Calculate cohort benchmarks
      const benchmarksResult = await client.query<{ rows_updated: number }>(
        `SELECT calculate_cohort_benchmarks() as rows_updated`
      );
      const cohortsCalculated = benchmarksResult.rows[0]?.rows_updated ?? 0;

      // Step 3: Get summary stats
      const summaryResult = await client.query<{
        total_cohorts: string;
        total_orgs_in_cohorts: string;
        largest_cohort: string;
        largest_cohort_size: string;
      }>(
        `SELECT
          COUNT(*) as total_cohorts,
          SUM(org_count) as total_orgs_in_cohorts,
          cohort_key as largest_cohort,
          org_count as largest_cohort_size
        FROM cohort_benchmarks
        GROUP BY cohort_key, org_count
        ORDER BY org_count DESC
        LIMIT 1`
      );

      const summary = summaryResult.rows[0];

      return {
        orgsUpdated,
        cohortsCalculated,
        totalCohorts: parseInt(summary?.total_cohorts || "0", 10),
        totalOrgsInCohorts: parseInt(summary?.total_orgs_in_cohorts || "0", 10),
        largestCohort: summary?.largest_cohort
          ? {
              key: summary.largest_cohort,
              size: parseInt(summary.largest_cohort_size || "0", 10),
            }
          : null,
      };
    });

    const duration = Date.now() - start;

    console.log("[cron/update-cohort-benchmarks] Complete:", {
      ...result,
      duration_ms: duration,
    });

    return res.status(200).json({
      ok: true,
      ...result,
      duration_ms: duration,
    });
  } catch (error) {
    console.error("[cron/update-cohort-benchmarks] Failed:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return res.status(500).json({ error: message });
  }
}
