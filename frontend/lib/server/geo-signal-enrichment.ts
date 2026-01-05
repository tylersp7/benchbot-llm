/**
 * Geo-Signal Enrichment
 *
 * Combines geographic performance data with external economic signals
 * (BLS unemployment, Census retail, FRED consumer confidence) to generate
 * contextual recommendations that account for macro-economic factors.
 *
 * @see docs/ENHANCEMENT_ROADMAP.md - Enhancement #4
 */

import type {
  GeoRecommendation,
  GeoMetric,
  GeoLevel,
} from "./geo-recommendations";
import type { ExternalSignal } from "../external/types";

/**
 * Economic signal types we correlate with geo performance
 */
export type EconomicSignalType =
  | "unemployment" // BLS unemployment rate
  | "retail_sales" // Census retail sales index
  | "consumer_confidence" // FRED consumer sentiment
  | "job_growth"; // BLS employment change

/**
 * Enriched geo metric with economic context
 */
export interface EnrichedGeoMetric extends GeoMetric {
  economicSignals: GeoEconomicSignal[];
  economicContext: EconomicContext;
}

/**
 * Economic signal matched to a geographic region
 */
export interface GeoEconomicSignal {
  type: EconomicSignalType;
  value: number;
  trend: "improving" | "stable" | "declining";
  trendMagnitude: number; // percent change
  percentile: number; // relative to national average
  source: string;
  lastUpdated: string;
}

/**
 * Synthesized economic context for a region
 */
export interface EconomicContext {
  overall: "strong" | "moderate" | "weak";
  score: number; // 0-100, higher = stronger economy
  summary: string; // Plain language summary
  implications: string[]; // Marketing implications
}

/**
 * Enriched recommendation with macro context
 */
export interface EnrichedGeoRecommendation extends GeoRecommendation {
  economicContext?: EconomicContext;
  macroCorrelation?: MacroCorrelation;
}

/**
 * Correlation between performance and macro signals
 */
export interface MacroCorrelation {
  performanceTrend: "up" | "stable" | "down";
  economicTrend: "up" | "stable" | "down";
  alignment: "aligned" | "divergent" | "neutral";
  interpretation: string;
  adjustedAction: string;
}

/**
 * State FIPS codes for matching BLS/Census data
 */
const STATE_FIPS: Record<string, string> = {
  AL: "01",
  AK: "02",
  AZ: "04",
  AR: "05",
  CA: "06",
  CO: "08",
  CT: "09",
  DE: "10",
  FL: "12",
  GA: "13",
  HI: "15",
  ID: "16",
  IL: "17",
  IN: "18",
  IA: "19",
  KS: "20",
  KY: "21",
  LA: "22",
  ME: "23",
  MD: "24",
  MA: "25",
  MI: "26",
  MN: "27",
  MS: "28",
  MO: "29",
  MT: "30",
  NE: "31",
  NV: "32",
  NH: "33",
  NJ: "34",
  NM: "35",
  NY: "36",
  NC: "37",
  ND: "38",
  OH: "39",
  OK: "40",
  OR: "41",
  PA: "42",
  RI: "44",
  SC: "45",
  SD: "46",
  TN: "47",
  TX: "48",
  UT: "49",
  VT: "50",
  VA: "51",
  WA: "53",
  WV: "54",
  WI: "55",
  WY: "56",
};

/**
 * Extract state code from geo code
 */
export function extractStateFromGeoCode(
  geoCode: string,
  geoLevel: GeoLevel
): string | null {
  switch (geoLevel) {
    case "state":
      return geoCode.toUpperCase();
    case "county":
      // County codes often include state prefix (e.g., "TX-Harris")
      if (geoCode.includes("-")) {
        return geoCode.split("-")[0].toUpperCase();
      }
      // Or FIPS format (e.g., "48201" where 48 = TX)
      if (geoCode.length === 5) {
        const fips = geoCode.substring(0, 2);
        const state = Object.entries(STATE_FIPS).find(([, f]) => f === fips);
        return state ? state[0] : null;
      }
      return null;
    case "zip":
      // ZIP to state requires lookup table - return null for now
      return null;
    case "national":
      return "US";
    default:
      return null;
  }
}

/**
 * Safely extract numeric value from unknown raw field
 */
function getRawNumber(
  raw: Record<string, unknown> | undefined,
  key: string,
  defaultValue = 0
): number {
  if (!raw) return defaultValue;
  const val = raw[key];
  return typeof val === "number" ? val : defaultValue;
}

/**
 * Safely extract string value from unknown raw field
 */
function getRawString(
  raw: Record<string, unknown> | undefined,
  key: string
): string | null {
  if (!raw) return null;
  const val = raw[key];
  return typeof val === "string" ? val : null;
}

/**
 * Match external signals to a geographic region
 */
