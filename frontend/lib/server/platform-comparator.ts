/**
 * PlatformComparator - Platform ranking and comparison service
 *
 * Ranks platforms by weighted performance score using the formula:
 * score = (conversions_per_1000_spend * industry_multiplier) * confidence
 *
 * Compares user performance against industry benchmarks and generates
 * human-readable explanations for each platform's ranking.
 *
 * @see specs/FunnelLift_Forecasting_Recommendation_Enhancements_FLA_Spec.md
 */

import { randomUUID } from "crypto";
import { withPgClient } from "@/lib/server/db";
import type {
  Platform,
  Industry,
  BenchmarkMetric,
  PlatformForecastOutput,
  PlatformScore,
  ComparatorInput,
  IndustryBenchmark,
  PlatformFlag,
  PlatformRankingRow,
} from "@/types/platform-forecast";

/**
 * Fetch industry benchmark for a specific platform and metric
 */
export async function getIndustryBenchmarkForPlatform(
  industry: Industry,
  platform: Platform,
  metric: BenchmarkMetric,
  geo = "US"
): Promise<IndustryBenchmark | null> {
  return withPgClient(async client => {
    const result = await client.query(
      `SELECT industry, geo, platform, metric_type as "metricType",
              p25, p50, p75, p90, sample_size as "sampleSize"
       FROM industry_benchmarks_by_platform
       WHERE industry = $1 AND platform = $2 AND metric_type = $3 AND geo = $4
       LIMIT 1`,
      [industry, platform, metric, geo]
    );

    if (result.rows.length === 0) {
      return null;
    }

    return result.rows[0] as IndustryBenchmark;
  });
}

/**
 * Fetch all benchmarks for an industry across all platforms
 */
export async function getIndustryBenchmarks(
  industry: Industry,
  geo = "US"
): Promise<IndustryBenchmark[]> {
  return withPgClient(async client => {
    const result = await client.query(
      `SELECT industry, geo, platform, metric_type as "metricType",
              p25, p50, p75, p90, sample_size as "sampleSize"
       FROM industry_benchmarks_by_platform
       WHERE industry = $1 AND geo = $2`,
      [industry, geo]
    );

    return result.rows as IndustryBenchmark[];
  });
}

/**
 * Calculate industry delta percentage
 *
 * Returns a formatted string like "+18%" or "-5%" comparing
 * actual performance to industry median (p50).
 */
export function calculateIndustryDelta(
  actual: number,
  benchmark: IndustryBenchmark,
  metric: BenchmarkMetric
): string {
  const benchmarkValue = benchmark.p50;
  if (benchmarkValue === 0 || !Number.isFinite(benchmarkValue)) {
    return "N/A";
  }

  // For cost metrics (CPA, CPC, CPM), lower is better
  const lowerIsBetter = ["cpa", "cpc", "cpm"].includes(metric);

  const delta = ((actual - benchmarkValue) / benchmarkValue) * 100;

  // Format with sign
  const sign = delta > 0 ? "+" : "";
  const formatted = `${sign}${delta.toFixed(0)}%`;

  // For lower-is-better metrics, flip the interpretation
  if (lowerIsBetter) {
    // Negative delta means better performance for cost metrics
    return formatted;
  }

  return formatted;
}

/**
 * Determine performance tier based on percentile comparison
 */
function getPerformanceTier(
  actual: number,
  benchmark: IndustryBenchmark,
  metric: BenchmarkMetric
): "excellent" | "good" | "average" | "below_average" {
  const lowerIsBetter = ["cpa", "cpc", "cpm"].includes(metric);

  if (lowerIsBetter) {
    // For cost metrics, lower is better
    if (actual <= benchmark.p25) return "excellent";
    if (actual <= benchmark.p50) return "good";
    if (actual <= benchmark.p75) return "average";
    return "below_average";
  } else {
    // For performance metrics (ROAS, CTR, CVR), higher is better
    if (actual >= benchmark.p90) return "excellent";
    if (actual >= benchmark.p75) return "good";
    if (actual >= benchmark.p50) return "average";
    return "below_average";
  }
}

/**
 * Generate human-readable reason for platform ranking
 */
function generateReason(
  platform: Platform,
  score: number,
  industryDelta: string,
  performanceTier: "excellent" | "good" | "average" | "below_average",
  flags: PlatformFlag[]
): string {
  const platformDisplayName = platform
    .replace("_ads", "")
    .replace("_", " ")
    .split(" ")
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");

  if (flags.includes("insufficient_data")) {
    return `Limited data for ${platformDisplayName}. Industry benchmarks suggest moderate potential.`;
  }

  if (flags.includes("industry_only")) {
    return `${platformDisplayName} shows ${industryDelta} vs industry average. More data needed for accurate comparison.`;
  }

  switch (performanceTier) {
    case "excellent":
      return `${platformDisplayName} outperforms industry by ${industryDelta}. Strong efficiency and conversion rates.`;
    case "good":
      return `${platformDisplayName} performs ${industryDelta} vs industry. Solid performance with optimization potential.`;
    case "average":
      return `${platformDisplayName} matches industry average (${industryDelta}). Consider testing optimizations.`;
    case "below_average":
      return `${platformDisplayName} underperforms industry (${industryDelta}). Review targeting and creative strategy.`;
  }
}

