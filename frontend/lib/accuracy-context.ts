/**
 * Accuracy Context - Provides forecast accuracy metrics for guidance
 *
 * Fetches and computes accuracy context to inform priority-based guidance.
 * This module bridges the accuracy reporting system with the guidance system.
 *
 * @see types/accuracy-report.ts - Accuracy metric types
 * @see lib/priority-types.ts - Priority type definitions
 */

import type { ConfidenceLevel } from "./priority-types";
import type { AccuracyBadge, AccuracyTrend } from "@/types/accuracy-report";

/**
 * Accuracy context for guidance decisions
 */
export interface AccuracyContext {
  /** Forecast metric type */
  metric: "leads" | "conversions" | "revenue";
  /** Overall accuracy badge */
  smapeBadge: AccuracyBadge;
  /** Current sMAPE value (percentage) */
  currentSmape: number;
  /** Average interval coverage (percentage) */
  avgCoverage: number;
  /** Accuracy trend over time */
  trend: AccuracyTrend;
  /** Derived confidence level for guidance */
  confidenceLevel: ConfidenceLevel;
  /** Number of samples used */
  sampleCount: number;
  /** Window period in days */
  windowDays: number;
  /** Timestamp when context was computed */
  computedAt: string;
}

/**
 * Thresholds for accuracy-based confidence calculation
 */
const ACCURACY_THRESHOLDS = {
  smape: {
    good: 20, // sMAPE < 20% = good accuracy
    fair: 40, // sMAPE < 40% = fair accuracy
  },
  coverage: {
    min: 70, // Minimum acceptable coverage
    target: 85, // Target coverage
    max: 95, // Maximum before overfitting concern
  },
  sampleCount: {
    minimum: 10, // Minimum samples for any confidence
    medium: 30, // Samples needed for medium confidence
    high: 60, // Samples needed for high confidence
  },
};

/**
 * Compute confidence level from accuracy metrics
 *
 * Uses a combination of sMAPE badge, coverage, and sample count
 * to determine overall confidence in forecasts.
 */
export function computeConfidenceLevel(
  smapeBadge: AccuracyBadge,
  coverage: number,
  sampleCount: number
): ConfidenceLevel {
  // Insufficient samples = unknown confidence
  if (sampleCount < ACCURACY_THRESHOLDS.sampleCount.minimum) {
    return "unknown";
  }

  // Poor accuracy = low confidence
  if (smapeBadge === "poor" || smapeBadge === "unknown") {
    return "low";
  }

  // Good accuracy with sufficient samples = high confidence
  if (
    smapeBadge === "good" &&
    sampleCount >= ACCURACY_THRESHOLDS.sampleCount.high &&
    coverage >= ACCURACY_THRESHOLDS.coverage.min &&
    coverage <= ACCURACY_THRESHOLDS.coverage.max
  ) {
    return "high";
  }

  // Fair accuracy or moderate samples = medium confidence
  if (
    (smapeBadge === "good" || smapeBadge === "fair") &&
    sampleCount >= ACCURACY_THRESHOLDS.sampleCount.medium
  ) {
    return "medium";
  }

  // Default to low confidence
  return "low";
}

/**
 * Calculate accuracy badge from sMAPE and coverage
 * (Matches logic from accuracy report system)
 */
export function calculateBadge(smape: number, coverage: number): AccuracyBadge {
  const smapeGood = smape < ACCURACY_THRESHOLDS.smape.good;
  const smapeFair = smape < ACCURACY_THRESHOLDS.smape.fair;
  const coverageGood =
    coverage >= ACCURACY_THRESHOLDS.coverage.min &&
    coverage <= ACCURACY_THRESHOLDS.coverage.max;
  const coverageFair = coverage >= ACCURACY_THRESHOLDS.coverage.min - 10;

  if (smapeGood && coverageGood) return "good";
  if (smapeFair && coverageFair) return "fair";
  return "poor";
}

/**
 * Calculate trend from sMAPE change
 */
export function calculateTrend(smapeChange: number | undefined): AccuracyTrend {
  if (smapeChange === undefined) return "stable";
  if (smapeChange < -5) return "improving"; // sMAPE decreased = improving
  if (smapeChange > 5) return "declining"; // sMAPE increased = declining
  return "stable";
}

/**
 * Build accuracy context from summary data
 *
 * This function takes raw accuracy data (typically from an API response)
 * and constructs a full AccuracyContext with computed confidence.
 */
export function buildAccuracyContext(data: {
  metric: "leads" | "conversions" | "revenue";
  currentSmape: number;
  avgCoverage: number;
  sampleCount: number;
  windowDays: number;
  smapeChange?: number;
}): AccuracyContext {
  const smapeBadge = calculateBadge(data.currentSmape, data.avgCoverage);
  const trend = calculateTrend(data.smapeChange);
  const confidenceLevel = computeConfidenceLevel(
    smapeBadge,
    data.avgCoverage,
    data.sampleCount
  );

  return {
    metric: data.metric,
    smapeBadge,
    currentSmape: data.currentSmape,
    avgCoverage: data.avgCoverage,
    trend,
    confidenceLevel,
    sampleCount: data.sampleCount,
    windowDays: data.windowDays,
    computedAt: new Date().toISOString(),
  };
}

/**
 * Create empty accuracy context (for when no data available)
 */
export function createEmptyAccuracyContext(
  metric: "leads" | "conversions" | "revenue"
): AccuracyContext {
  return {
    metric,
    smapeBadge: "unknown",
    currentSmape: 0,
    avgCoverage: 0,
    trend: "stable",
    confidenceLevel: "unknown",
    sampleCount: 0,
    windowDays: 30,
    computedAt: new Date().toISOString(),
  };
}

/**
 * Check if accuracy context indicates reliable forecasts
 */
export function isAccuracyReliable(context: AccuracyContext): boolean {
  return (
    context.confidenceLevel === "high" || context.confidenceLevel === "medium"
  );
}

/**
 * Get accuracy context description for display
 */
export function getAccuracyDescription(context: AccuracyContext): string {
  switch (context.confidenceLevel) {
    case "high":
      return "Forecast accuracy is excellent. Recommendations are highly reliable.";
    case "medium":
      return "Forecast accuracy is acceptable. Recommendations are moderately reliable.";
    case "low":
      return "Forecast accuracy is limited. Treat recommendations with caution.";
    case "unknown":
      return "Insufficient data to assess forecast accuracy.";
  }
}

/**
 * Get short accuracy warning if needed
 */
export function getAccuracyWarning(
  context: AccuracyContext
): string | undefined {
  if (context.confidenceLevel === "low") {
    return "Low forecast confidence - verify before acting";
  }
  if (context.confidenceLevel === "unknown") {
    return "Insufficient data for confident forecasts";
  }
  if (context.trend === "declining") {
    return "Forecast accuracy trending down";
  }
  return undefined;
}
