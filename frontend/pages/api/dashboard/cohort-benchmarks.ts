/**
 * Cohort Benchmarks API
 *
 * GET /api/dashboard/cohort-benchmarks
 *
 * Returns anonymized peer comparison data for the user's industry.
 *
 * @see docs/ENHANCEMENT_ROADMAP.md - Enhancement #8
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { authenticateApiRequest } from "@/lib/server/auth";
import { withPgClient } from "@/lib/server/db";
import { createLogger, toError } from "@/lib/logger";
import { cacheGetOrCompute } from "@/lib/redis";
import {
  calculateCohortBenchmarks,
  mapIndustryToCategory,
  type CohortBenchmark,
  type IndustryCategory,
  type UserMetrics,
} from "@/lib/server/cohort-benchmarking";

interface CohortBenchmarksResponse {
  ok: boolean;
  data?: CohortBenchmark;
  error?: string;
}

const logger = createLogger();

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<CohortBenchmarksResponse>
) {
  if (req.method !== "GET") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  logger.setContext("route", "api/dashboard/cohort-benchmarks");

  try {
    const { orgId } = await authenticateApiRequest(req);

    // Fetch industry first for cache key (lightweight query)
    const industry = await fetchOrgIndustry(orgId);
    const industryCategory = mapIndustryToCategory(industry);

    // Use Redis cache for cohort benchmarks (7200s / 2hr TTL - benchmarks change slowly)
    const cacheResult = await cacheGetOrCompute(
      orgId,
      "benchmark",
      { endpoint: "cohort-benchmarks", industry: industryCategory },
      async () => computeCohortBenchmarks(orgId, industryCategory),
      { ttl: 7200 }
    );

    // Set cache status header for debugging
    res.setHeader("X-Cache", cacheResult.cached ? "HIT" : "MISS");

    // Add CDN caching headers (60s cache, 5min stale-while-revalidate)
    res.setHeader("Cache-Control", "s-maxage=60, stale-while-revalidate=300");

    logger.info("Cohort benchmarks returned", {
      context: {
        orgId,
        cached: cacheResult.cached,
        industry: industryCategory,
        metricsCount: cacheResult.data.metrics.length,
        overallScore: cacheResult.data.overallPerformance.score,
      },
    });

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
    logger.error("Error calculating cohort benchmarks:", error);
    return res.status(500).json({ ok: false, error: error.message });
  }
}

/**
 * Fetch org industry from onboarding answers
 */
async function fetchOrgIndustry(orgId: string): Promise<string | undefined> {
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

  return result.rows[0]?.industry ?? undefined;
}

/**
 * D3 cohort benchmark row from database
 */
interface D3CohortRow {
  cohort_key: string;
  org_count: number;
  cpa_p25: string | null;
  cpa_p50: string | null;
  cpa_p75: string | null;
  cpa_p90: string | null;
  roas_p25: string | null;
  roas_p50: string | null;
  roas_p75: string | null;
  roas_p90: string | null;
  ctr_p25: string | null;
  ctr_p50: string | null;
  ctr_p75: string | null;
  ctr_p90: string | null;
  cvr_p25: string | null;
  cvr_p50: string | null;
  cvr_p75: string | null;
  cvr_p90: string | null;
  your_cpa_percentile: number | null;
  your_roas_percentile: number | null;
}

/**
 * Try to fetch D3 cohort benchmarks from similar_org_cohorts
 */
async function fetchD3CohortBenchmarks(
  orgId: string
): Promise<D3CohortRow | null> {
  try {
    const result = await withPgClient(async client => {
      // Check if the get_cohort_benchmark function exists and returns data
      return client.query<D3CohortRow>(
        `SELECT * FROM get_cohort_benchmark($1)`,
        [orgId]
      );
    });

    return result.rows[0] || null;
  } catch {
    // Function may not exist or no cohort data - fall back to static
    logger.info("D3 cohort data not available, using static benchmarks", {
      context: { orgId },
    });
    return null;
  }
}

/**
 * Transform D3 cohort data to CohortBenchmark format
 */
