/**
 * Confidence Score Adjustment Based on Forecast Accuracy
 *
 * REASONING:
 * Automatically adjusts forecast confidence scores based on historical
 * accuracy performance. If BenchBot's recent forecasts have been off,
 * confidence scores are penalized to reflect the uncertainty.
 *
 * DESIGN DECISIONS:
 * - Max penalty: 60% confidence reduction (down-weight by 0.6)
 * - MAPE penalty: Exponential function (MAPE/0.20)^1.25 to heavily penalize errors > 20%
 * - Coverage penalty: Asymmetric (under-coverage penalized more than over-coverage)
 * - Integration with reliability warnings: Cap at 60 instead of penalizing when unreliable
 * - Winsorization: Prevent single outliers from tanking confidence
 *
 * FORMULA:
 * penMAPE = min(1, (MAPE / 0.20)^1.25)
 * penCov = cov == null ? 0 : (covGap < 0 ? min(0.25, |covGap|*0.8) : max(-0.10, -covGap*0.5))
 * penalty = clamp((0.7 * penMAPE) + (0.3 * max(0, penCov)), 0, 1)
 * adjustedScore = round(baseScore * (1 - 0.6*penalty))
 *
 * INTEGRATION WITH RELIABILITY WARNINGS:
 * - If reliability is low (warnings present), cap confidence at 60 instead of penalizing
 * - This prevents double-penalization when data is unreliable
 * - Accuracy penalties only apply when data is reliable but forecasts are inaccurate
 */

import {
  ForecastAccuracySummary,
  ConfidenceCalibration,
} from "./forecast-accuracy-types";

const TARGET_COVERAGE = 0.8; // Target 80% interval coverage

/**
 * Clamp a value between min and max
 */
function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Compute MAPE penalty component
 *
 * REASONING:
 * Exponential penalty function heavily penalizes MAPE > 20%.
 * Uses 1.25 exponent to create steeper curve for high errors.
 *
 * RETURNS:
 * - 0.0: Perfect accuracy (MAPE = 0)
 * - 0.5: Moderate error (MAPE = 14%)
 * - 1.0: High error (MAPE ≥ 20%)
 */
function computeMAPEPenalty(mape: number): number {
  if (mape === null || mape === undefined || Number.isNaN(mape) || mape < 0) {
    return 0;
  }

  // Exponential penalty: (MAPE / 0.20)^1.25
  const penalty = Math.pow(mape / 0.2, 1.25);

  // Cap at 1.0 (max penalty)
  return Math.min(1.0, penalty);
}

/**
 * Compute coverage penalty component
 *
 * REASONING:
 * Asymmetric penalty function:
 * - Under-coverage (< 80%): Penalized heavily (intervals too narrow)
 * - Over-coverage (> 80%): Rewarded slightly (intervals appropriately wide)
 *
 * FORMULA:
 * covGap = coverage - 0.80
 * if covGap < 0: penalty = min(0.25, |covGap| * 0.8)  // Under-coverage
 * if covGap > 0: penalty = max(-0.10, -covGap * 0.5)  // Over-coverage (negative = reward)
 *
 * RETURNS:
 * - -0.10 to 0.25: Penalty or reward based on coverage gap
 */
function computeCoveragePenalty(coverage: number | null): number {
  if (coverage === null || coverage === undefined || Number.isNaN(coverage)) {
    return 0;
  }

  const covGap = coverage - TARGET_COVERAGE;

  if (covGap < 0) {
    // Under-coverage: intervals too narrow → penalize
    return Math.min(0.25, Math.abs(covGap) * 0.8);
  } else {
    // Over-coverage: intervals appropriately wide → small reward
    return Math.max(-0.1, -covGap * 0.5);
  }
}

/**
 * Compute overall confidence penalty
 *
 * REASONING:
 * Weighted combination of MAPE and coverage penalties:
 * - 70% weight on MAPE (point forecast accuracy)
 * - 30% weight on coverage (interval calibration)
 *
 * RETURNS:
 * - 0.0: No penalty (perfect accuracy)
 * - 1.0: Max penalty (60% confidence reduction)
 */
export function computeOverallPenalty(
  mape: number,
  coverage: number | null
): number {
  const penMAPE = computeMAPEPenalty(mape);
  const penCov = computeCoveragePenalty(coverage);

  // Weighted combination: 70% MAPE, 30% coverage (non-negative)
  const penalty = 0.7 * penMAPE + 0.3 * Math.max(0, penCov);

  // Clamp to [0, 1]
  return clamp(penalty, 0, 1);
}