/**
 * Calculate weighted performance score for a platform
 *
 * Formula: score = (conversions_per_1000_spend * industry_multiplier) * confidence
 *
 * The industry multiplier adjusts for different baseline expectations
 * across platforms (e.g., LinkedIn typically has higher CPAs but also
 * higher-value conversions in B2B).
 */
function calculatePlatformScore(
  forecast: PlatformForecastOutput,
  benchmark: IndustryBenchmark | null,
  flags: PlatformFlag[]
): number {
  const { spend, conversions } = forecast.forecast;
  const { confidence } = forecast;

  // Conversions per $1000 spend (normalized efficiency)
  const conversionsPerK = spend > 0 ? (conversions / spend) * 1000 : 0;

  // Industry multiplier based on benchmark comparison
  let industryMultiplier = 1.0;
  if (benchmark && benchmark.p50 > 0) {
    // CPA benchmark: lower is better, so invert
    const cpa = spend > 0 ? spend / conversions : Infinity;
    const benchmarkCpa = benchmark.p50;

    if (Number.isFinite(cpa) && cpa > 0) {
      // If CPA is 50% of benchmark, multiplier is 2.0 (better)
      // If CPA is 200% of benchmark, multiplier is 0.5 (worse)
      industryMultiplier = Math.min(benchmarkCpa / cpa, 3.0); // Cap at 3x
    }
  }

  // Data quality penalty for insufficient data
  let dataQualityFactor = 1.0;
  if (flags.includes("insufficient_data")) {
    dataQualityFactor = 0.3;
  } else if (flags.includes("industry_only")) {
    dataQualityFactor = 0.6;
  }

  // Final score: normalize to 0-1 range
  const rawScore =
    conversionsPerK * industryMultiplier * confidence * dataQualityFactor;

  // Sigmoid-like normalization to 0-1
  const normalizedScore = rawScore / (rawScore + 100);

  return Math.min(normalizedScore, 1);
}

/**
 * Compare platforms and generate ranked scores
 *
 * Main comparison function that takes forecast outputs and returns
 * ranked platform scores with reasons and industry deltas.
 */
export async function comparePlatforms(
  input: ComparatorInput
): Promise<PlatformScore[]> {
  const { orgId, platformForecasts, industry, geo = "US" } = input;

  // Fetch all industry benchmarks for this industry
  const benchmarks = await getIndustryBenchmarks(industry, geo);

  // Build lookup map for quick access
  const benchmarkMap = new Map<string, IndustryBenchmark>();
  for (const b of benchmarks) {
    benchmarkMap.set(`${b.platform}-${b.metricType}`, b);
  }

  // Score each platform
  const scored: PlatformScore[] = [];

  for (const forecast of platformForecasts) {
    const { platform, confidence } = forecast;
    const { spend, conversions, roas } = forecast.forecast;

    // Get CPA benchmark for this platform
    const cpaBenchmark = benchmarkMap.get(`${platform}-cpa`) || null;
    const roasBenchmark = benchmarkMap.get(`${platform}-roas`) || null;

    // Determine flags based on data quality
    const flags: PlatformFlag[] = [];
    const historyDays = forecast.explainability.historyDays;

    if (historyDays < 7) {
      flags.push("insufficient_data");
    } else if (historyDays < 30 || forecast.explainability.fallbackUsed) {
      flags.push("industry_only");
    } else {
      flags.push("validated");
    }

    // Calculate industry delta
    const cpa = spend > 0 ? spend / conversions : 0;
    const industryDelta = cpaBenchmark
      ? calculateIndustryDelta(cpa, cpaBenchmark, "cpa")
      : "N/A";

    // Get performance tier
    const performanceTier = cpaBenchmark
      ? getPerformanceTier(cpa, cpaBenchmark, "cpa")
      : "average";

    // Calculate score
    const score = calculatePlatformScore(forecast, cpaBenchmark, flags);

    // Generate reason
    const reason = generateReason(
      platform,
      score,
      industryDelta,
      performanceTier,
      flags
    );

    scored.push({
      platform,
      score,
      rank: 0, // Will be set after sorting
      reason,
      forecast: { conversions, roas, spend },
      confidence,
      industryDelta,
      flags,
    });
  }

  // Sort by score descending and assign ranks
  scored.sort((a, b) => b.score - a.score);
  scored.forEach((item, index) => {
    item.rank = index + 1;
  });

  // Store ranking snapshot
  await storeRankingSnapshot(orgId, scored);

  return scored;
}

/**
 * Store ranking snapshot in database
 */
