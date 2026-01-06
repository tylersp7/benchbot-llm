/**
 * API endpoint for platform forecast recommendations
 *
 * GET /api/forecast/recommendations
 *
 * Returns ranked platform recommendations with forecasts, confidence scores,
 * and industry benchmark comparisons. Handles both sufficient and insufficient
 * data scenarios with appropriate guidance.
 *
 * @see specs/FunnelLift_Forecasting_Recommendation_Enhancements_FLA_Spec.md
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { getAuth } from "@clerk/nextjs/server";
import { getPoolStats, withPgClient } from "@/lib/server/db";
import {
  cacheGetOrCompute,
  checkRateLimit,
  sendRateLimitResponse,
  setRateLimitHeaders,
} from "@/lib/redis";
import {
  runMultiMetricPlatformForecast,
  batchCheckPlatformDataSufficiency,
} from "@/lib/server/platform-forecaster";
import {
  comparePlatforms,
  getLatestRanking,
} from "@/lib/server/platform-comparator";
import { getSuitabilityGuidance } from "@/lib/server/suitability-advisor";
import {
  generateForecastAwareRecommendations,
  generateRecommendationSummary,
} from "@/lib/server/forecast-aware-recommendations";
import type {
  Platform,
  Industry,
  ForecastRecommendationsResponse,
  PlatformForecastOutput,
  PlatformScore,
  PlatformFlag,
} from "@/types/platform-forecast";

interface ApiResponse {
  success: boolean;
  data?: ForecastRecommendationsResponse;
  error?: string;
  cached?: boolean;
}

// Cache duration: 1 hour
const CACHE_DURATION_MS = 60 * 60 * 1000;

/**
 * Get connected platforms for an organization
 */
async function getConnectedPlatforms(orgId: string): Promise<Platform[]> {
  return withPgClient(async client => {
    const result = await client.query(
      `SELECT DISTINCT p.name as platform
       FROM org_provider_connections opc
       JOIN providers p ON opc.provider_id = p.id
       WHERE opc.org_id = $1
         AND opc.status = 'active'
         AND p.category = 'ads'`,
      [orgId]
    );

    // Map provider names to Platform type
    const platformMap: Record<string, Platform> = {
      "Google Ads": "google_ads",
      "Meta Ads": "meta_ads",
      "LinkedIn Ads": "linkedin_ads",
      "TikTok Ads": "tiktok_ads",
      "Microsoft Ads": "microsoft_ads",
      "Amazon Ads": "amazon_ads",
      "Pinterest Ads": "pinterest_ads",
      "Snapchat Ads": "snapchat_ads",
      "Reddit Ads": "reddit_ads",
    };

    return result.rows
      .map((row: { platform: string }) => platformMap[row.platform])
      .filter((p): p is Platform => p !== undefined);
  });
}

/**
 * Get organization industry from onboarding answers
 */
async function getOrgIndustry(orgId: string): Promise<Industry | null> {
  return withPgClient(async client => {
    const result = await client.query(
      `SELECT industry FROM user_onboarding_answers
       WHERE org_id = $1
       ORDER BY created_at DESC
       LIMIT 1`,
      [orgId]
    );

    const industry = result.rows[0]?.industry;
    if (!industry) return null;

    // Map common industry values to our enum
    const industryMap: Record<string, Industry> = {
      ecommerce: "ecommerce",
      "e-commerce": "ecommerce",
      b2b_saas: "b2b_saas",
      saas: "b2b_saas",
      real_estate: "real_estate",
      healthcare: "healthcare",
      professional_services: "professional_services",
      home_services: "home_services",
      finance: "finance",
      education: "education",
      travel: "travel",
      automotive: "automotive",
      retail: "retail",
    };

    return industryMap[industry.toLowerCase()] || "other";
  });
}

/**
 * Check if we have a recent cached ranking
 */
async function getCachedRanking(
  orgId: string
): Promise<PlatformScore[] | null> {
  const latest = await getLatestRanking(orgId);
  if (!latest) return null;

  const issuedAt = new Date(latest.issued_at).getTime();
  const now = Date.now();

  if (now - issuedAt < CACHE_DURATION_MS) {
    return latest.rankings_json;
  }

  return null;
}

