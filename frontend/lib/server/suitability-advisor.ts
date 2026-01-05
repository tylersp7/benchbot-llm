/**
 * SuitabilityAdvisor - Platform suitability guidance service
 *
 * Provides guidance when user data is insufficient for reliable forecasting.
 * Falls back to industry benchmarks and platform-specific heuristics to
 * give users actionable recommendations even with limited data.
 *
 * Thresholds:
 * - < 7 days data: 'insufficient_data' - minimal guidance
 * - < 30 days OR < 5 conversions: 'industry_only' - benchmark-based guidance
 * - >= 30 days AND >= 5 conversions: Sufficient for forecasting
 *
 * @see specs/FunnelLift_Forecasting_Recommendation_Enhancements_FLA_Spec.md
 */

import { withPgClient } from "@/lib/server/db";
import type {
  Platform,
  Industry,
  AdvisorInput,
  SuitabilityGuidance,
  IndustryBenchmark,
} from "@/types/platform-forecast";

// Minimum thresholds for data sufficiency
const MIN_DATA_POINTS = 30;
const MIN_CONVERSION_VOLUME = 5;
const MIN_GUIDANCE_DATA_POINTS = 7;

/**
 * Check if data is sufficient for reliable forecasting
 */
export function isDataSufficient(
  dataPoints: number,
  conversionVolume: number
): boolean {
  return (
    dataPoints >= MIN_DATA_POINTS && conversionVolume >= MIN_CONVERSION_VOLUME
  );
}

/**
 * Check if there's enough data for any guidance at all
 */
export function hasMinimalData(dataPoints: number): boolean {
  return dataPoints >= MIN_GUIDANCE_DATA_POINTS;
}

/**
 * Get industry benchmark for a platform
 */
async function getIndustryBenchmark(
  industry: Industry,
  platform: Platform,
  geo = "US"
): Promise<IndustryBenchmark | null> {
  return withPgClient(async client => {
    const result = await client.query(
      `SELECT industry, geo, platform, metric_type as "metricType",
              p25, p50, p75, p90, sample_size as "sampleSize"
       FROM industry_benchmarks_by_platform
       WHERE industry = $1 AND platform = $2 AND metric_type = 'cpa' AND geo = $3
       LIMIT 1`,
      [industry, platform, geo]
    );

    return (result.rows[0] as IndustryBenchmark) || null;
  });
}

/**
 * Platform-specific guidance heuristics
 *
 * Contains expert knowledge about platform strengths and weaknesses
 * for different industries and use cases.
 */
const platformHeuristics: Record<
  Platform,
  {
    strengths: string[];
    weaknesses: string[];
    bestFor: Industry[];
    cautionFor: Industry[];
    minimumBudgetAdvice: string;
    dataPointAdvice: string;
  }
> = {
  google_ads: {
    strengths: ["High intent searches", "Local targeting", "Shopping ads"],
    weaknesses: ["Higher CPCs in competitive verticals", "Complex setup"],
    bestFor: [
      "home_services",
      "healthcare",
      "professional_services",
      "ecommerce",
    ],
    cautionFor: [],
    minimumBudgetAdvice: "Recommend $50+/day to gather meaningful data",
    dataPointAdvice: "Need 2+ weeks of consistent spend for reliable patterns",
  },
  meta_ads: {
    strengths: ["Visual storytelling", "Audience targeting", "Retargeting"],
    weaknesses: ["Lower intent than search", "iOS privacy impacts"],
    bestFor: ["ecommerce", "real_estate", "retail"],
    cautionFor: ["b2b_saas"],
    minimumBudgetAdvice: "Recommend $30+/day for adequate reach",
    dataPointAdvice: "Allow 1-2 weeks for learning phase before evaluating",
  },
  linkedin_ads: {
    strengths: ["B2B targeting", "Professional audiences", "High-value leads"],
    weaknesses: ["High CPCs", "Limited scale", "Lower engagement rates"],
    bestFor: ["b2b_saas", "professional_services", "finance"],
    cautionFor: ["ecommerce", "home_services", "retail"],
    minimumBudgetAdvice: "Recommend $100+/day due to higher CPCs",
    dataPointAdvice:
      "B2B cycles are longer; allow 4+ weeks for conversion data",
  },
  tiktok_ads: {
    strengths: ["Young demographics", "Viral potential", "Low CPMs"],
    weaknesses: ["Brand safety concerns", "Older demo reach limited"],
    bestFor: ["ecommerce", "retail"],
    cautionFor: ["b2b_saas", "healthcare", "professional_services"],
    minimumBudgetAdvice: "Recommend $50+/day for ad group optimization",
    dataPointAdvice:
      "Fast learner; 1 week often sufficient for initial patterns",
  },
  microsoft_ads: {
    strengths: ["Older demographics", "Lower CPCs", "B2B audience"],
    weaknesses: ["Lower volume than Google", "Limited creative options"],
    bestFor: ["b2b_saas", "professional_services", "finance"],
    cautionFor: ["ecommerce"],
    minimumBudgetAdvice: "Recommend $30+/day; can start lower than Google",
    dataPointAdvice: "Similar to Google; 2+ weeks for meaningful data",
  },
  amazon_ads: {
    strengths: [
      "High purchase intent",
      "Product visibility",
      "Brand protection",
    ],
    weaknesses: ["Limited to Amazon ecosystem", "Competitive bidding"],
    bestFor: ["ecommerce", "retail"],
    cautionFor: ["b2b_saas", "professional_services", "healthcare"],
    minimumBudgetAdvice: "Recommend $25+/day per campaign",
    dataPointAdvice: "High intent means faster signals; 1-2 weeks often enough",
  },
  pinterest_ads: {
    strengths: [
      "Visual discovery",
      "High-intent users",
      "Long content lifespan",
    ],
    weaknesses: ["Smaller audience", "Limited B2B application"],
    bestFor: ["ecommerce", "home_services", "retail"],
    cautionFor: ["b2b_saas", "professional_services"],
    minimumBudgetAdvice: "Recommend $20+/day for adequate impressions",
    dataPointAdvice: "Slower engagement cycles; allow 3+ weeks for patterns",
  },
  snapchat_ads: {
    strengths: ["Young demographics", "AR features", "Local targeting"],
    weaknesses: ["Limited older demo reach", "Lower conversion rates"],
    bestFor: ["retail", "ecommerce"],
    cautionFor: ["b2b_saas", "professional_services", "healthcare"],
    minimumBudgetAdvice: "Recommend $30+/day for optimization",
    dataPointAdvice: "Fast platform; 1-2 weeks usually sufficient",
  },
  reddit_ads: {
    strengths: ["Engaged communities", "Niche targeting", "Low CPMs"],
    weaknesses: ["Ad-resistant audience", "Limited scale"],
    bestFor: ["b2b_saas", "finance", "education"],
    cautionFor: ["home_services"],
    minimumBudgetAdvice: "Recommend $25+/day for community targeting",
    dataPointAdvice: "Community engagement varies; allow 2-3 weeks",
  },
};