async function storeRankingSnapshot(
  orgId: string,
  rankings: PlatformScore[]
): Promise<string> {
  return withPgClient(async client => {
    const id = randomUUID();
    await client.query(
      `INSERT INTO platform_rankings
       (id, org_id, metric, issued_at, rankings_json, methodology, data_window_days)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        id,
        orgId,
        "efficiency", // Primary ranking metric
        new Date().toISOString(),
        JSON.stringify(rankings),
        "weighted_performance",
        30,
      ]
    );
    return id;
  });
}

/**
 * Get recent ranking snapshots for an organization
 */
export async function getRecentRankings(
  orgId: string,
  limit = 10
): Promise<PlatformRankingRow[]> {
  return withPgClient(async client => {
    const result = await client.query(
      `SELECT * FROM platform_rankings
       WHERE org_id = $1
       ORDER BY issued_at DESC
       LIMIT $2`,
      [orgId, limit]
    );

    return result.rows.map((row: any) => ({
      ...row,
      rankings_json:
        typeof row.rankings_json === "string"
          ? JSON.parse(row.rankings_json)
          : row.rankings_json,
    }));
  });
}

/**
 * Get the latest ranking for an organization
 */
export async function getLatestRanking(
  orgId: string
): Promise<PlatformRankingRow | null> {
  const rankings = await getRecentRankings(orgId, 1);
  return rankings[0] || null;
}

/**
 * Calculate quick platform comparison without storing
 *
 * Lightweight version for real-time UI updates. Does not
 * persist to database.
 */
export async function quickCompare(
  platformForecasts: PlatformForecastOutput[],
  industry: Industry,
  geo = "US"
): Promise<PlatformScore[]> {
  const benchmarks = await getIndustryBenchmarks(industry, geo);

  const benchmarkMap = new Map<string, IndustryBenchmark>();
  for (const b of benchmarks) {
    benchmarkMap.set(`${b.platform}-${b.metricType}`, b);
  }

  const scored: PlatformScore[] = platformForecasts.map(forecast => {
    const { platform, confidence } = forecast;
    const { spend, conversions, roas } = forecast.forecast;

    const cpaBenchmark = benchmarkMap.get(`${platform}-cpa`) || null;
    const cpa = spend > 0 ? spend / conversions : 0;
    const industryDelta = cpaBenchmark
      ? calculateIndustryDelta(cpa, cpaBenchmark, "cpa")
      : "N/A";

    const flags: PlatformFlag[] = [];
    if (forecast.explainability.historyDays < 7) {
      flags.push("insufficient_data");
    } else if (forecast.explainability.historyDays < 30) {
      flags.push("industry_only");
    } else {
      flags.push("validated");
    }

    const score = calculatePlatformScore(forecast, cpaBenchmark, flags);
    const performanceTier = cpaBenchmark
      ? getPerformanceTier(cpa, cpaBenchmark, "cpa")
      : "average";
    const reason = generateReason(
      platform,
      score,
      industryDelta,
      performanceTier,
      flags
    );

    return {
      platform,
      score,
      rank: 0,
      reason,
      forecast: { conversions, roas, spend },
      confidence,
      industryDelta,
      flags,
    };
  });

  scored.sort((a, b) => b.score - a.score);
  scored.forEach((item, index) => {
    item.rank = index + 1;
  });

  return scored;
}

/**
 * Get platform-specific guidance based on industry patterns
 *
 * Returns insights like "LinkedIn performs poorly for B2C unless
 * product value exceeds $5k" based on industry knowledge.
 */
export function getPlatformIndustryInsight(
  platform: Platform,
  industry: Industry
): string | null {
  const insights: Partial<Record<Industry, Partial<Record<Platform, string>>>> =
    {
      ecommerce: {
        linkedin_ads:
          "LinkedIn typically underperforms for ecommerce. Consider Meta or Google Shopping instead.",
        amazon_ads:
          "Amazon Ads excel for ecommerce with high purchase intent. Prioritize for product visibility.",
        tiktok_ads:
          "TikTok works well for impulse purchases and younger demographics.",
      },
      b2b_saas: {
        tiktok_ads:
          "TikTok has limited B2B SaaS success. Focus on LinkedIn and Google for lead generation.",
        linkedin_ads:
          "LinkedIn is the primary platform for B2B SaaS. Higher CPAs but valuable lead quality.",
        meta_ads:
          "Meta can work for B2B awareness but typically lower intent than LinkedIn.",
      },
      home_services: {
        google_ads:
          "Google Search is essential for home services. Capture high-intent local searches.",
        linkedin_ads:
          "LinkedIn rarely performs well for home services. Reallocate budget to Google Local.",
        meta_ads:
          "Meta works for awareness and promotions. Strong for local targeting.",
      },
      professional_services: {
        linkedin_ads:
          "LinkedIn excels for professional services B2B lead generation.",
        tiktok_ads:
          "TikTok has limited professional services success. Consider for employer branding only.",
      },
      healthcare: {
        google_ads:
          "Google Search captures high-intent healthcare queries. Essential for patient acquisition.",
        tiktok_ads:
          "TikTok has compliance challenges for healthcare. Proceed with caution.",
      },
    };

  return insights[industry]?.[platform] || null;
}
