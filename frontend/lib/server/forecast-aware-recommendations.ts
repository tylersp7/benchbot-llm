/**
 * Forecast-Aware Recommendations
 *
 * Integrates forecast trend analysis with platform recommendations to ensure
 * that recommended actions align with predicted future performance.
 *
 * Key principle: Don't recommend scaling a platform whose forecast predicts decline.
 *
 * @see docs/ENHANCEMENT_ROADMAP.md - Enhancement #1
 */

import type {
  Platform,
  PlatformForecastOutput,
  PlatformScore,
} from "@/types/platform-forecast";

/**
 * Forecast trend classification
 */
export type ForecastTrend = "increasing" | "stable" | "declining";

/**
 * Recommended action based on forecast + performance
 */
export type RecommendedAction =
  | "scale" // Increase budget - strong performance + positive forecast
  | "maintain" // Keep current - stable performance/forecast
  | "optimize" // Improve targeting/creative - good performance but declining forecast
  | "test" // Run experiments - uncertain data
  | "monitor" // Watch closely - declining with low confidence
  | "reduce"; // Cut spend - poor performance + declining forecast

/**
 * Confidence-gated action style
 */
export interface ActionStyle {
  verb: string;
  qualifier: string;
  actionable: boolean;
}

/**
 * Forecast context for recommendation generation
 */
export interface ForecastContext {
  platform: Platform;
  trend: ForecastTrend;
  trendMagnitude: number; // Percentage change over forecast horizon
  confidence: number; // 0-1 confidence in forecast
  volatility: number; // Historical volatility
  forecastHorizonDays: number;
  externalSignalsApplied: boolean;
}

/**
 * Forecast-aware recommendation output
 */
export interface ForecastAwareRecommendation {
  platform: Platform;
  action: RecommendedAction;
  actionStyle: ActionStyle;
  reason: string;
  forecastContext: ForecastContext;
  originalScore: number;
  adjustedScore: number;
  flags: string[];
}

/**
 * Confidence thresholds for action gating
 */
const CONFIDENCE_THRESHOLDS = {
  HIGH: 0.7, // Strong actionable recommendations
  MEDIUM: 0.5, // Softer recommendations with qualifiers
  LOW: 0, // Monitor/test only
};

/**
 * Trend magnitude thresholds (percentage change)
 */
const TREND_THRESHOLDS = {
  STRONG_INCREASE: 15, // > 15% increase
  MODERATE_INCREASE: 5, // 5-15% increase
  STABLE: 5, // -5% to +5%
  MODERATE_DECLINE: -5, // -5% to -15% decline
  STRONG_DECLINE: -15, // > 15% decline
};

/**
 * Extract forecast trend from forecast points
 *
 * Analyzes the p50 trajectory to determine if the metric is
 * increasing, stable, or declining over the forecast horizon.
 */
export function extractForecastTrend(
  forecast: PlatformForecastOutput
): ForecastContext {
  const { points, confidence, explainability, platform } = forecast;

  if (!points || points.length < 2) {
    return {
      platform,
      trend: "stable",
      trendMagnitude: 0,
      confidence,
      volatility: explainability?.volatility ?? 0,
      forecastHorizonDays: points?.length ?? 0,
      externalSignalsApplied: explainability?.externalSignalsApplied ?? false,
    };
  }

  // Calculate trend from first to last point
  const firstValue = points[0].p50;
  const lastValue = points[points.length - 1].p50;

  // Avoid division by zero
  const trendMagnitude =
    firstValue !== 0 ? ((lastValue - firstValue) / firstValue) * 100 : 0;

  // Classify trend
  let trend: ForecastTrend;
  if (trendMagnitude > TREND_THRESHOLDS.MODERATE_INCREASE) {
    trend = "increasing";
  } else if (trendMagnitude < TREND_THRESHOLDS.MODERATE_DECLINE) {
    trend = "declining";
  } else {
    trend = "stable";
  }

  return {
    platform,
    trend,
    trendMagnitude: Math.round(trendMagnitude * 10) / 10, // Round to 1 decimal
    confidence,
    volatility: explainability?.volatility ?? 0,
    forecastHorizonDays: points.length,
    externalSignalsApplied: explainability?.externalSignalsApplied ?? false,
  };
}