export function matchSignalsToRegion(
  signals: ExternalSignal[],
  geoCode: string,
  geoLevel: GeoLevel
): GeoEconomicSignal[] {
  const stateCode = extractStateFromGeoCode(geoCode, geoLevel);
  if (!stateCode) return [];

  const matched: GeoEconomicSignal[] = [];

  // Match BLS unemployment signals
  const unemploymentSignals = signals.filter(
    s => s.source === "bls" && s.metric === "unemployment_rate"
  );

  for (const sig of unemploymentSignals) {
    // BLS signals may have state in raw data or label
    const sigState =
      getRawString(sig.raw, "state") || extractStateFromLabel(sig.label);
    if (sigState === stateCode || (stateCode === "US" && !sigState)) {
      matched.push({
        type: "unemployment",
        value: sig.value ?? 0,
        trend: determineTrend(sig),
        trendMagnitude: getRawNumber(sig.raw, "change_pct"),
        percentile: calculatePercentile(sig.value ?? 0, 3.5, 6.5), // US unemployment range
        source: "BLS",
        lastUpdated: sig.ts,
      });
    }
  }

  // Match Census retail signals
  const retailSignals = signals.filter(
    s => s.source === "census" && s.metric === "retail_sales"
  );

  for (const sig of retailSignals) {
    const sigState =
      getRawString(sig.raw, "state") || extractStateFromLabel(sig.label);
    if (sigState === stateCode || (stateCode === "US" && !sigState)) {
      matched.push({
        type: "retail_sales",
        value: sig.value ?? 0,
        trend: determineTrend(sig),
        trendMagnitude: getRawNumber(sig.raw, "yoy_change"),
        percentile: calculatePercentile(sig.value ?? 0, -5, 10), // retail growth range
        source: "Census Bureau",
        lastUpdated: sig.ts,
      });
    }
  }

  // Match FRED consumer confidence
  const confidenceSignals = signals.filter(
    s => s.source === "fred" && s.metric === "consumer_confidence"
  );

  for (const sig of confidenceSignals) {
    // FRED consumer confidence is typically national
    if (stateCode === "US" || geoLevel === "national") {
      matched.push({
        type: "consumer_confidence",
        value: sig.value ?? 0,
        trend: determineTrend(sig),
        trendMagnitude: getRawNumber(sig.raw, "change"),
        percentile: calculatePercentile(sig.value ?? 0, 50, 120), // confidence range
        source: "FRED",
        lastUpdated: sig.ts,
      });
    }
  }

  return matched;
}

/**
 * Extract state code from signal label
 */
function extractStateFromLabel(label: string): string | null {
  // Common patterns: "Texas unemployment", "Unemployment rate - TX", etc.
  const stateNames: Record<string, string> = {
    alabama: "AL",
    alaska: "AK",
    arizona: "AZ",
    arkansas: "AR",
    california: "CA",
    colorado: "CO",
    connecticut: "CT",
    delaware: "DE",
    florida: "FL",
    georgia: "GA",
    hawaii: "HI",
    idaho: "ID",
    illinois: "IL",
    indiana: "IN",
    iowa: "IA",
    kansas: "KS",
    kentucky: "KY",
    louisiana: "LA",
    maine: "ME",
    maryland: "MD",
    massachusetts: "MA",
    michigan: "MI",
    minnesota: "MN",
    mississippi: "MS",
    missouri: "MO",
    montana: "MT",
    nebraska: "NE",
    nevada: "NV",
    "new hampshire": "NH",
    "new jersey": "NJ",
    "new mexico": "NM",
    "new york": "NY",
    "north carolina": "NC",
    "north dakota": "ND",
    ohio: "OH",
    oklahoma: "OK",
    oregon: "OR",
    pennsylvania: "PA",
    "rhode island": "RI",
    "south carolina": "SC",
    "south dakota": "SD",
    tennessee: "TN",
    texas: "TX",
    utah: "UT",
    vermont: "VT",
    virginia: "VA",
    washington: "WA",
    "west virginia": "WV",
    wisconsin: "WI",
    wyoming: "WY",
  };

  const lowerLabel = label.toLowerCase();

  // Check for state abbreviation (2 uppercase letters)
  const abbrevMatch = label.match(/\b([A-Z]{2})\b/);
  if (abbrevMatch && Object.values(STATE_FIPS).includes(abbrevMatch[1])) {
    return abbrevMatch[1];
  }

  // Check for state name
  for (const [name, abbrev] of Object.entries(stateNames)) {
    if (lowerLabel.includes(name)) {
      return abbrev;
    }
  }

  return null;
}

/**
 * Determine trend direction from signal
 */
