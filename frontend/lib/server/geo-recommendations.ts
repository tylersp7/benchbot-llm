/**
 * Geographic Recommendations Engine
 *
 * Generates dynamic, data-driven recommendations for geographic regions
 * based on performance metrics, trends, and industry benchmarks.
 */

export type GeoLevel = "national" | "state" | "county" | "zip";

export interface GeoMetric {
  geoCode: string;
  geoName: string;
  geoType: GeoLevel;
  spend: number;
  clicks: number;
  conversions: number;
  roi?: number;
  conversionRate?: number;
  dataPoints?: number;
  trend?: "up" | "down" | "flat";
  trendPercent?: number;
}

export interface GeoRecommendation {
  type: "increase" | "decrease" | "test" | "monitor" | "optimize" | "expand";
  action: string;
  reason: string;
  confidence: "high" | "medium" | "low";
  impact?: "high" | "medium" | "low";
  budgetSuggestion?: string;
}

export interface RegionRecommendation {
  geoCode: string;
  geoName: string;
  status: "top" | "growing" | "stable" | "declining" | "underperforming";
  recommendations: GeoRecommendation[];
  keyInsight: string;
}

/**
 * Calculate percentile rank of a region among all regions
 */
function calculatePercentile(
  region: GeoMetric,
  allRegions: GeoMetric[],
  metric: "conversions" | "roi" | "conversionRate" = "conversions"
): number {
  const value = region[metric] ?? 0;
  const sorted = allRegions
    .map(r => r[metric] ?? 0)
    .filter(v => typeof v === "number")
    .sort((a, b) => a - b);

  if (sorted.length === 0) return 50;

  const rank = sorted.filter(v => v < value).length;
  return Math.round((rank / sorted.length) * 100);
}

/**
 * Determine region status based on metrics and trends
 */
function determineRegionStatus(
  region: GeoMetric,
  allRegions: GeoMetric[]
): RegionRecommendation["status"] {
  const roiPercentile = calculatePercentile(region, allRegions, "roi");
  const convPercentile = calculatePercentile(region, allRegions, "conversions");

  // Top performer: top 20% in both ROI and conversions
  if (roiPercentile >= 80 && convPercentile >= 80) {
    return "top";
  }

  // Growing: good trend
  if (region.trend === "up" && (region.trendPercent ?? 0) > 5) {
    return "growing";
  }

  // Declining: bad trend
  if (region.trend === "down" && (region.trendPercent ?? 0) > 10) {
    return "declining";
  }

  // Underperforming: bottom 25% in ROI
  if (roiPercentile <= 25 || (region.roi ?? 0) < 1) {
    return "underperforming";
  }

  return "stable";
}

/**
 * Generate recommendations for a top-performing region
 */
function generateTopPerformerRecommendations(
  region: GeoMetric,
  percentile: number
): GeoRecommendation[] {
  const recommendations: GeoRecommendation[] = [];

  // Budget increase recommendation
  const increasePercent = percentile >= 90 ? 20 : 15;
  recommendations.push({
    type: "increase",
    action: `Increase ${region.geoName} budget by ${increasePercent}%`,
    reason: `This region outperforms ${percentile}% of your other regions`,
    confidence: percentile >= 90 ? "high" : "medium",
    impact: "high",
    budgetSuggestion: `+${increasePercent}%`,
  });

  // If very high performer, suggest expansion
  if (percentile >= 90 && region.dataPoints && region.dataPoints > 20) {
    recommendations.push({
      type: "expand",
      action: `Look for similar demographics in nearby regions`,
      reason: `Strong performance with sufficient data suggests scalable audience`,
      confidence: "medium",
      impact: "medium",
    });
  }

  return recommendations;
}

/**
 * Generate recommendations for an underperforming region
 */
function generateUnderperformerRecommendations(
  region: GeoMetric,
  percentile: number
): GeoRecommendation[] {
  const recommendations: GeoRecommendation[] = [];

  // Low data points = need more testing
  if (!region.dataPoints || region.dataPoints < 10) {
    recommendations.push({
      type: "test",
      action: `Run targeted tests in ${region.geoName} with new creatives`,
      reason: `Limited data (${region.dataPoints || 0} points) - need more signals before cutting`,
      confidence: "medium",
      impact: "medium",
    });
  } else if ((region.roi ?? 0) < 0.5) {
    // Very low ROI with enough data = consider cutting
    recommendations.push({
      type: "decrease",
      action: `Reduce or pause spend in ${region.geoName}`,
      reason: `ROI of ${(region.roi ?? 0).toFixed(1)}x is significantly below breakeven`,
      confidence: "high",
      impact: "high",
      budgetSuggestion: "-50% or pause",
    });
  } else {
    // Moderate underperformance
    recommendations.push({
      type: "optimize",
      action: `Review targeting and creatives in ${region.geoName}`,
      reason: `Conversion rate (${(region.conversionRate ?? 0).toFixed(1)}%) is below average`,
      confidence: "medium",
      impact: "medium",
    });
  }

  return recommendations;
}