/**
 * Get action style based on confidence level
 *
 * Higher confidence = more direct language
 * Lower confidence = softer language with qualifiers
 */
export function getActionStyle(
  action: RecommendedAction,
  confidence: number
): ActionStyle {
  if (confidence >= CONFIDENCE_THRESHOLDS.HIGH) {
    // High confidence - direct recommendations
    switch (action) {
      case "scale":
        return { verb: "Increase", qualifier: "", actionable: true };
      case "maintain":
        return { verb: "Maintain", qualifier: "", actionable: true };
      case "optimize":
        return {
          verb: "Optimize",
          qualifier: "targeting for",
          actionable: true,
        };
      case "reduce":
        return { verb: "Reduce", qualifier: "", actionable: true };
      case "test":
        return { verb: "Test", qualifier: "changes to", actionable: true };
      case "monitor":
        return { verb: "Monitor", qualifier: "closely", actionable: false };
    }
  }

  if (confidence >= CONFIDENCE_THRESHOLDS.MEDIUM) {
    // Medium confidence - softer language
    switch (action) {
      case "scale":
        return { verb: "Consider increasing", qualifier: "", actionable: true };
      case "maintain":
        return {
          verb: "Consider maintaining",
          qualifier: "",
          actionable: true,
        };
      case "optimize":
        return { verb: "Consider optimizing", qualifier: "", actionable: true };
      case "reduce":
        return { verb: "Consider reducing", qualifier: "", actionable: true };
      case "test":
        return { verb: "Consider testing", qualifier: "", actionable: true };
      case "monitor":
        return { verb: "Monitor", qualifier: "", actionable: false };
    }
  }

  // Low confidence - monitor only
  return {
    verb: "Monitor",
    qualifier: "data insufficient for action",
    actionable: false,
  };
}

/**
 * Determine recommended action from performance score and forecast trend
 *
 * Decision matrix:
 * | Performance | Forecast    | Action   |
 * |-------------|-------------|----------|
 * | High        | Increasing  | Scale    |
 * | High        | Stable      | Maintain |
 * | High        | Declining   | Optimize |
 * | Medium      | Increasing  | Test     |
 * | Medium      | Stable      | Maintain |
 * | Medium      | Declining   | Monitor  |
 * | Low         | Increasing  | Test     |
 * | Low         | Stable      | Monitor  |
 * | Low         | Declining   | Reduce   |
 */
export function determineAction(
  score: number,
  trend: ForecastTrend,
  confidence: number
): RecommendedAction {
  // Performance tier (based on normalized score)
  const isHighPerformance = score >= 0.6;
  const isMediumPerformance = score >= 0.3 && score < 0.6;
  const isLowPerformance = score < 0.3;

  // If confidence is very low, always recommend testing or monitoring
  if (confidence < CONFIDENCE_THRESHOLDS.MEDIUM) {
    return isHighPerformance ? "test" : "monitor";
  }

  // High performance platforms
  if (isHighPerformance) {
    if (trend === "increasing") return "scale";
    if (trend === "stable") return "maintain";
    if (trend === "declining") return "optimize";
  }

  // Medium performance platforms
  if (isMediumPerformance) {
    if (trend === "increasing") return "test";
    if (trend === "stable") return "maintain";
    if (trend === "declining") return "monitor";
  }

  // Low performance platforms
  if (isLowPerformance) {
    if (trend === "increasing") return "test";
    if (trend === "stable") return "monitor";
    if (trend === "declining") return "reduce";
  }

  return "monitor";
}

/**
 * Generate forecast-aware reason text
 *
 * Combines historical performance context with forecast direction
 * to create coherent, actionable recommendations.
 */
