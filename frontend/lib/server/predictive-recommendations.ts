/**
 * Predictive Recommendations Engine
 *
 * Generates forward-looking recommendations based on:
 * - Google Trends demand signals (upcoming interest shifts)
 * - FRED economic indicators (macro headwinds/tailwinds)
 * - Historical seasonal patterns (cyclical behavior)
 * - Forecast trajectories (internal performance predictions)
 *
 * @see docs/ENHANCEMENT_ROADMAP.md - Enhancement #5
 */

import type { ExternalSignal } from "../external/types";

/**
 * Predictive recommendation types
 */
export type PredictiveType = "opportunity" | "risk" | "preparation";

/**
 * Prediction horizons
 */
export type Horizon = "7d" | "30d" | "90d";

/**
 * Core predictive recommendation interface
 */
export interface PredictiveRecommendation {
  type: PredictiveType;
  horizon: Horizon;
  signal: string;
  prediction: string;
  suggestedAction: string;
  confidence: number;
  metadata: PredictiveMetadata;
}

/**
 * Additional metadata for recommendations
 */
export interface PredictiveMetadata {
  sources: string[];
  signalStrength: "strong" | "moderate" | "weak";
  historicalAccuracy?: number;
  relatedSignals?: string[];
  expiresAt: string;
}

/**
 * Forecast data for analysis
 */
export interface ForecastData {
  metric: string;
  values: { date: string; actual?: number; predicted: number }[];
  trend: "increasing" | "stable" | "declining";
  trendMagnitude: number;
  confidence: number;
}

/**
 * Seasonal pattern data
 */
export interface SeasonalPattern {
  period: string; // e.g., "Q4", "December", "Black Friday"
  effect: number; // multiplier (1.0 = normal, 1.2 = 20% boost)
  confidence: number;
  category?: string;
}

/**
 * Configuration for predictive engine
 */
export interface PredictiveConfig {
  industry?: string;
  geo?: string;
  historicalMonths?: number;
  minConfidence?: number;
}

// ============================================================================
// Signal Analysis Functions
// ============================================================================

/**
 * Analyze Google Trends signals for demand predictions
 */
export function analyzeTrendsSignals(
  signals: ExternalSignal[],
  industry?: string
): Array<{
  type: PredictiveType;
  signal: string;
  magnitude: number;
  horizon: Horizon;
}> {
  const predictions: Array<{
    type: PredictiveType;
    signal: string;
    magnitude: number;
    horizon: Horizon;
  }> = [];

  // Filter to trends signals
  const trendsSignals = signals.filter(
    s =>
      s.source === "gtrends" &&
      (s.metric === "demand_index" || s.metric === "category_interest")
  );

  for (const sig of trendsSignals) {
    const value = sig.value ?? 0;
    const weeklyChange = sig.changeWk ?? 0;
    const yearlyChange = sig.changeYr ?? 0;

    // Strong demand surge (opportunity)
    if (weeklyChange > 0.15) {
      predictions.push({
        type: "opportunity",
        signal: `${sig.label || "Category"} interest surging ${(weeklyChange * 100).toFixed(0)}% week-over-week`,
        magnitude: weeklyChange,
        horizon: "7d",
      });
    }

    // Moderate growth trend (preparation)
    if (yearlyChange > 0.2 && weeklyChange > 0) {
      predictions.push({
        type: "preparation",
        signal: `${sig.label || "Category"} shows sustained ${(yearlyChange * 100).toFixed(0)}% YoY growth`,
        magnitude: yearlyChange,
        horizon: "30d",
      });
    }

    // Demand decline (risk)
    if (weeklyChange < -0.1) {
      predictions.push({
        type: "risk",
        signal: `${sig.label || "Category"} interest declining ${Math.abs(weeklyChange * 100).toFixed(0)}% week-over-week`,
        magnitude: Math.abs(weeklyChange),
        horizon: "7d",
      });
    }

    // Seasonal cycle approaching peak (based on historical)
    if (value > 0.8 && weeklyChange > 0.05) {
      predictions.push({
        type: "opportunity",
        signal: `${sig.label || "Category"} approaching seasonal peak`,
        magnitude: value,
        horizon: "30d",
      });
    }
  }

  return predictions;
}

