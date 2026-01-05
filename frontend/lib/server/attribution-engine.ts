/**
 * Cross-Platform Attribution Engine
 *
 * Computes attribution across marketing platforms using statistical models.
 * Since we lack individual customer journey data, this uses proportional
 * models based on spend, clicks, and platform-reported conversions.
 *
 * @module lib/server/attribution-engine
 */

import { withPgClient } from "./db";
import type { Platform } from "@/types/platform-forecast";
import type {
  AttributionInput,
  AttributionResult,
  PlatformAttribution,
  AttributionModelName,
  OverlapEstimate,
} from "@/types/attribution";

/**
 * Industry-average overlap coefficients between platform pairs.
 * These represent the estimated percentage of users who see ads on both platforms.
 * Based on industry research and cross-platform measurement studies.
 */
const DEFAULT_OVERLAP_COEFFICIENTS: Record<string, number> = {
  "google_ads:meta_ads": 0.25, // ~25% overlap
  "google_ads:microsoft_ads": 0.15,
  "google_ads:linkedin_ads": 0.1,
  "google_ads:tiktok_ads": 0.2,
  "google_ads:amazon_ads": 0.12,
  "meta_ads:tiktok_ads": 0.3,
  "meta_ads:pinterest_ads": 0.25,
  "meta_ads:snapchat_ads": 0.28,
  "linkedin_ads:microsoft_ads": 0.08,
  "tiktok_ads:snapchat_ads": 0.35,
};

/**
 * Platform metrics from normalized_metrics_unified
 */
interface PlatformMetrics {
  platform: string;
  spend: number;
  clicks: number;
  impressions: number;
  conversions: number;
  revenue: number;
}

/**
 * Get aggregated platform metrics for attribution calculation
 */
async function getPlatformMetrics(
  orgId: string,
  dateRange: { start: string; end: string },
  platforms?: Platform[]
): Promise<Map<string, PlatformMetrics>> {
  return withPgClient(async client => {
    const platformFilter = platforms?.length
      ? `AND channel = ANY($4::text[])`
      : "";

    const params: (string | string[])[] = [
      orgId,
      dateRange.start,
      dateRange.end,
    ];
    if (platforms?.length) {
      params.push(platforms);
    }

    const result = await client.query<{
      platform: string;
      spend: string;
      clicks: string;
      impressions: string;
      conversions: string;
      revenue: string;
    }>(
      `SELECT
        channel as platform,
        COALESCE(SUM(CASE WHEN metric_type = 'spend' THEN metric_value ELSE 0 END), 0) as spend,
        COALESCE(SUM(CASE WHEN metric_type = 'clicks' THEN metric_value ELSE 0 END), 0) as clicks,
        COALESCE(SUM(CASE WHEN metric_type = 'impressions' THEN metric_value ELSE 0 END), 0) as impressions,
        COALESCE(SUM(CASE WHEN metric_type = 'conversions' THEN metric_value ELSE 0 END), 0) as conversions,
        COALESCE(SUM(CASE WHEN metric_type = 'revenue' THEN metric_value ELSE 0 END), 0) as revenue
      FROM normalized_metrics_unified
      WHERE org_id = $1
        AND date >= $2::date
        AND date <= $3::date
        AND channel IS NOT NULL
        AND channel != ''
        ${platformFilter}
      GROUP BY channel
      HAVING SUM(CASE WHEN metric_type = 'spend' THEN metric_value ELSE 0 END) > 0
         OR SUM(CASE WHEN metric_type = 'conversions' THEN metric_value ELSE 0 END) > 0`,
      params
    );

    const metricsMap = new Map<string, PlatformMetrics>();
    for (const row of result.rows) {
      metricsMap.set(row.platform, {
        platform: row.platform,
        spend: Number(row.spend) || 0,
        clicks: Number(row.clicks) || 0,
        impressions: Number(row.impressions) || 0,
        conversions: Number(row.conversions) || 0,
        revenue: Number(row.revenue) || 0,
      });
    }
    return metricsMap;
  });
}

/**
 * Calculate proportional attribution based on spend share
 */