export function generateForecastAwareReason(
  platform: Platform,
  originalReason: string,
  forecastContext: ForecastContext,
  action: RecommendedAction
): string {
  const platformName = platform
    .replace("_ads", "")
    .replace("_", " ")
    .split(" ")
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");

  const { trend, trendMagnitude, confidence, externalSignalsApplied } =
    forecastContext;

  // Build forecast clause
  let forecastClause = "";
  if (trend === "increasing") {
    forecastClause = `Forecast shows +${Math.abs(trendMagnitude).toFixed(0)}% growth`;
  } else if (trend === "declining") {
    forecastClause = `Forecast shows ${trendMagnitude.toFixed(0)}% decline`;
  } else {
    forecastClause = "Forecast shows stable performance";
  }

  // Add confidence qualifier
  const confidenceQualifier =
    confidence >= CONFIDENCE_THRESHOLDS.HIGH
      ? " (high confidence)"
      : confidence >= CONFIDENCE_THRESHOLDS.MEDIUM
        ? " (moderate confidence)"
        : " (limited data)";

  // Add external signals note if applied
  const signalsNote = externalSignalsApplied
    ? " External market signals factored in."
    : "";

  // Build action-specific recommendations
  switch (action) {
    case "scale":
      return `${platformName}: Strong performance + positive outlook. ${forecastClause}${confidenceQualifier}. Consider increasing budget.${signalsNote}`;

    case "maintain":
      return `${platformName}: Stable performance. ${forecastClause}${confidenceQualifier}. Maintain current strategy.${signalsNote}`;

    case "optimize":
      return `${platformName}: Good historical performance but ${forecastClause.toLowerCase()}${confidenceQualifier}. Focus on optimization before scaling.${signalsNote}`;

    case "test":
      return `${platformName}: ${forecastClause}${confidenceQualifier}. Run targeted tests to validate opportunity.${signalsNote}`;

    case "monitor":
      return `${platformName}: ${forecastClause}${confidenceQualifier}. Monitor closely before making budget changes.${signalsNote}`;

    case "reduce":
      return `${platformName}: Underperformance + ${forecastClause.toLowerCase()}${confidenceQualifier}. Consider reducing spend or pausing.${signalsNote}`;

    default:
      return originalReason;
  }
}

/**
 * Adjust platform score based on forecast trend
 *
 * Applies a multiplier to the original score:
 * - Increasing trend: +10-20% boost
 * - Stable trend: No change
 * - Declining trend: -10-20% penalty
 *
 * The adjustment is scaled by forecast confidence.
 */
export function adjustScoreForForecast(
  originalScore: number,
  forecastContext: ForecastContext
): number {
  const { trend, trendMagnitude, confidence } = forecastContext;

  // Base adjustment factor (scaled by confidence)
  const confidenceWeight = Math.min(confidence, 0.8); // Cap at 80% influence

  let adjustmentFactor = 1.0;

  if (trend === "increasing") {
    // Positive adjustment for increasing trend
    const boost = Math.min(Math.abs(trendMagnitude) / 100, 0.2); // Max 20% boost
    adjustmentFactor = 1 + boost * confidenceWeight;
  } else if (trend === "declining") {
    // Negative adjustment for declining trend
    const penalty = Math.min(Math.abs(trendMagnitude) / 100, 0.2); // Max 20% penalty
    adjustmentFactor = 1 - penalty * confidenceWeight;
  }

  // Apply adjustment and clamp to 0-1 range
  return Math.max(0, Math.min(1, originalScore * adjustmentFactor));
}

/**
 * Generate forecast-aware recommendations for all platforms
 *
 * Main entry point that takes platform scores (from comparePlatforms)
 * and forecast outputs, then generates recommendations that align
 * actions with predicted performance.
 */