/**
 * Compute recommendations (extracted for caching)
 */
async function computeRecommendations(
  orgId: string,
  query: NextApiRequest["query"]
): Promise<ForecastRecommendationsResponse> {
  const {
    date_range_start,
    date_range_end,
    industry_tag,
    geo,
    platforms: platformsParam,
  } = query;

  const hasFilters =
    Boolean(date_range_start) ||
    Boolean(date_range_end) ||
    Boolean(industry_tag) ||
    Boolean(geo) ||
    Boolean(platformsParam);

  // Check for cached ranking in DB only when default inputs are used
  if (!hasFilters) {
    const cached = await getCachedRanking(orgId);
    if (cached) {
      return {
        platforms: cached.map(p => ({
          name: p.platform,
          score: p.score,
          forecast: p.forecast,
          confidence: p.confidence,
          industry_delta: p.industryDelta,
          reason: p.reason,
          flags: p.flags,
        })),
        methodology: "weighted_performance",
        generated_at: new Date().toISOString(),
      };
    }
  }

  // Get connected platforms (or use specified filter)
  let platforms: Platform[];
  if (platformsParam) {
    const specified = Array.isArray(platformsParam)
      ? platformsParam
      : platformsParam.split(",");
    platforms = specified.filter((p): p is Platform =>
      [
        "google_ads",
        "meta_ads",
        "linkedin_ads",
        "tiktok_ads",
        "microsoft_ads",
        "amazon_ads",
        "pinterest_ads",
        "snapchat_ads",
        "reddit_ads",
      ].includes(p)
    );
  } else {
    platforms = await getConnectedPlatforms(orgId);
  }

  if (platforms.length === 0) {
    return {
      platforms: [],
      methodology: "no_platforms_connected",
      generated_at: new Date().toISOString(),
    };
  }

  // Get industry (from query or onboarding)
  let industry: Industry = "other";
  if (industry_tag && typeof industry_tag === "string") {
    industry = industry_tag as Industry;
  } else {
    const onboardingIndustry = await getOrgIndustry(orgId);
    if (onboardingIndustry) {
      industry = onboardingIndustry;
    }
  }

  // Check data sufficiency for all platforms in a single batch query
  const sufficiencyMap = await batchCheckPlatformDataSufficiency(
    orgId,
    platforms
  );
  const sufficiencyResults = platforms.map(platform => ({
    platform,
    ...(sufficiencyMap.get(platform) || {
      sufficient: false,
      dataPoints: 0,
      conversionVolume: 0,
      status: "insufficient_data" as const,
    }),
  }));

  // Run forecasts for platforms with sufficient data
  const forecasts: PlatformForecastOutput[] = [];
  const guidanceResults: Array<{
    platform: Platform;
    guidance: string;
    confidence: number;
  }> = [];

  for (const {
    platform,
    sufficient,
    dataPoints,
    conversionVolume,
    status,
  } of sufficiencyResults) {
    if (sufficient || status === "industry_only") {
      // Run forecast for this platform
      try {
        const forecast = await runMultiMetricPlatformForecast(
          orgId,
          platform,
          30, // 30-day horizon
          "pro",
          industry,
          typeof geo === "string" ? geo : "US"
        );
        forecasts.push(forecast);
      } catch (error) {
        console.warn(
          `[recommendations] Failed to forecast ${platform}:`,
          error
        );
        // Get guidance instead
        const guidance = await getSuitabilityGuidance({
          orgId,
          platform,
          industry,
          dataPoints,
          conversionVolume,
        });
        guidanceResults.push({
          platform,
          guidance: guidance.guidance,
          confidence: guidance.confidence,
        });
      }
    } else {
      // Get suitability guidance for insufficient data platforms
      const guidance = await getSuitabilityGuidance({
        orgId,
        platform,
        industry,
        dataPoints,
        conversionVolume,
      });
      guidanceResults.push({
        platform,
        guidance: guidance.guidance,
        confidence: guidance.confidence,
      });
    }
  }

  // Compare platforms that have forecasts
  let rankings: PlatformScore[] = [];
  if (forecasts.length > 0) {
    rankings = await comparePlatforms({
      orgId,
      platformForecasts: forecasts,
      industry,
      geo: typeof geo === "string" ? geo : "US",
    });
  }

  // Add guidance-only platforms with low scores
  for (const { platform, guidance, confidence } of guidanceResults) {
    rankings.push({
      platform,
      score: 0.1 * confidence,
      rank: rankings.length + 1,
      reason: guidance,
      forecast: { conversions: 0, roas: 0, spend: 0 },
      confidence,
      industryDelta: "N/A",
      flags: ["insufficient_data"],
    });
  }

  // Re-sort and re-rank after adding guidance platforms
  rankings.sort((a, b) => b.score - a.score);
  rankings.forEach((item, index) => {
    item.rank = index + 1;
  });

  // Generate forecast-aware recommendations
  const forecastAwareRecs = generateForecastAwareRecommendations(
    rankings,
    forecasts
  );
  const summary = generateRecommendationSummary(forecastAwareRecs);

  return {
    platforms: forecastAwareRecs.map((rec, index) => ({
      name: rec.platform,
      score: rec.adjustedScore,
      originalScore: rec.originalScore,
      forecast: rankings.find(r => r.platform === rec.platform)?.forecast ?? {
        conversions: 0,
        roas: 0,
        spend: 0,
      },
      confidence: rec.forecastContext.confidence,
      industry_delta:
        rankings.find(r => r.platform === rec.platform)?.industryDelta ?? "N/A",
      reason: rec.reason,
      flags: rec.flags as PlatformFlag[],
      action: rec.action,
      actionStyle: rec.actionStyle,
      forecastTrend: rec.forecastContext.trend,
      trendMagnitude: rec.forecastContext.trendMagnitude,
      rank: index + 1,
    })),
    methodology: "forecast_aware_weighted_performance",
    generated_at: new Date().toISOString(),
    summary: {
      topAction: summary.topAction
        ? {
            platform: summary.topAction.platform,
            action: summary.topAction.action,
            reason: summary.topAction.reason,
          }
        : null,
      scaleCount: summary.scaleCount,
      optimizeCount: summary.optimizeCount,
      monitorCount: summary.monitorCount,
      reduceCount: summary.reduceCount,
      summaryText: summary.summary,
    },
  };
}