function calculateProportionalSpend(
  metricsMap: Map<string, PlatformMetrics>,
  totalConversions: number,
  totalRevenue: number
): PlatformAttribution[] {
  const totalSpend = Array.from(metricsMap.values()).reduce(
    (sum, p) => sum + p.spend,
    0
  );

  return Array.from(metricsMap.entries()).map(([platform, metrics]) => {
    const spendShare = totalSpend > 0 ? metrics.spend / totalSpend : 0;
    const attributedConversions = totalConversions * spendShare;
    const attributedRevenue = totalRevenue * spendShare;

    return {
      platform,
      attributedConversions,
      attributionShare: spendShare,
      platformReportedConversions: metrics.conversions,
      overlapAdjustment: 0,
      spend: metrics.spend,
      clicks: metrics.clicks,
      impressions: metrics.impressions,
      cpa:
        attributedConversions > 0 ? metrics.spend / attributedConversions : 0,
      roas: metrics.spend > 0 ? attributedRevenue / metrics.spend : 0,
      confidence: 0.6,
      methodologyNotes: "Attribution based on spend share across platforms.",
    };
  });
}

/**
 * Calculate proportional attribution based on click share
 */
function calculateProportionalClicks(
  metricsMap: Map<string, PlatformMetrics>,
  totalConversions: number,
  totalRevenue: number
): PlatformAttribution[] {
  const totalClicks = Array.from(metricsMap.values()).reduce(
    (sum, p) => sum + p.clicks,
    0
  );

  return Array.from(metricsMap.entries()).map(([platform, metrics]) => {
    const clickShare = totalClicks > 0 ? metrics.clicks / totalClicks : 0;
    const attributedConversions = totalConversions * clickShare;
    const attributedRevenue = totalRevenue * clickShare;

    return {
      platform,
      attributedConversions,
      attributionShare: clickShare,
      platformReportedConversions: metrics.conversions,
      overlapAdjustment: 0,
      spend: metrics.spend,
      clicks: metrics.clicks,
      impressions: metrics.impressions,
      cpa:
        attributedConversions > 0 ? metrics.spend / attributedConversions : 0,
      roas: metrics.spend > 0 ? attributedRevenue / metrics.spend : 0,
      confidence: 0.65,
      methodologyNotes: "Attribution based on click share across platforms.",
    };
  });
}

/**
 * Calculate linear attribution (equal share)
 */
function calculateLinear(
  metricsMap: Map<string, PlatformMetrics>,
  totalConversions: number,
  totalRevenue: number
): PlatformAttribution[] {
  const platformCount = metricsMap.size;
  const equalShare = platformCount > 0 ? 1 / platformCount : 0;

  return Array.from(metricsMap.entries()).map(([platform, metrics]) => {
    const attributedConversions = totalConversions * equalShare;
    const attributedRevenue = totalRevenue * equalShare;

    return {
      platform,
      attributedConversions,
      attributionShare: equalShare,
      platformReportedConversions: metrics.conversions,
      overlapAdjustment: 0,
      spend: metrics.spend,
      clicks: metrics.clicks,
      impressions: metrics.impressions,
      cpa:
        attributedConversions > 0 ? metrics.spend / attributedConversions : 0,
      roas: metrics.spend > 0 ? attributedRevenue / metrics.spend : 0,
      confidence: 0.4,
      methodologyNotes: "Equal attribution across all active platforms.",
    };
  });
}

/**
 * Use platform-reported conversions with overlap warning
 */
function calculatePlatformReported(
  metricsMap: Map<string, PlatformMetrics>
): PlatformAttribution[] {
  const totalReported = Array.from(metricsMap.values()).reduce(
    (sum, p) => sum + p.conversions,
    0
  );

  return Array.from(metricsMap.entries()).map(([platform, metrics]) => {
    const share = totalReported > 0 ? metrics.conversions / totalReported : 0;

    return {
      platform,
      attributedConversions: metrics.conversions,
      attributionShare: share,
      platformReportedConversions: metrics.conversions,
      overlapAdjustment: 0,
      spend: metrics.spend,
      clicks: metrics.clicks,
      impressions: metrics.impressions,
      cpa: metrics.conversions > 0 ? metrics.spend / metrics.conversions : 0,
      roas: metrics.spend > 0 ? metrics.revenue / metrics.spend : 0,
      confidence: 0.5,
      methodologyNotes:
        "Platform self-reported conversions. May include overlap.",
    };
  });
}

/**
 * Estimate overlap between platforms using industry averages
 */