/**
 * Adjust confidence score based on accuracy summary
 *
 * REASONING:
 * Main function to apply accuracy-based confidence adjustment.
 * Integrates with reliability warnings to prevent double-penalization.
 *
 * PARAMETERS:
 * - baseScore: Original confidence score (0-100)
 * - accuracySummary: Historical accuracy stats (MAPE, coverage, etc.)
 * - reliabilityWarnings: Optional warnings from Spec #1 (low data quality)
 *
 * LOGIC:
 * 1. If reliability warnings present → cap confidence at 60 (don't penalize further)
 * 2. If no accuracy data → return baseScore unchanged
 * 3. Otherwise → compute penalty and apply 60% max reduction
 *
 * RETURNS:
 * - ConfidenceCalibration object with adjusted score and diagnostic details
 */
export function adjustConfidence(
  baseScore: number,
  accuracySummary: ForecastAccuracySummary | null,
  reliabilityWarnings?: string[]
): ConfidenceCalibration {
  // Validate base score
  if (baseScore < 0 || baseScore > 100 || isNaN(baseScore)) {
    throw new Error(
      `Invalid baseScore: ${baseScore}. Must be between 0 and 100.`
    );
  }

  // Case 1: Reliability warnings present → cap at 60 instead of penalizing
  if (reliabilityWarnings && reliabilityWarnings.length > 0) {
    const cappedScore = Math.min(baseScore, 60);

    return {
      baseScore,
      adjustedScore: cappedScore,
      penalty: 0, // No accuracy penalty when data is unreliable
      mapePenalty: 0,
      coveragePenalty: 0,
      recentMAPE: null,
      recentCoverage: null,
      sampleCount: 0,
      reliabilityWarnings,
      reliabilityCapped: cappedScore < baseScore,
    };
  }

  // Case 2: No accuracy data → return baseScore unchanged
  if (!accuracySummary || accuracySummary.sampleCount === 0) {
    return {
      baseScore,
      adjustedScore: baseScore,
      penalty: 0,
      mapePenalty: 0,
      coveragePenalty: 0,
      recentMAPE: null,
      recentCoverage: null,
      sampleCount: 0,
    };
  }

  // Case 3: Accuracy data available → compute penalty
  const mape = accuracySummary.avgMAPE;
  const coverage = accuracySummary.avgCoverage;

  const penMAPE = computeMAPEPenalty(mape);
  const penCov = computeCoveragePenalty(coverage);
  const penalty = computeOverallPenalty(mape, coverage);

  // Apply 60% max reduction
  const adjustedScore = Math.round(baseScore * (1 - 0.6 * penalty));

  return {
    baseScore,
    adjustedScore,
    penalty,
    mapePenalty: penMAPE,
    coveragePenalty: penCov,
    recentMAPE: mape,
    recentCoverage: coverage,
    sampleCount: accuracySummary.sampleCount,
  };
}

/**
 * Get human-readable explanation of confidence adjustment
 *
 * REASONING:
 * Provides user-friendly explanation of why confidence was adjusted.
 * Helps build trust and transparency in the forecasting system.
 *
 * RETURNS:
 * - String explaining the adjustment (or null if no adjustment)
 */
export function getConfidenceExplanation(
  calibration: ConfidenceCalibration
): string | null {
  // Case 1: Capped due to reliability warnings
  if (calibration.reliabilityCapped && calibration.reliabilityWarnings) {
    const warningsList = calibration.reliabilityWarnings.join(", ");
    return `Confidence capped at 60 due to data quality concerns: ${warningsList}`;
  }

  // Case 2: No adjustment
  if (calibration.penalty === 0) {
    return null;
  }

  // Case 3: Accuracy-based adjustment
  const reduction = calibration.baseScore - calibration.adjustedScore;
  const mapePercent =
    calibration.recentMAPE !== null && calibration.recentMAPE !== undefined
      ? (calibration.recentMAPE * 100).toFixed(1)
      : "N/A";
  const coveragePercent =
    calibration.recentCoverage !== null &&
    calibration.recentCoverage !== undefined
      ? (calibration.recentCoverage * 100).toFixed(0)
      : "N/A";

  let explanation = `Confidence reduced by ${reduction} points based on recent forecast accuracy: `;
  explanation += `MAPE = ${mapePercent}%, Coverage = ${coveragePercent}% `;
  explanation += `(from ${calibration.sampleCount} recent forecasts).`;

  return explanation;
}

/**
 * Compute confidence badge label based on adjusted score
 *
 * REASONING:
 * Provides simple visual indicator of confidence level.
 *
 * RETURNS:
 * - "high": Score ≥ 70
 * - "medium": Score 40-69
 * - "low": Score < 40
 */
export function getConfidenceBadge(score: number): "high" | "medium" | "low" {
  if (score >= 70) return "high";
  if (score >= 40) return "medium";
  return "low";
}

/**
 * Format confidence score for display
 *
 * REASONING:
 * Consistent formatting of confidence scores across UI.
 *
 * RETURNS:
 * - "85 (high)" - for high confidence
 * - "55 (medium)" - for medium confidence
 * - "30 (low)" - for low confidence
 */
export function formatConfidence(score: number): string {
  const badge = getConfidenceBadge(score);
  return `${score} (${badge})`;
}