function determineTrend(
  signal: ExternalSignal
): "improving" | "stable" | "declining" {
  const change =
    getRawNumber(signal.raw, "change_pct") ||
    getRawNumber(signal.raw, "yoy_change") ||
    getRawNumber(signal.raw, "change");

  // For unemployment, lower is better (invert the trend)
  if (signal.metric === "unemployment_rate") {
    if (change < -0.5) return "improving";
    if (change > 0.5) return "declining";
    return "stable";
  }

  // For other metrics, higher is generally better
  if (change > 2) return "improving";
  if (change < -2) return "declining";
  return "stable";
}

/**
 * Calculate percentile given value and expected range
 */
function calculatePercentile(value: number, min: number, max: number): number {
  const clamped = Math.max(min, Math.min(max, value));
  return Math.round(((clamped - min) / (max - min)) * 100);
}

/**
 * Synthesize economic context from multiple signals
 */
export function synthesizeEconomicContext(
  signals: GeoEconomicSignal[]
): EconomicContext {
  if (signals.length === 0) {
    return {
      overall: "moderate",
      score: 50,
      summary: "No economic data available for this region.",
      implications: ["Consider national trends for guidance"],
    };
  }

  // Weight different signals
  const weights: Record<EconomicSignalType, number> = {
    unemployment: 0.35,
    retail_sales: 0.3,
    consumer_confidence: 0.25,
    job_growth: 0.1,
  };

  let weightedScore = 0;
  let totalWeight = 0;

  for (const sig of signals) {
    const weight = weights[sig.type] || 0.1;
    // Invert unemployment (lower = better)
    const normalizedValue =
      sig.type === "unemployment" ? 100 - sig.percentile : sig.percentile;

    weightedScore += normalizedValue * weight;
    totalWeight += weight;
  }

  const score = totalWeight > 0 ? Math.round(weightedScore / totalWeight) : 50;
  const overall = score >= 65 ? "strong" : score >= 40 ? "moderate" : "weak";

  // Generate summary
  const summaryParts: string[] = [];
  const implications: string[] = [];

  const unemployment = signals.find(s => s.type === "unemployment");
  const retail = signals.find(s => s.type === "retail_sales");
  const confidence = signals.find(s => s.type === "consumer_confidence");

  if (unemployment) {
    const rate = unemployment.value.toFixed(1);
    if (unemployment.trend === "improving") {
      summaryParts.push(`Unemployment improving at ${rate}%`);
      implications.push("Job market strengthening - good time to expand reach");
    } else if (unemployment.trend === "declining") {
      summaryParts.push(`Unemployment rising to ${rate}%`);
      implications.push("Job market weakening - focus on value messaging");
    } else {
      summaryParts.push(`Unemployment stable at ${rate}%`);
    }
  }

  if (retail) {
    if (retail.trend === "improving") {
      summaryParts.push("retail sales growing");
      implications.push(
        "Consumer spending up - opportunity to increase ad spend"
      );
    } else if (retail.trend === "declining") {
      summaryParts.push("retail sales declining");
      implications.push("Consumer spending down - optimize for efficiency");
    }
  }

  if (confidence) {
    if (confidence.trend === "improving") {
      summaryParts.push("consumer confidence rising");
    } else if (confidence.trend === "declining") {
      summaryParts.push("consumer confidence falling");
      implications.push("Consumers may be more price-sensitive");
    }
  }

  const summary =
    summaryParts.length > 0
      ? summaryParts.join(", ").replace(/^./, c => c.toUpperCase()) + "."
      : "Economic conditions are neutral.";

  if (implications.length === 0) {
    implications.push("Monitor economic trends for changes");
  }

  return { overall, score, summary, implications };
}

/**
 * Determine correlation between performance and macro trends
 */
export function correlatePerfWithMacro(
  perfTrend: "up" | "stable" | "down",
  economicContext: EconomicContext
): MacroCorrelation {
  const economicTrend: "up" | "stable" | "down" =
    economicContext.overall === "strong"
      ? "up"
      : economicContext.overall === "weak"
        ? "down"
        : "stable";

  // Determine alignment
  let alignment: "aligned" | "divergent" | "neutral";
  let interpretation: string;
  let adjustedAction: string;

  if (perfTrend === economicTrend) {
    alignment = "aligned";
  } else if (
    (perfTrend === "up" && economicTrend === "down") ||
    (perfTrend === "down" && economicTrend === "up")
  ) {
    alignment = "divergent";
  } else {
    alignment = "neutral";
  }

  // Generate interpretation and action based on correlation
  if (perfTrend === "up" && economicTrend === "up") {
    interpretation = "Performance rising with strong economy - riding the wave";
    adjustedAction = "Scale aggressively while conditions are favorable";
  } else if (perfTrend === "up" && economicTrend === "down") {
    interpretation =
      "Outperforming despite weak economy - strong competitive position";
    adjustedAction =
      "Maintain spend to capture market share from struggling competitors";
  } else if (perfTrend === "down" && economicTrend === "down") {
    interpretation =
      "Performance declining with weak economy - market-wide issue";
    adjustedAction =
      "Reduce spend and wait for economic recovery before scaling";
  } else if (perfTrend === "down" && economicTrend === "up") {
    interpretation =
      "Underperforming despite strong economy - likely a targeting or creative issue";
    adjustedAction = "Optimize targeting and creative before adjusting budget";
  } else if (perfTrend === "stable") {
    interpretation = "Stable performance - monitor for changes";
    adjustedAction =
      economicTrend === "up"
        ? "Consider testing increased spend to capture growth"
        : "Maintain current strategy, optimize for efficiency";
  } else {
    interpretation = "Mixed signals - proceed cautiously";
    adjustedAction = "Monitor closely and adjust based on trends";
  }

  return {
    performanceTrend: perfTrend,
    economicTrend,
    alignment,
    interpretation,
    adjustedAction,
  };
}

