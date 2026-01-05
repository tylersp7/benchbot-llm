import type { NextApiRequest, NextApiResponse } from "next";
import { getAuth } from "@clerk/nextjs/server";
import { getPool } from "@/lib/server/db";

/**
 * GET /api/benchmarks/comparison
 * Returns industry benchmark comparisons for an organization
 * Calculates percentile rankings and trend indicators
 */

interface BenchmarkData {
  metric: string;
  yourValue: number;
  industryAverage: number;
  topPerformer: number;
  percentile: number;
  trend: "above" | "below" | "on-par";
  unit: string;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const { orgId } = getAuth(req);
    if (!orgId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const { industry = "General" } = req.query;
    const pool = getPool();

    // Fetch organization's current metrics
    const orgMetricsQuery = await pool.query(
      `
      SELECT
        AVG(cost_per_acquisition) as avg_cpa,
        AVG(return_on_ad_spend) as avg_roas,
        AVG(click_through_rate) as avg_ctr,
        AVG(conversion_rate) as avg_cr,
        AVG(cost_per_click) as avg_cpc
      FROM reports
      WHERE org_id = $1
        AND report_date >= CURRENT_DATE - INTERVAL '90 days'
      `,
      [orgId]
    );

    const orgMetrics = orgMetricsQuery.rows[0];

    // Fetch industry baselines
    const industryQuery = await pool.query(
      `
      SELECT
        metric_name,
        baseline_value,
        top_quartile,
        median_value,
        bottom_quartile,
        unit
      FROM industry_baselines
      WHERE industry_name = $1
        AND metric_category = 'performance'
      ORDER BY metric_name
      `,
      [industry]
    );

    const industryBaselines = industryQuery.rows;

    // Calculate benchmarks for each metric
    const benchmarks: BenchmarkData[] = [];

    // CPA Benchmark
    if (
      orgMetrics.avg_cpa &&
      industryBaselines.find(b => b.metric_name === "Cost Per Acquisition")
    ) {
      const baseline = industryBaselines.find(
        b => b.metric_name === "Cost Per Acquisition"
      )!;
      const percentile = calculatePercentile(
        orgMetrics.avg_cpa,
        baseline.bottom_quartile,
        baseline.median_value,
        baseline.top_quartile,
        "lower-is-better"
      );

      benchmarks.push({
        metric: "Cost Per Acquisition (CPA)",
        yourValue: orgMetrics.avg_cpa,
        industryAverage: baseline.baseline_value,
        topPerformer: baseline.top_quartile,
        percentile,
        trend: getTrend(
          orgMetrics.avg_cpa,
          baseline.baseline_value,
          "lower-is-better"
        ),
        unit: baseline.unit || "$",
      });
    }

    // ROAS Benchmark
    if (
      orgMetrics.avg_roas &&
      industryBaselines.find(b => b.metric_name === "Return on Ad Spend")
    ) {
      const baseline = industryBaselines.find(
        b => b.metric_name === "Return on Ad Spend"
      )!;
      const percentile = calculatePercentile(
        orgMetrics.avg_roas,
        baseline.bottom_quartile,
        baseline.median_value,
        baseline.top_quartile,
        "higher-is-better"
      );

      benchmarks.push({
        metric: "Return on Ad Spend (ROAS)",
        yourValue: orgMetrics.avg_roas,
        industryAverage: baseline.baseline_value,
        topPerformer: baseline.top_quartile,
        percentile,
        trend: getTrend(
          orgMetrics.avg_roas,
          baseline.baseline_value,
          "higher-is-better"
        ),
        unit: baseline.unit || "x",
      });
    }

    // CTR Benchmark
    if (
      orgMetrics.avg_ctr &&
      industryBaselines.find(b => b.metric_name === "Click Through Rate")
    ) {
      const baseline = industryBaselines.find(
        b => b.metric_name === "Click Through Rate"
      )!;
      const percentile = calculatePercentile(
        orgMetrics.avg_ctr,
        baseline.bottom_quartile,
        baseline.median_value,
        baseline.top_quartile,
        "higher-is-better"
      );

      benchmarks.push({
        metric: "Click-Through Rate (CTR)",
        yourValue: orgMetrics.avg_ctr,
        industryAverage: baseline.baseline_value,
        topPerformer: baseline.top_quartile,
        percentile,
        trend: getTrend(
          orgMetrics.avg_ctr,
          baseline.baseline_value,
          "higher-is-better"
        ),
        unit: baseline.unit || "%",
      });
    }

    // Conversion Rate Benchmark
    if (
      orgMetrics.avg_cr &&
      industryBaselines.find(b => b.metric_name === "Conversion Rate")
    ) {
      const baseline = industryBaselines.find(
        b => b.metric_name === "Conversion Rate"
      )!;
      const percentile = calculatePercentile(
        orgMetrics.avg_cr,
        baseline.bottom_quartile,
        baseline.median_value,
        baseline.top_quartile,
        "higher-is-better"
      );

      benchmarks.push({
        metric: "Conversion Rate",
        yourValue: orgMetrics.avg_cr,
        industryAverage: baseline.baseline_value,
        topPerformer: baseline.top_quartile,
        percentile,
        trend: getTrend(
          orgMetrics.avg_cr,
          baseline.baseline_value,
          "higher-is-better"
        ),
        unit: baseline.unit || "%",
      });
    }

    // CPC Benchmark
    if (
      orgMetrics.avg_cpc &&
      industryBaselines.find(b => b.metric_name === "Cost Per Click")
    ) {
      const baseline = industryBaselines.find(
        b => b.metric_name === "Cost Per Click"
      )!;
      const percentile = calculatePercentile(
        orgMetrics.avg_cpc,
        baseline.bottom_quartile,
        baseline.median_value,
        baseline.top_quartile,
        "lower-is-better"
      );

      benchmarks.push({
        metric: "Cost Per Click (CPC)",
        yourValue: orgMetrics.avg_cpc,
        industryAverage: baseline.baseline_value,
        topPerformer: baseline.top_quartile,
        percentile,
        trend: getTrend(
          orgMetrics.avg_cpc,
          baseline.baseline_value,
          "lower-is-better"
        ),
        unit: baseline.unit || "$",
      });
    }

    return res.status(200).json({
      success: true,
      benchmarks,
      industry,
      dataDate: new Date().toISOString(),
    });
  } catch (error) {
    console.error("[benchmarks/comparison] Error:", error);
    return res.status(500).json({
      error: "Failed to fetch benchmark data",
      details: error instanceof Error ? error.message : "Unknown error",
    });
  }
}