function transformD3ToCohortBenchmark(
  d3Row: D3CohortRow,
  userMetrics: UserMetrics,
  industryCategory: IndustryCategory
): CohortBenchmark {
  const parseFloat = (val: string | null) => (val ? Number(val) : 0);

  // Build metrics array from D3 data
  const metrics: CohortBenchmark["metrics"] = [];

  // CPA metric
  if (userMetrics.cpa !== undefined) {
    const median = parseFloat(d3Row.cpa_p50);
    const userValue = userMetrics.cpa;
    const delta = userValue - median;
    // For CPA, lower is better - invert percentile for display
    const rawPercentile = d3Row.your_cpa_percentile ?? 50;
    const displayPercentile = 100 - rawPercentile; // Lower CPA = higher percentile

    metrics.push({
      metric: "cpa",
      userValue,
      industryMedian: median,
      industryP25: parseFloat(d3Row.cpa_p25),
      industryP75: parseFloat(d3Row.cpa_p75),
      industryP90: parseFloat(d3Row.cpa_p90),
      percentile: displayPercentile,
      trend: delta < 0 ? "above" : delta > 0 ? "below" : "at",
      delta,
      deltaPercent: median > 0 ? (delta / median) * 100 : 0,
    });
  }

  // ROAS metric
  if (userMetrics.roas !== undefined) {
    const median = parseFloat(d3Row.roas_p50);
    const userValue = userMetrics.roas;
    const delta = userValue - median;

    metrics.push({
      metric: "roas",
      userValue,
      industryMedian: median,
      industryP25: parseFloat(d3Row.roas_p25),
      industryP75: parseFloat(d3Row.roas_p75),
      industryP90: parseFloat(d3Row.roas_p90),
      percentile: d3Row.your_roas_percentile ?? 50,
      trend: delta > 0 ? "above" : delta < 0 ? "below" : "at",
      delta,
      deltaPercent: median > 0 ? (delta / median) * 100 : 0,
    });
  }

  // CTR metric
  if (userMetrics.ctr !== undefined) {
    const median = parseFloat(d3Row.ctr_p50);
    const userValue = userMetrics.ctr;
    const delta = userValue - median;
    const percentile =
      median > 0 ? Math.min(100, Math.max(0, (userValue / median) * 50)) : 50;

    metrics.push({
      metric: "ctr",
      userValue,
      industryMedian: median,
      industryP25: parseFloat(d3Row.ctr_p25),
      industryP75: parseFloat(d3Row.ctr_p75),
      industryP90: parseFloat(d3Row.ctr_p90),
      percentile,
      trend: delta > 0 ? "above" : delta < 0 ? "below" : "at",
      delta,
      deltaPercent: median > 0 ? (delta / median) * 100 : 0,
    });
  }

  // CVR metric
  if (userMetrics.cvr !== undefined) {
    const median = parseFloat(d3Row.cvr_p50);
    const userValue = userMetrics.cvr;
    const delta = userValue - median;
    const percentile =
      median > 0 ? Math.min(100, Math.max(0, (userValue / median) * 50)) : 50;

    metrics.push({
      metric: "cvr",
      userValue,
      industryMedian: median,
      industryP25: parseFloat(d3Row.cvr_p25),
      industryP75: parseFloat(d3Row.cvr_p75),
      industryP90: parseFloat(d3Row.cvr_p90),
      percentile,
      trend: delta > 0 ? "above" : delta < 0 ? "below" : "at",
      delta,
      deltaPercent: median > 0 ? (delta / median) * 100 : 0,
    });
  }

  // Calculate overall performance score
  const avgPercentile =
    metrics.length > 0
      ? metrics.reduce((sum, m) => sum + m.percentile, 0) / metrics.length
      : 50;

  const overallLabel =
    avgPercentile >= 80
      ? "Top Performer"
      : avgPercentile >= 60
        ? "Above Average"
        : avgPercentile >= 40
          ? "Average"
          : avgPercentile >= 20
            ? "Below Average"
            : "Needs Improvement";

  // Generate strengths and opportunities
  const strengths: string[] = [];
  const opportunities: string[] = [];

  metrics.forEach(m => {
    if (m.percentile >= 70) {
      strengths.push(
        `Strong ${m.metric.toUpperCase()} performance vs. similar orgs`
      );
    } else if (m.percentile <= 30) {
      opportunities.push(`${m.metric.toUpperCase()} is below cohort average`);
    }
  });

  // Parse cohort key for description
  const [industry, spendBucket] = d3Row.cohort_key.split("|");
  const cohortDescription =
    industry && industry !== "unknown"
      ? `${industry.replace(/_/g, " ")} businesses${spendBucket && spendBucket !== "unknown" ? ` with similar spend` : ""}`
      : "Similar organizations";

  return {
    industry: industryCategory,
    industryLabel: cohortDescription,
    sampleSize: d3Row.org_count,
    lastUpdated: new Date().toLocaleDateString(),
    metrics,
    overallPerformance: {
      score: Math.round(avgPercentile),
      label: overallLabel,
      summary: `You're performing ${overallLabel.toLowerCase()} compared to ${d3Row.org_count} similar organizations.`,
    },
    strengths: strengths.slice(0, 3),
    opportunities: opportunities.slice(0, 3),
  };
}

/**
 * Compute cohort benchmarks (extracted for caching)
 *
 * First tries D3 database-driven cohort data from similar_org_cohorts,
 * then falls back to static industry benchmarks if no D3 data available.
 */
async function computeCohortBenchmarks(
  orgId: string,
  industryCategory: IndustryCategory
): Promise<CohortBenchmark> {
  // Fetch user metrics (last 30 days for stable benchmarking)
  const metricsResult = await withPgClient(async client => {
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
         AND date >= CURRENT_DATE - INTERVAL '30 days'`,
      [orgId]
    );
  });

  const row = metricsResult.rows[0];

  // Calculate derived metrics
  const spend = Number(row?.spend) || 0;
  const impressions = Number(row?.impressions) || 0;
  const clicks = Number(row?.clicks) || 0;
  const conversions = Number(row?.conversions) || 0;
  const revenue = Number(row?.revenue) || 0;

  const userMetrics: UserMetrics = {
    ctr: impressions > 0 ? (clicks / impressions) * 100 : undefined,
    cvr: clicks > 0 ? (conversions / clicks) * 100 : undefined,
    cpc: clicks > 0 ? spend / clicks : undefined,
    cpa: conversions > 0 ? spend / conversions : undefined,
    roas: spend > 0 ? revenue / spend : undefined,
    spend: spend > 0 ? spend : undefined,
    cpm: impressions > 0 ? (spend / impressions) * 1000 : undefined,
  };

  // Try D3 cohort data first (data-driven from similar orgs)
  const d3Data = await fetchD3CohortBenchmarks(orgId);

  if (d3Data && d3Data.org_count >= 3) {
    logger.info("Using D3 cohort benchmarks", {
      context: {
        orgId,
        cohortKey: d3Data.cohort_key,
        orgCount: d3Data.org_count,
      },
    });
    return transformD3ToCohortBenchmark(d3Data, userMetrics, industryCategory);
  }

  // Fall back to static industry benchmarks
  logger.info("Using static industry benchmarks", {
    context: { orgId, industry: industryCategory },
  });
  return calculateCohortBenchmarks(userMetrics, industryCategory);
}