function estimateOverlap(platforms: string[]): {
  totalOverlap: number;
  estimates: OverlapEstimate[];
} {
  const estimates: OverlapEstimate[] = [];
  let totalOverlapSum = 0;

  for (let i = 0; i < platforms.length; i++) {
    for (let j = i + 1; j < platforms.length; j++) {
      const key = `${platforms[i]}:${platforms[j]}`;
      const reverseKey = `${platforms[j]}:${platforms[i]}`;
      const coefficient =
        DEFAULT_OVERLAP_COEFFICIENTS[key] ||
        DEFAULT_OVERLAP_COEFFICIENTS[reverseKey] ||
        0.15; // Default 15% overlap

      estimates.push({
        platformA: platforms[i],
        platformB: platforms[j],
        overlapCoefficient: coefficient,
        method: "industry_average",
        confidence: 0.4,
      });
      totalOverlapSum += coefficient;
    }
  }

  // Normalize to 0-1 range based on number of platform pairs
  const pairCount = (platforms.length * (platforms.length - 1)) / 2;
  const normalizedOverlap =
    pairCount > 0 ? Math.min(totalOverlapSum / pairCount, 0.5) : 0;

  return { totalOverlap: normalizedOverlap, estimates };
}

/**
 * Store attribution result in database
 */