/**
 * Calculate percentile ranking (0-100)
 * Uses quartile interpolation for more accurate positioning
 */
function calculatePercentile(
  value: number,
  bottomQuartile: number,
  median: number,
  topQuartile: number,
  direction: "higher-is-better" | "lower-is-better"
): number {
  // Invert logic for "lower is better" metrics
  if (direction === "lower-is-better") {
    if (value <= topQuartile)
      return 75 + ((topQuartile - value) / topQuartile) * 25;
    if (value <= median)
      return 50 + ((median - value) / (median - topQuartile)) * 25;
    if (value <= bottomQuartile)
      return 25 + ((bottomQuartile - value) / (bottomQuartile - median)) * 25;
    return Math.max(0, 25 - ((value - bottomQuartile) / bottomQuartile) * 25);
  }

  // Standard logic for "higher is better"
  if (value >= topQuartile)
    return 75 + ((value - topQuartile) / topQuartile) * 25;
  if (value >= median)
    return 50 + ((value - median) / (topQuartile - median)) * 25;
  if (value >= bottomQuartile)
    return 25 + ((value - bottomQuartile) / (median - bottomQuartile)) * 25;
  return Math.max(0, (value / bottomQuartile) * 25);
}

/**
 * Determine trend relative to baseline
 */
function getTrend(
  value: number,
  baseline: number,
  direction: "higher-is-better" | "lower-is-better"
): "above" | "below" | "on-par" {
  const threshold = 0.05; // 5% tolerance for "on-par"
  const ratio = value / baseline;

  if (Math.abs(ratio - 1) <= threshold) return "on-par";

  if (direction === "higher-is-better") {
    return ratio > 1 ? "above" : "below";
  } else {
    return ratio < 1 ? "above" : "below";
  }
}