export function generateForecastAwareRecommendations(
  platformScores: PlatformScore[],
  platformForecasts: PlatformForecastOutput[]
): ForecastAwareRecommendation[] {
  // Build forecast lookup
  const forecastMap = new Map<Platform, PlatformForecastOutput>();
  for (const forecast of platformForecasts) {
    forecastMap.set(forecast.platform, forecast);
  }

  const recommendations: ForecastAwareRecommendation[] = [];

  for (const score of platformScores) {
    const forecast = forecastMap.get(score.platform);

    if (!forecast) {
      // No forecast available - use original score/reason with monitor action
      recommendations.push({
        platform: score.platform,
        action: "monitor",
        actionStyle: {
          verb: "Monitor",
          qualifier: "no forecast available",
          actionable: false,
        },
        reason: score.reason,
        forecastContext: {
          platform: score.platform,
          trend: "stable",
          trendMagnitude: 0,
          confidence: score.confidence,
          volatility: 0,
          forecastHorizonDays: 0,
          externalSignalsApplied: false,
        },
        originalScore: score.score,
        adjustedScore: score.score,
        flags: [...score.flags, "no_forecast"],
      });
      continue;
    }

    // Extract forecast trend
    const forecastContext = extractForecastTrend(forecast);

    // Determine action based on score + trend
    const action = determineAction(
      score.score,
      forecastContext.trend,
      forecastContext.confidence
    );

    // Get action style based on confidence
    const actionStyle = getActionStyle(action, forecastContext.confidence);

    // Adjust score based on forecast
    const adjustedScore = adjustScoreForForecast(score.score, forecastContext);

    // Generate forecast-aware reason
    const reason = generateForecastAwareReason(
      score.platform,
      score.reason,
      forecastContext,
      action
    );

    // Build flags
    const flags = [...score.flags];
    if (forecastContext.trend === "declining" && score.score >= 0.5) {
      flags.push("declining_despite_performance");
    }
    if (forecastContext.externalSignalsApplied) {
      flags.push("external_signals_applied");
    }

    recommendations.push({
      platform: score.platform,
      action,
      actionStyle,
      reason,
      forecastContext,
      originalScore: score.score,
      adjustedScore,
      flags,
    });
  }

  // Re-sort by adjusted score
  recommendations.sort((a, b) => b.adjustedScore - a.adjustedScore);

  return recommendations;
}

/**
 * Check if forecast contradicts recommendation action
 *
 * Utility function to detect when historical performance
 * would suggest one action but forecast suggests another.
 */
export function detectForecastContradiction(
  historicalAction: "increase" | "maintain" | "decrease",
  forecastTrend: ForecastTrend
): boolean {
  // Contradiction: recommending increase when forecast shows decline
  if (historicalAction === "increase" && forecastTrend === "declining") {
    return true;
  }

  // Contradiction: recommending decrease when forecast shows increase
  if (historicalAction === "decrease" && forecastTrend === "increasing") {
    return true;
  }

  return false;
}

/**
 * Generate summary of forecast-aware recommendations
 *
 * Returns a high-level summary suitable for Essentials mode display.
 */
export function generateRecommendationSummary(
  recommendations: ForecastAwareRecommendation[]
): {
  topAction: ForecastAwareRecommendation | null;
  scaleCount: number;
  optimizeCount: number;
  monitorCount: number;
  reduceCount: number;
  summary: string;
} {
  const scaleCount = recommendations.filter(r => r.action === "scale").length;
  const optimizeCount = recommendations.filter(
    r => r.action === "optimize"
  ).length;
  const monitorCount = recommendations.filter(
    r => r.action === "monitor" || r.action === "test"
  ).length;
  const reduceCount = recommendations.filter(r => r.action === "reduce").length;

  // Find top actionable recommendation
  const topAction = recommendations.find(r => r.actionStyle.actionable) ?? null;

  // Generate summary
  let summary = "";
  if (scaleCount > 0) {
    summary = `${scaleCount} platform${scaleCount > 1 ? "s" : ""} ready to scale. `;
  }
  if (optimizeCount > 0) {
    summary += `${optimizeCount} need${optimizeCount === 1 ? "s" : ""} optimization. `;
  }
  if (reduceCount > 0) {
    summary += `${reduceCount} underperforming. `;
  }

  if (!summary) {
    summary = "All platforms performing within expectations.";
  }

  return {
    topAction,
    scaleCount,
    optimizeCount,
    monitorCount,
    reduceCount,
    summary: summary.trim(),
  };
}