/**
 * Analyze FRED economic signals for macro predictions
 */
export function analyzeEconomicSignals(signals: ExternalSignal[]): Array<{
  type: PredictiveType;
  signal: string;
  magnitude: number;
  horizon: Horizon;
}> {
  const predictions: Array<{
    type: PredictiveType;
    signal: string;
    magnitude: number;
    horizon: Horizon;
  }> = [];

  // Filter to FRED signals
  const fredSignals = signals.filter(s => s.source === "fred");

  for (const sig of fredSignals) {
    const change = sig.changeWk ?? sig.changeYr ?? 0;

    if (
      sig.metric === "consumer_confidence" ||
      sig.metric === "consumer_sentiment"
    ) {
      // Consumer confidence rising (opportunity)
      if (change > 0.05) {
        predictions.push({
          type: "opportunity",
          signal: `Consumer confidence rising ${(change * 100).toFixed(1)}%`,
          magnitude: change,
          horizon: "30d",
        });
      }

      // Consumer confidence falling (risk)
      if (change < -0.05) {
        predictions.push({
          type: "risk",
          signal: `Consumer confidence falling ${Math.abs(change * 100).toFixed(1)}%`,
          magnitude: Math.abs(change),
          horizon: "30d",
        });
      }
    }

    if (sig.metric === "unemployment_rate") {
      // Unemployment rising significantly (risk)
      if (change > 0.03) {
        predictions.push({
          type: "risk",
          signal: "Unemployment rising - potential market headwind",
          magnitude: change,
          horizon: "90d",
        });
      }

      // Unemployment falling (opportunity)
      if (change < -0.03) {
        predictions.push({
          type: "opportunity",
          signal: "Unemployment falling - market tailwind expected",
          magnitude: Math.abs(change),
          horizon: "90d",
        });
      }
    }

    if (sig.metric === "gdp_growth") {
      // GDP acceleration (opportunity)
      if (change > 0.02) {
        predictions.push({
          type: "opportunity",
          signal: "GDP growth accelerating - favorable market conditions",
          magnitude: change,
          horizon: "90d",
        });
      }

      // GDP deceleration (preparation)
      if (change < -0.02) {
        predictions.push({
          type: "preparation",
          signal: "GDP growth slowing - prepare for tighter conditions",
          magnitude: Math.abs(change),
          horizon: "90d",
        });
      }
    }
  }

  return predictions;
}

/**
 * Analyze forecast trajectories for internal predictions
 */
export function analyzeForecastTrajectories(forecasts: ForecastData[]): Array<{
  type: PredictiveType;
  signal: string;
  magnitude: number;
  horizon: Horizon;
}> {
  const predictions: Array<{
    type: PredictiveType;
    signal: string;
    magnitude: number;
    horizon: Horizon;
  }> = [];

  for (const forecast of forecasts) {
    // Strong upward trajectory (opportunity)
    if (
      forecast.trend === "increasing" &&
      forecast.trendMagnitude > 10 &&
      forecast.confidence >= 0.7
    ) {
      predictions.push({
        type: "opportunity",
        signal: `${forecast.metric} forecast trending up ${forecast.trendMagnitude.toFixed(0)}%`,
        magnitude: forecast.trendMagnitude / 100,
        horizon: "30d",
      });
    }

    // Strong downward trajectory (risk)
    if (
      forecast.trend === "declining" &&
      forecast.trendMagnitude > 15 &&
      forecast.confidence >= 0.6
    ) {
      predictions.push({
        type: "risk",
        signal: `${forecast.metric} forecast trending down ${forecast.trendMagnitude.toFixed(0)}%`,
        magnitude: forecast.trendMagnitude / 100,
        horizon: "30d",
      });
    }

    // Moderate change with lower confidence (preparation)
    if (Math.abs(forecast.trendMagnitude) > 5 && forecast.confidence < 0.6) {
      predictions.push({
        type: "preparation",
        signal: `${forecast.metric} shows potential ${forecast.trend} trend (confidence: ${(forecast.confidence * 100).toFixed(0)}%)`,
        magnitude: Math.abs(forecast.trendMagnitude) / 100,
        horizon: "7d",
      });
    }
  }

  return predictions;
}