/**
 * Generate recommendations for a growing region
 */
function generateGrowingRegionRecommendations(
  region: GeoMetric
): GeoRecommendation[] {
  return [
    {
      type: "increase",
      action: `Capitalize on growth in ${region.geoName}`,
      reason: `Region is trending up ${region.trendPercent}% - momentum opportunity`,
      confidence: "medium",
      impact: "high",
      budgetSuggestion: "+10-15%",
    },
    {
      type: "monitor",
      action: `Watch ${region.geoName} closely over next 2 weeks`,
      reason: `Verify growth trend is sustainable before major investment`,
      confidence: "high",
      impact: "low",
    },
  ];
}

/**
 * Generate recommendations for a declining region
 */
function generateDecliningRegionRecommendations(
  region: GeoMetric
): GeoRecommendation[] {
  return [
    {
      type: "optimize",
      action: `Investigate decline in ${region.geoName}`,
      reason: `Region is down ${region.trendPercent}% - check for competitive changes or market shifts`,
      confidence: "medium",
      impact: "high",
    },
    {
      type: "test",
      action: `A/B test new messaging in ${region.geoName}`,
      reason: `Current approach may be fatiguing - refresh creative assets`,
      confidence: "medium",
      impact: "medium",
    },
  ];
}

/**
 * Generate a key insight summary for a region
 */
function generateKeyInsight(
  region: GeoMetric,
  status: RegionRecommendation["status"],
  percentile: number
): string {
  switch (status) {
    case "top":
      return `🏆 Top ${100 - percentile}% performer with ${(region.roi ?? 0).toFixed(1)}x ROI`;
    case "growing":
      return `📈 Trending up ${region.trendPercent}% with strong momentum`;
    case "declining":
      return `📉 Declining ${region.trendPercent}% - needs attention`;
    case "underperforming":
      return `⚠️ Below breakeven at ${(region.roi ?? 0).toFixed(1)}x ROI`;
    default:
      return `📊 Stable performance at ${(region.roi ?? 0).toFixed(1)}x ROI`;
  }
}

/**
 * Generate comprehensive recommendations for a single region
 */
export function generateGeoRecommendation(
  region: GeoMetric,
  allRegions: GeoMetric[],
  industry?: string
): RegionRecommendation {
  const status = determineRegionStatus(region, allRegions);
  const percentile = calculatePercentile(region, allRegions, "roi");

  let recommendations: GeoRecommendation[] = [];

  switch (status) {
    case "top":
      recommendations = generateTopPerformerRecommendations(region, percentile);
      break;
    case "underperforming":
      recommendations = generateUnderperformerRecommendations(
        region,
        percentile
      );
      break;
    case "growing":
      recommendations = generateGrowingRegionRecommendations(region);
      break;
    case "declining":
      recommendations = generateDecliningRegionRecommendations(region);
      break;
    default:
      recommendations = [
        {
          type: "monitor",
          action: `Maintain current approach in ${region.geoName}`,
          reason: "Performance is stable and within expected range",
          confidence: "high",
          impact: "low",
        },
      ];
  }

  return {
    geoCode: region.geoCode,
    geoName: region.geoName,
    status,
    recommendations,
    keyInsight: generateKeyInsight(region, status, percentile),
  };
}

/**
 * Generate recommendations for all regions, sorted by priority
 */
export function generateAllGeoRecommendations(
  regions: GeoMetric[],
  industry?: string,
  limit: number = 5
): RegionRecommendation[] {
  if (regions.length === 0) return [];

  const recommendations = regions.map(region =>
    generateGeoRecommendation(region, regions, industry)
  );

  // Sort by priority: top performers first, then declining, then underperforming
  const priorityOrder: Record<RegionRecommendation["status"], number> = {
    top: 1,
    growing: 2,
    declining: 3,
    underperforming: 4,
    stable: 5,
  };

  return recommendations
    .sort((a, b) => priorityOrder[a.status] - priorityOrder[b.status])
    .slice(0, limit);
}

/**
 * Get a simple recommendation card for Essentials mode
 */
export function getEssentialsGeoRecommendation(
  topRegion: GeoMetric | null,
  bottomRegion: GeoMetric | null,
  allRegions: GeoMetric[]
): { top: RegionRecommendation | null; bottom: RegionRecommendation | null } {
  return {
    top: topRegion ? generateGeoRecommendation(topRegion, allRegions) : null,
    bottom: bottomRegion
      ? generateGeoRecommendation(bottomRegion, allRegions)
      : null,
  };
}

// ============================================================================
// External Signal Integration (Enhancement #4)
// ============================================================================

import type { ExternalSignal } from "../external/types";
import {
  matchSignalsToRegion,
  synthesizeEconomicContext,
  correlatePerfWithMacro,
  type GeoEconomicSignal,
  type EconomicContext,
  type MacroCorrelation,
} from "./geo-signal-enrichment";