/**
 * Generate guidance message based on platform and industry fit
 */
function generateGuidanceMessage(
  platform: Platform,
  industry: Industry,
  dataPoints: number,
  benchmark: IndustryBenchmark | null
): string {
  const heuristics = platformHeuristics[platform];
  const platformName = platform.replace("_ads", "").replace("_", " ");
  const displayName =
    platformName.charAt(0).toUpperCase() + platformName.slice(1);

  // Check if this is a good fit for the industry
  const isGoodFit = heuristics.bestFor.includes(industry);
  const isCautionFit = heuristics.cautionFor.includes(industry);

  let message = "";

  if (dataPoints < MIN_GUIDANCE_DATA_POINTS) {
    // Very limited data
    message = `${displayName} has insufficient data (${dataPoints} days). `;
    if (isCautionFit) {
      message += `Industry data suggests ${displayName} may underperform for ${industry.replace("_", " ")}. `;
    } else if (isGoodFit) {
      message += `Industry data suggests ${displayName} typically performs well for ${industry.replace("_", " ")}. `;
    }
    message += heuristics.minimumBudgetAdvice;
  } else if (dataPoints < MIN_DATA_POINTS) {
    // Some data but not enough for reliable forecasting
    message = `${displayName} has ${dataPoints} days of data. `;

    if (benchmark) {
      message += `Industry median CPA is $${benchmark.p50.toFixed(0)}. `;
    }

    if (isCautionFit) {
      message += `Caution: ${displayName} typically underperforms for ${industry.replace("_", " ")}. `;
      message += `Consider: ${heuristics.strengths.slice(0, 2).join(", ")} if applicable.`;
    } else if (isGoodFit) {
      message += `${displayName} is a strong platform for ${industry.replace("_", " ")}. `;
      message += heuristics.dataPointAdvice;
    } else {
      message += heuristics.dataPointAdvice;
    }
  } else {
    // Adequate data points but maybe low conversions
    message = `${displayName} has sufficient data for basic analysis. `;
    if (benchmark) {
      message += `Industry median CPA: $${benchmark.p50.toFixed(0)}. `;
    }
    message +=
      "Continue collecting conversion data for more accurate forecasts.";
  }

  return message;
}

/**
 * Get suitability guidance for a platform
 *
 * Main function that provides guidance when data is insufficient.
 * Returns industry-based recommendations and platform-specific advice.
 */