/**
 * Detect upcoming seasonal patterns
 */
export function detectSeasonalPatterns(
  currentDate: Date = new Date(),
  industry?: string
): SeasonalPattern[] {
  const patterns: SeasonalPattern[] = [];
  const month = currentDate.getMonth();
  const dayOfMonth = currentDate.getDate();

  // Q4 retail surge (October-December)
  if (month >= 9 && month <= 11) {
    patterns.push({
      period: "Q4 Holiday Season",
      effect: 1.3 + (month - 9) * 0.1, // Builds from Oct to Dec
      confidence: 0.85,
      category: "retail",
    });
  }

  // Black Friday / Cyber Monday (late November)
  if (month === 10 && dayOfMonth >= 20) {
    patterns.push({
      period: "Black Friday / Cyber Monday",
      effect: 1.8,
      confidence: 0.9,
      category: "retail",
    });
  }

  // January slowdown (post-holiday)
  if (month === 0) {
    patterns.push({
      period: "Post-Holiday Slowdown",
      effect: 0.75,
      confidence: 0.8,
    });
  }

  // Summer travel season (June-August)
  if (month >= 5 && month <= 7) {
    patterns.push({
      period: "Summer Travel Season",
      effect: 1.25,
      confidence: 0.75,
      category: "travel",
    });
  }

  // Tax season (February-April)
  if (month >= 1 && month <= 3) {
    patterns.push({
      period: "Tax Season",
      effect: 1.15,
      confidence: 0.7,
      category: "financial_services",
    });
  }

  // Back to school (July-September)
  if (month >= 6 && month <= 8) {
    patterns.push({
      period: "Back to School",
      effect: 1.2,
      confidence: 0.8,
      category: "retail",
    });
  }

  // Filter by industry if specified
  if (industry) {
    return patterns.filter(
      p => !p.category || p.category === industry || industry === "general"
    );
  }

  return patterns;
}

// ============================================================================
// Recommendation Generation
// ============================================================================

/**
 * Generate suggested action based on prediction type and context
 */
function generateAction(
  type: PredictiveType,
  signal: string,
  magnitude: number,
  horizon: Horizon
): string {
  const actions: Record<PredictiveType, Record<Horizon, string[]>> = {
    opportunity: {
      "7d": [
        "Increase daily budget by 20-30% to capture immediate demand",
        "Launch new ad variations to maximize impression share",
        "Shift budget from lower-performing channels to capitalize",
      ],
      "30d": [
        "Pre-position budget increase for the coming surge",
        "Prepare seasonal creative assets and messaging",
        "Review and expand targeting to capture new demand",
      ],
      "90d": [
        "Plan quarterly budget reallocation to high-opportunity periods",
        "Develop long-term creative strategy for sustained growth",
        "Consider expanding into adjacent markets or channels",
      ],
    },
    risk: {
      "7d": [
        "Tighten targeting to focus on high-intent audiences",
        "Pause broad audience tests temporarily",
        "Increase bid efficiency; avoid aggressive scaling",
      ],
      "30d": [
        "Build defensive budget reserves",
        "Shift focus to retention and existing customer engagement",
        "Review and optimize for efficiency over volume",
      ],
      "90d": [
        "Develop contingency budget scenarios",
        "Diversify channel mix to reduce exposure",
        "Focus on building sustainable unit economics",
      ],
    },
    preparation: {
      "7d": [
        "Monitor signals closely for confirmation",
        "Prepare creative variations for quick deployment",
        "Review current campaign performance for baseline",
      ],
      "30d": [
        "Begin gradual budget adjustments based on signal direction",
        "Test new audience segments at small scale",
        "Update forecasts with latest signal data",
      ],
      "90d": [
        "Align quarterly planning with anticipated market shifts",
        "Build capabilities for quick response when trends confirm",
        "Document learnings for future prediction refinement",
      ],
    },
  };

  const horizonActions = actions[type][horizon];
  // Select action based on magnitude (higher magnitude = more aggressive action)
  const actionIndex = Math.min(
    Math.floor(magnitude * horizonActions.length),
    horizonActions.length - 1
  );

  return horizonActions[actionIndex];
}