/**
 * Enriched region recommendation with economic context
 */
export interface EnrichedRegionRecommendation extends RegionRecommendation {
  economicContext?: EconomicContext;
  macroCorrelation?: MacroCorrelation;
  economicSignals?: GeoEconomicSignal[];
}

/**
 * Convert internal GeoMetric to enrichment-compatible format
 */
function toEnrichmentMetric(metric: GeoMetric): {
  geo_code: string;
  geo_level: GeoLevel;
  name: string;
  value: number;
  percentile: number;
} {
  return {
    geo_code: metric.geoCode,
    geo_level: metric.geoType,
    name: metric.geoName,
    value: metric.roi ?? 0,
    percentile: 50, // Will be calculated by enrichment
  };
}

/**
 * Determine performance trend from region status
 */
function statusToTrend(
  status: RegionRecommendation["status"]
): "up" | "stable" | "down" {
  switch (status) {
    case "top":
    case "growing":
      return "up";
    case "declining":
    case "underperforming":
      return "down";
    default:
      return "stable";
  }
}

/**
 * Enrich a region recommendation with external economic signals
 */
export function enrichRegionRecommendation(
  recommendation: RegionRecommendation,
  region: GeoMetric,
  externalSignals: ExternalSignal[]
): EnrichedRegionRecommendation {
  // Match signals to this region
  const matchedSignals = matchSignalsToRegion(
    externalSignals,
    region.geoCode,
    region.geoType
  );

  // If no signals matched, return original recommendation
  if (matchedSignals.length === 0) {
    return recommendation;
  }

  // Synthesize economic context
  const economicContext = synthesizeEconomicContext(matchedSignals);

  // Correlate with performance trend
  const perfTrend = statusToTrend(recommendation.status);
  const macroCorrelation = correlatePerfWithMacro(perfTrend, economicContext);

  // Enhance the key insight with economic context
  let enrichedKeyInsight = recommendation.keyInsight;
  if (macroCorrelation.alignment === "divergent") {
    enrichedKeyInsight = `${recommendation.keyInsight} — ${macroCorrelation.interpretation}`;
  }

  // Potentially add macro-aware recommendation
  const enrichedRecommendations = [...recommendation.recommendations];
  if (
    economicContext.overall !== "moderate" &&
    economicContext.implications.length > 0
  ) {
    enrichedRecommendations.push({
      type: "monitor",
      action: economicContext.implications[0],
      reason: economicContext.summary,
      confidence: "medium",
      impact: "medium",
    });
  }

  return {
    ...recommendation,
    keyInsight: enrichedKeyInsight,
    recommendations: enrichedRecommendations,
    economicContext,
    macroCorrelation,
    economicSignals: matchedSignals,
  };
}

/**
 * Generate enriched recommendations for all regions with external signals
 */
export function generateEnrichedGeoRecommendations(
  regions: GeoMetric[],
  externalSignals: ExternalSignal[],
  industry?: string,
  limit: number = 5
): EnrichedRegionRecommendation[] {
  const recommendations = generateAllGeoRecommendations(
    regions,
    industry,
    limit
  );

  // Enrich each recommendation with external signals
  return recommendations.map((rec, _idx) => {
    const region = regions.find(r => r.geoCode === rec.geoCode);
    if (!region) return rec;
    return enrichRegionRecommendation(rec, region, externalSignals);
  });
}

/**
 * Get economic summary across all regions
 */
export function getRegionalEconomicSummary(
  regions: GeoMetric[],
  externalSignals: ExternalSignal[]
): {
  regionsWithSignals: number;
  totalRegions: number;
  dominantTrend: "improving" | "stable" | "declining";
  keyInsight: string;
} {
  let improvingCount = 0;
  let decliningCount = 0;
  let regionsWithSignals = 0;

  for (const region of regions) {
    const signals = matchSignalsToRegion(
      externalSignals,
      region.geoCode,
      region.geoType
    );

    if (signals.length > 0) {
      regionsWithSignals++;
      const context = synthesizeEconomicContext(signals);
      if (context.overall === "strong") improvingCount++;
      if (context.overall === "weak") decliningCount++;
    }
  }

  const dominantTrend: "improving" | "stable" | "declining" =
    improvingCount > decliningCount
      ? "improving"
      : decliningCount > improvingCount
        ? "declining"
        : "stable";

  let keyInsight: string;
  if (regionsWithSignals === 0) {
    keyInsight = "No economic data available for your regions.";
  } else if (dominantTrend === "improving") {
    keyInsight = `Economy strengthening in ${improvingCount} of ${regionsWithSignals} regions — good time to scale.`;
  } else if (dominantTrend === "declining") {
    keyInsight = `Economy weakening in ${decliningCount} of ${regionsWithSignals} regions — focus on efficiency.`;
  } else {
    keyInsight = "Economic conditions stable across most regions.";
  }

  return {
    regionsWithSignals,
    totalRegions: regions.length,
    dominantTrend,
    keyInsight,
  };
}