/**
 * Enrich a geo recommendation with economic context
 */
export function enrichGeoRecommendation(
  recommendation: GeoRecommendation,
  geoMetric: GeoMetric,
  externalSignals: ExternalSignal[],
  geoLevel: GeoLevel = "state"
): EnrichedGeoRecommendation {
  // Match signals to this region
  const matchedSignals = matchSignalsToRegion(
    externalSignals,
    geoMetric.geoCode,
    geoLevel
  );

  // Synthesize economic context
  const economicContext = synthesizeEconomicContext(matchedSignals);

  // Determine performance trend from recommendation type
  const perfTrend: "up" | "stable" | "down" =
    recommendation.type === "increase" || recommendation.type === "expand"
      ? "up"
      : recommendation.type === "decrease"
        ? "down"
        : "stable";

  // Correlate with macro
  const macroCorrelation = correlatePerfWithMacro(perfTrend, economicContext);

  // Enrich the recommendation
  const enriched: EnrichedGeoRecommendation = {
    ...recommendation,
    economicContext,
    macroCorrelation,
  };

  // Optionally adjust reason to include macro context
  if (
    economicContext.overall !== "moderate" ||
    macroCorrelation.alignment === "divergent"
  ) {
    enriched.reason = `${recommendation.reason}. ${macroCorrelation.interpretation}`;
  }

  return enriched;
}

/**
 * Enrich a geo metric with economic signals
 */
export function enrichGeoMetric(
  metric: GeoMetric,
  externalSignals: ExternalSignal[],
  geoLevel: GeoLevel = "state"
): EnrichedGeoMetric {
  const matchedSignals = matchSignalsToRegion(
    externalSignals,
    metric.geoCode,
    geoLevel
  );

  const economicContext = synthesizeEconomicContext(matchedSignals);

  return {
    ...metric,
    economicSignals: matchedSignals,
    economicContext,
  };
}

/**
 * Batch enrich multiple geo metrics
 */
export function enrichGeoMetrics(
  metrics: GeoMetric[],
  externalSignals: ExternalSignal[],
  geoLevel: GeoLevel = "state"
): EnrichedGeoMetric[] {
  return metrics.map(m => enrichGeoMetric(m, externalSignals, geoLevel));
}

/**
 * Get enrichment summary for dashboard display
 */
export function getEnrichmentSummary(enrichedMetrics: EnrichedGeoMetric[]): {
  regionsWithSignals: number;
  totalRegions: number;
  dominantTrend: "improving" | "stable" | "declining";
  keyInsight: string;
} {
  const withSignals = enrichedMetrics.filter(m => m.economicSignals.length > 0);

  // Count trends
  const trendCounts = { improving: 0, stable: 0, declining: 0 };
  for (const m of withSignals) {
    trendCounts[
      m.economicContext.overall === "strong"
        ? "improving"
        : m.economicContext.overall === "weak"
          ? "declining"
          : "stable"
    ]++;
  }

  const dominantTrend =
    trendCounts.improving >= trendCounts.declining
      ? trendCounts.improving > trendCounts.stable
        ? "improving"
        : "stable"
      : trendCounts.declining > trendCounts.stable
        ? "declining"
        : "stable";

  // Generate key insight
  let keyInsight: string;
  if (withSignals.length === 0) {
    keyInsight = "No economic data available for your regions.";
  } else if (dominantTrend === "improving") {
    keyInsight = `Economy strengthening in ${trendCounts.improving} of ${withSignals.length} regions - good time to scale.`;
  } else if (dominantTrend === "declining") {
    keyInsight = `Economy weakening in ${trendCounts.declining} of ${withSignals.length} regions - focus on efficiency.`;
  } else {
    keyInsight = "Economic conditions stable across most regions.";
  }

  return {
    regionsWithSignals: withSignals.length,
    totalRegions: enrichedMetrics.length,
    dominantTrend,
    keyInsight,
  };
}