/**
 * Calculate confidence for a predictive recommendation
 */
function calculatePredictiveConfidence(
  signalSources: number,
  signalStrength: number,
  historicalAccuracy?: number
): number {
  // Base confidence from signal strength
  let confidence = Math.min(signalStrength, 0.9);

  // Boost for multiple confirming sources
  if (signalSources >= 2) confidence += 0.05;
  if (signalSources >= 3) confidence += 0.05;

  // Adjust based on historical accuracy if available
  if (historicalAccuracy !== undefined) {
    confidence = confidence * 0.7 + historicalAccuracy * 0.3;
  }

  return Math.min(confidence, 0.95);
}

/**
 * Convert raw prediction to full recommendation
 */
function toRecommendation(
  raw: {
    type: PredictiveType;
    signal: string;
    magnitude: number;
    horizon: Horizon;
  },
  sources: string[],
  expiresInDays: number
): PredictiveRecommendation {
  const signalStrength: "strong" | "moderate" | "weak" =
    raw.magnitude > 0.2 ? "strong" : raw.magnitude > 0.1 ? "moderate" : "weak";

  const confidence = calculatePredictiveConfidence(
    sources.length,
    raw.magnitude + 0.5, // Base confidence
    undefined
  );

  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + expiresInDays);

  return {
    type: raw.type,
    horizon: raw.horizon,
    signal: raw.signal,
    prediction: generatePrediction(raw.type, raw.signal, raw.horizon),
    suggestedAction: generateAction(
      raw.type,
      raw.signal,
      raw.magnitude,
      raw.horizon
    ),
    confidence,
    metadata: {
      sources,
      signalStrength,
      expiresAt: expiresAt.toISOString(),
    },
  };
}

/**
 * Generate human-readable prediction statement
 */
function generatePrediction(
  type: PredictiveType,
  signal: string,
  horizon: Horizon
): string {
  const horizonText = {
    "7d": "in the next 7 days",
    "30d": "over the next month",
    "90d": "over the next quarter",
  };

  switch (type) {
    case "opportunity":
      return `Market conditions favorable ${horizonText[horizon]}. ${signal} suggests increased potential for campaign scaling.`;
    case "risk":
      return `Caution advised ${horizonText[horizon]}. ${signal} may impact campaign performance.`;
    case "preparation":
      return `Monitoring recommended ${horizonText[horizon]}. ${signal} warrants attention but not immediate action.`;
  }
}

// ============================================================================
// Main Export Functions
// ============================================================================

/**
 * Generate predictive recommendations from all available signals
 */