export async function getSuitabilityGuidance(
  input: AdvisorInput
): Promise<SuitabilityGuidance> {
  const { platform, industry, dataPoints, conversionVolume } = input;

  // Determine confidence based on data availability
  let confidence: number;
  let source: "industry" | "category" | "default";

  if (dataPoints < MIN_GUIDANCE_DATA_POINTS) {
    confidence = 0.3;
    source = "default";
  } else if (
    dataPoints < MIN_DATA_POINTS ||
    conversionVolume < MIN_CONVERSION_VOLUME
  ) {
    confidence = 0.45;
    source = "industry";
  } else {
    confidence = 0.6;
    source = "category";
  }

  // Get industry benchmark for context
  const benchmark = await getIndustryBenchmark(industry, platform);

  // Generate guidance message
  const guidance = generateGuidanceMessage(
    platform,
    industry,
    dataPoints,
    benchmark
  );

  // Generate suggested action
  const suggestedAction = generateSuggestedAction(
    platform,
    industry,
    dataPoints,
    conversionVolume
  );

  return {
    platform,
    guidance,
    confidence,
    source,
    suggestedAction,
  };
}

/**
 * Generate actionable suggestion based on current state
 */
function generateSuggestedAction(
  platform: Platform,
  industry: Industry,
  dataPoints: number,
  conversionVolume: number
): string | undefined {
  const heuristics = platformHeuristics[platform];
  const isCautionFit = heuristics.cautionFor.includes(industry);

  if (dataPoints < MIN_GUIDANCE_DATA_POINTS) {
    return `Run ${platform.replace("_ads", "")} campaigns for at least 7 more days before evaluating.`;
  }

  if (dataPoints < MIN_DATA_POINTS) {
    if (isCautionFit) {
      return `Consider reallocating budget to platforms better suited for ${industry.replace("_", " ")}.`;
    }
    return `Continue running campaigns to reach 30+ days of data for reliable forecasts.`;
  }

  if (conversionVolume < MIN_CONVERSION_VOLUME) {
    return "Increase budget or expand targeting to generate more conversion data.";
  }

  return undefined;
}

/**
 * Get all guidance for connected platforms
 *
 * Batch function to get guidance for multiple platforms at once.
 */
export async function getAllPlatformGuidance(
  orgId: string,
  industry: Industry,
  platforms: Platform[]
): Promise<Map<Platform, SuitabilityGuidance>> {
  const results = new Map<Platform, SuitabilityGuidance>();

  // Get data sufficiency for each platform in parallel
  const sufficiencyChecks = await Promise.all(
    platforms.map(async platform => {
      const stats = await getPlatformDataStats(orgId, platform);
      return { platform, ...stats };
    })
  );

  // Generate guidance for each platform
  for (const { platform, dataPoints, conversionVolume } of sufficiencyChecks) {
    const guidance = await getSuitabilityGuidance({
      orgId,
      platform,
      industry,
      dataPoints,
      conversionVolume,
    });
    results.set(platform, guidance);
  }

  return results;
}

/**
 * Get data statistics for a platform
 */
async function getPlatformDataStats(
  orgId: string,
  platform: Platform
): Promise<{ dataPoints: number; conversionVolume: number }> {
  return withPgClient(async client => {
    const result = await client.query(
      `SELECT
         COUNT(DISTINCT date) as data_points,
         COALESCE(SUM(CASE WHEN metric_type = 'conversions' THEN metric_value ELSE 0 END), 0) as conversion_volume
       FROM normalized_metrics_unified
       WHERE org_id = $1
         AND (channel = $2 OR platform = $2)
         AND date >= CURRENT_DATE - INTERVAL '90 days'`,
      [orgId, platform]
    );

    return {
      dataPoints: Number(result.rows[0]?.data_points) || 0,
      conversionVolume: Number(result.rows[0]?.conversion_volume) || 0,
    };
  });
}

/**
 * Check if platform is recommended for industry
 */
export function isPlatformRecommendedForIndustry(
  platform: Platform,
  industry: Industry
): { recommended: boolean; reason: string } {
  const heuristics = platformHeuristics[platform];

  if (heuristics.bestFor.includes(industry)) {
    return {
      recommended: true,
      reason: `${platform.replace("_ads", "")} is a top-performing platform for ${industry.replace("_", " ")}.`,
    };
  }

  if (heuristics.cautionFor.includes(industry)) {
    return {
      recommended: false,
      reason: `${platform.replace("_ads", "")} typically underperforms for ${industry.replace("_", " ")}. Consider alternatives.`,
    };
  }

  return {
    recommended: true,
    reason: `${platform.replace("_ads", "")} can work for ${industry.replace("_", " ")} with proper targeting.`,
  };
}

/**
 * Get recommended platforms for an industry
 */
export function getRecommendedPlatformsForIndustry(
  industry: Industry
): Platform[] {
  const recommended: Platform[] = [];

  for (const [platform, heuristics] of Object.entries(platformHeuristics)) {
    if (heuristics.bestFor.includes(industry)) {
      recommended.push(platform as Platform);
    }
  }

  return recommended;
}

/**
 * Get platforms to avoid for an industry
 */
export function getPlatformsToAvoidForIndustry(industry: Industry): Platform[] {
  const toAvoid: Platform[] = [];

  for (const [platform, heuristics] of Object.entries(platformHeuristics)) {
    if (heuristics.cautionFor.includes(industry)) {
      toAvoid.push(platform as Platform);
    }
  }

  return toAvoid;
}