async function storeAttributionResult(
  orgId: string,
  model: AttributionModelName,
  dateRange: { start: string; end: string },
  result: Omit<
    AttributionResult,
    "orgId" | "modelName" | "dateRange" | "computedAt"
  >
): Promise<string> {
  return withPgClient(async client => {
    const id = crypto.randomUUID();
    await client.query(
      `INSERT INTO attribution_results (
        id, org_id, model_name, date_range_start, date_range_end,
        total_conversions, total_revenue, platforms_json,
        methodology, confidence_score, warnings
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        id,
        orgId,
        model,
        dateRange.start,
        dateRange.end,
        result.totalConversions,
        result.totalRevenue,
        JSON.stringify(result.platforms),
        result.methodology,
        result.confidenceScore,
        JSON.stringify(result.warnings),
      ]
    );
    return id;
  });
}

/**
 * Main attribution calculation function
 */
export async function calculateAttribution(
  input: AttributionInput
): Promise<AttributionResult> {
  const {
    orgId,
    dateRange,
    model,
    platforms: platformFilter,
    includeOverlapAdjustment = true,
  } = input;

  // Get platform metrics from database
  const metricsMap = await getPlatformMetrics(orgId, dateRange, platformFilter);
  const platforms = Array.from(metricsMap.keys());

  // Handle empty data case
  if (platforms.length === 0) {
    return {
      orgId,
      modelName: model,
      dateRange,
      computedAt: new Date().toISOString(),
      totalConversions: 0,
      totalRevenue: 0,
      platforms: [],
      methodology: model,
      confidenceScore: 0,
      warnings: ["No platform data found for the specified date range."],
    };
  }

  // Calculate totals from platform-reported data
  const totalPlatformConversions = Array.from(metricsMap.values()).reduce(
    (sum, p) => sum + p.conversions,
    0
  );
  const totalRevenue = Array.from(metricsMap.values()).reduce(
    (sum, p) => sum + p.revenue,
    0
  );

  // Estimate cross-platform overlap
  const { totalOverlap, estimates: _overlapEstimates } =
    estimateOverlap(platforms);

  // Adjust for overlap if enabled
  const overlapMultiplier = includeOverlapAdjustment
    ? 1 - totalOverlap * 0.5
    : 1;
  const adjustedConversions = totalPlatformConversions * overlapMultiplier;

  // Calculate attribution based on selected model
  let attributions: PlatformAttribution[];
  let methodology: string;

  switch (model) {
    case "proportional_spend":
      attributions = calculateProportionalSpend(
        metricsMap,
        adjustedConversions,
        totalRevenue
      );
      methodology =
        "Proportional attribution based on spend share. Conversions allocated by each platform's share of total spend.";
      break;

    case "proportional_clicks":
      attributions = calculateProportionalClicks(
        metricsMap,
        adjustedConversions,
        totalRevenue
      );
      methodology =
        "Proportional attribution based on click share. Conversions allocated by each platform's share of total clicks.";
      break;

    case "linear":
      attributions = calculateLinear(
        metricsMap,
        adjustedConversions,
        totalRevenue
      );
      methodology =
        "Linear attribution model. Each platform receives equal credit.";
      break;

    case "platform_reported":
    default:
      attributions = calculatePlatformReported(metricsMap);
      methodology =
        "Platform-reported conversions. Note: May include overlap between platforms.";
      break;
  }

  // Sort by attribution share descending
  attributions.sort((a, b) => b.attributionShare - a.attributionShare);

  // Calculate overall confidence
  const avgConfidence =
    attributions.reduce((sum, a) => sum + a.confidence, 0) /
    attributions.length;

  // Generate warnings
  const warnings: string[] = [];
  if (totalOverlap > 0.2 && model === "platform_reported") {
    warnings.push(
      `Estimated ${(totalOverlap * 100).toFixed(0)}% conversion overlap between platforms.`
    );
  }
  if (platforms.length < 2) {
    warnings.push(
      "Single platform detected. Cross-platform comparison not available."
    );
  }
  if (adjustedConversions < 10) {
    warnings.push("Low conversion volume. Results may be less reliable.");
  }

  // Calculate double-counting info for platform-reported model
  const doubleCounting =
    model === "platform_reported"
      ? {
          estimated: totalPlatformConversions - adjustedConversions,
          percentage: totalOverlap * 100,
          explanation: `Industry averages suggest approximately ${(totalOverlap * 100).toFixed(0)}% of conversions may be counted by multiple platforms.`,
        }
      : undefined;

  // Store result in database
  try {
    await storeAttributionResult(orgId, model, dateRange, {
      totalConversions:
        model === "platform_reported"
          ? totalPlatformConversions
          : adjustedConversions,
      totalRevenue,
      platforms: attributions,
      methodology,
      confidenceScore: avgConfidence,
      warnings,
    });
  } catch (err) {
    console.error("[attribution-engine] Failed to store result:", err);
    // Continue - don't fail the request just because storage failed
  }

  return {
    orgId,
    modelName: model,
    dateRange,
    computedAt: new Date().toISOString(),
    totalConversions:
      model === "platform_reported"
        ? totalPlatformConversions
        : adjustedConversions,
    totalRevenue,
    platforms: attributions,
    methodology,
    confidenceScore: avgConfidence,
    warnings,
    doubleCounting,
  };
}

/**
 * Get recent attribution results from database
 */
export async function getRecentAttributionResults(
  orgId: string,
  model?: AttributionModelName,
  limit = 10
): Promise<AttributionResult[]> {
  return withPgClient(async client => {
    const modelFilter = model ? "AND model_name = $2" : "";
    const params = model ? [orgId, model, limit] : [orgId, limit];

    const result = await client.query<{
      id: string;
      org_id: string;
      model_name: AttributionModelName;
      date_range_start: Date;
      date_range_end: Date;
      computed_at: Date;
      total_conversions: string;
      total_revenue: string;
      platforms_json: string | PlatformAttribution[];
      methodology: string;
      confidence_score: string;
      warnings: string | string[];
    }>(
      `SELECT * FROM attribution_results
       WHERE org_id = $1 ${modelFilter}
       ORDER BY computed_at DESC
       LIMIT $${model ? 3 : 2}`,
      params
    );

    return result.rows.map(row => ({
      orgId: row.org_id,
      modelName: row.model_name,
      dateRange: {
        start: row.date_range_start.toISOString().slice(0, 10),
        end: row.date_range_end.toISOString().slice(0, 10),
      },
      computedAt: row.computed_at.toISOString(),
      totalConversions: Number(row.total_conversions),
      totalRevenue: Number(row.total_revenue),
      platforms:
        typeof row.platforms_json === "string"
          ? JSON.parse(row.platforms_json)
          : row.platforms_json,
      methodology: row.methodology,
      confidenceScore: Number(row.confidence_score),
      warnings:
        typeof row.warnings === "string"
          ? JSON.parse(row.warnings)
          : row.warnings,
    }));
  });
}

/**
 * Get available attribution models with metadata
 */
export function getAttributionModels() {
  return [
    {
      name: "proportional_spend" as const,
      displayName: "Proportional (Spend)",
      description:
        "Allocates conversions based on each platform's share of total spend.",
      confidence: "Medium" as const,
      bestFor: "Understanding ROI across platforms with varying budgets.",
    },
    {
      name: "proportional_clicks" as const,
      displayName: "Proportional (Clicks)",
      description:
        "Allocates conversions based on each platform's share of total clicks.",
      confidence: "Medium-High" as const,
      bestFor: "Engagement-focused analysis.",
    },
    {
      name: "platform_reported" as const,
      displayName: "Platform Reported",
      description: "Uses each platform's self-reported conversions.",
      confidence: "Low-Medium" as const,
      bestFor: "Quick overview with platform-native attribution.",
      warning:
        "Sum of platform conversions may exceed actual total due to cross-platform overlap.",
    },
    {
      name: "linear" as const,
      displayName: "Linear",
      description: "Equal credit to all platforms with activity.",
      confidence: "Low" as const,
      bestFor: "Basic comparison when data is limited.",
    },
  ];
}