export async function generatePredictiveRecommendations(
  externalSignals: ExternalSignal[],
  forecasts: ForecastData[] = [],
  config: PredictiveConfig = {}
): Promise<PredictiveRecommendation[]> {
  const { industry, minConfidence = 0.5 } = config;

  const allPredictions: Array<{
    raw: {
      type: PredictiveType;
      signal: string;
      magnitude: number;
      horizon: Horizon;
    };
    sources: string[];
    expiresInDays: number;
  }> = [];

  // Analyze Google Trends signals
  const trendsPredictions = analyzeTrendsSignals(externalSignals, industry);
  for (const pred of trendsPredictions) {
    allPredictions.push({
      raw: pred,
      sources: ["Google Trends"],
      expiresInDays:
        pred.horizon === "7d" ? 7 : pred.horizon === "30d" ? 30 : 90,
    });
  }

  // Analyze FRED economic signals
  const econPredictions = analyzeEconomicSignals(externalSignals);
  for (const pred of econPredictions) {
    allPredictions.push({
      raw: pred,
      sources: ["FRED"],
      expiresInDays:
        pred.horizon === "7d" ? 7 : pred.horizon === "30d" ? 30 : 90,
    });
  }

  // Analyze forecast trajectories
  const forecastPredictions = analyzeForecastTrajectories(forecasts);
  for (const pred of forecastPredictions) {
    allPredictions.push({
      raw: pred,
      sources: ["Internal Forecasts"],
      expiresInDays:
        pred.horizon === "7d" ? 7 : pred.horizon === "30d" ? 30 : 90,
    });
  }

  // Detect seasonal patterns
  const seasonalPatterns = detectSeasonalPatterns(new Date(), industry);
  for (const pattern of seasonalPatterns) {
    if (pattern.effect > 1.1) {
      allPredictions.push({
        raw: {
          type: "opportunity",
          signal: `${pattern.period} approaching (${((pattern.effect - 1) * 100).toFixed(0)}% typical lift)`,
          magnitude: pattern.effect - 1,
          horizon: "30d",
        },
        sources: ["Seasonal Patterns"],
        expiresInDays: 30,
      });
    } else if (pattern.effect < 0.9) {
      allPredictions.push({
        raw: {
          type: "risk",
          signal: `${pattern.period} approaching (${((1 - pattern.effect) * 100).toFixed(0)}% typical decline)`,
          magnitude: 1 - pattern.effect,
          horizon: "30d",
        },
        sources: ["Seasonal Patterns"],
        expiresInDays: 30,
      });
    }
  }

  // Convert to recommendations and filter by confidence
  const recommendations = allPredictions
    .map(p => toRecommendation(p.raw, p.sources, p.expiresInDays))
    .filter(r => r.confidence >= minConfidence);

  // Sort by confidence and type priority
  const typePriority: Record<PredictiveType, number> = {
    risk: 1, // Risks first
    opportunity: 2, // Then opportunities
    preparation: 3, // Then preparation items
  };

  return recommendations.sort((a, b) => {
    // First sort by type priority
    const typeDiff = typePriority[a.type] - typePriority[b.type];
    if (typeDiff !== 0) return typeDiff;
    // Then by confidence (higher first)
    return b.confidence - a.confidence;
  });
}

/**
 * Get top predictive recommendations for dashboard display
 */
export async function getTopPredictiveRecommendations(
  externalSignals: ExternalSignal[],
  forecasts: ForecastData[] = [],
  limit: number = 3,
  config: PredictiveConfig = {}
): Promise<PredictiveRecommendation[]> {
  const all = await generatePredictiveRecommendations(
    externalSignals,
    forecasts,
    config
  );
  return all.slice(0, limit);
}

/**
 * Get predictive recommendations by type
 */
export async function getPredictiveByType(
  type: PredictiveType,
  externalSignals: ExternalSignal[],
  forecasts: ForecastData[] = [],
  config: PredictiveConfig = {}
): Promise<PredictiveRecommendation[]> {
  const all = await generatePredictiveRecommendations(
    externalSignals,
    forecasts,
    config
  );
  return all.filter(r => r.type === type);
}

/**
 * Get predictive recommendations by horizon
 */
export async function getPredictiveByHorizon(
  horizon: Horizon,
  externalSignals: ExternalSignal[],
  forecasts: ForecastData[] = [],
  config: PredictiveConfig = {}
): Promise<PredictiveRecommendation[]> {
  const all = await generatePredictiveRecommendations(
    externalSignals,
    forecasts,
    config
  );
  return all.filter(r => r.horizon === horizon);
}

/**
 * Generate a plain-language summary of predictive outlook
 */
export function generatePredictiveOutlookSummary(
  recommendations: PredictiveRecommendation[]
): string {
  if (recommendations.length === 0) {
    return "No significant market signals detected. Continue monitoring for changes.";
  }

  const opportunities = recommendations.filter(r => r.type === "opportunity");
  const risks = recommendations.filter(r => r.type === "risk");
  const preparations = recommendations.filter(r => r.type === "preparation");

  const parts: string[] = [];

  if (opportunities.length > 0) {
    const topOpp = opportunities[0];
    parts.push(`Opportunity detected: ${topOpp.signal}`);
  }

  if (risks.length > 0) {
    const topRisk = risks[0];
    parts.push(`Risk alert: ${topRisk.signal}`);
  }

  if (preparations.length > 0 && parts.length < 2) {
    const topPrep = preparations[0];
    parts.push(`Monitor: ${topPrep.signal}`);
  }

  return parts.join(" | ") || "Market signals neutral.";
}