/**
 * Main handler
 */
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<ApiResponse>
) {
  // Only allow GET requests
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({
      success: false,
      error: "Method not allowed",
    });
  }

  try {
    // Verify authentication
    const auth = getAuth(req);
    if (!auth.userId || !auth.orgId) {
      return res.status(401).json({
        success: false,
        error: "Unauthorized",
      });
    }

    const orgId = auth.orgId;

    // Check rate limit (20 req/60s for forecast endpoints)
    const rateLimitResult = await checkRateLimit(
      auth.userId,
      "api/forecast/recommendations"
    );
    setRateLimitHeaders(res, rateLimitResult);
    if (!rateLimitResult.allowed) {
      return sendRateLimitResponse(res, rateLimitResult);
    }

    // Parse query parameters
    const { force_refresh } = req.query;

    // Skip cache on force_refresh
    if (force_refresh === "true") {
      const data = await computeRecommendations(orgId, req.query);
      res.setHeader("X-Cache", "BYPASS");
      return res.status(200).json({ success: true, data });
    }

    // Build cache key params from query
    const cacheParams = {
      dateRangeStart: req.query.date_range_start || "",
      dateRangeEnd: req.query.date_range_end || "",
      industryTag: req.query.industry_tag || "",
      geo: req.query.geo || "",
      platforms: req.query.platforms || "",
    };

    // Use Redis cache for recommendations (900s / 15 min TTL)
    const cacheResult = await cacheGetOrCompute(
      orgId,
      "recommendations",
      cacheParams,
      async () => computeRecommendations(orgId, req.query),
      { ttl: 900 } // 15 minute TTL for recommendations
    );

    // Set cache status header for debugging
    res.setHeader("X-Cache", cacheResult.cached ? "HIT" : "MISS");

    return res.status(200).json({
      success: true,
      cached: cacheResult.cached,
      data: cacheResult.data,
    });
  } catch (error) {
    console.error("[forecast/recommendations] Error:", {
      error,
      pool: getPoolStats(),
    });
    return res.status(500).json({
      success: false,
      error: "Internal server error",
    });
  }
}
