/**
 * ConfidenceBadge Component - Enhanced confidence display with calibration diagnostics
 *
 * REASONING:
 * Displays forecast confidence scores with detailed popover showing:
 * - Base confidence score
 * - Accuracy-based adjustments (MAPE and coverage penalties)
 * - Reliability warning caps
 * - Historical performance metrics
 *
 * DESIGN DECISIONS:
 * - Color-coded badges (high/medium/low confidence)
 * - Interactive popover with diagnostics on hover
 * - Shows penalty breakdown when accuracy adjustments applied
 * - Indicates reliability capping separately from accuracy penalties
 * - Compact inline display with detailed tooltip
 */

import React, { useState } from "react";
import { ConfidenceCalibration } from "../lib/forecast-accuracy-types";

interface ConfidenceBadgeProps {
  confidence: number; // 0-1 scale
  confidenceCal?: ConfidenceCalibration;
  className?: string;
}

/**
 * Get color classes based on confidence score
 *
 * REASONING:
 * - High (≥70): Green - Strong confidence
 * - Medium (40-69): Yellow - Moderate confidence
 * - Low (<40): Red - Weak confidence
 */
const getConfidenceColor = (score: number): string => {
  if (score >= 70) return "bg-green-100 text-green-800 border-green-300";
  if (score >= 40) return "bg-yellow-100 text-yellow-800 border-yellow-300";
  return "bg-red-100 text-red-800 border-red-300";
};

/**
 * Get label for confidence level
 */
const getConfidenceLabel = (score: number): string => {
  if (score >= 70) return "High";
  if (score >= 40) return "Medium";
  return "Low";
};

export const ConfidenceBadge: React.FC<ConfidenceBadgeProps> = ({
  confidence,
  confidenceCal,
  className = "",
}) => {
  const [showPopover, setShowPopover] = useState(false);

  // Convert to 0-100 scale
  const confidenceScore = Math.round(confidence * 100);
  const hasCalibration =
    confidenceCal && confidenceCal.baseScore !== confidenceCal.adjustedScore;

  return (
    <div
      className={`relative inline-flex ${className}`}
      onMouseEnter={() => setShowPopover(true)}
      onMouseLeave={() => setShowPopover(false)}
    >
      <div
        className={`flex items-center space-x-1 rounded border px-2 py-1 text-xs font-medium ${getConfidenceColor(confidenceScore)}`}
      >
        <span>{getConfidenceLabel(confidenceScore)}</span>
        {hasCalibration && <span className="ml-1">ⓘ</span>}
      </div>

      {/* Popover with calibration diagnostics */}
      {showPopover && confidenceCal && (
        <div className="absolute bottom-full left-1/2 z-50 mb-2 w-64 -translate-x-1/2 transform">
          <div className="rounded-lg border border-gray-200 bg-white p-4 shadow-lg">
            {/* Header */}
            <div className="mb-3 border-b border-gray-100 pb-2">
              <div className="text-sm font-semibold text-gray-900">
                Confidence Calibration
              </div>
              <div className="mt-1 flex items-center justify-between text-xs text-gray-500">
                <span>Score: {confidenceCal.adjustedScore}</span>
                <span
                  className={`rounded px-2 py-0.5 font-medium ${getConfidenceColor(confidenceCal.adjustedScore)}`}
                >
                  {getConfidenceLabel(confidenceCal.adjustedScore)}
                </span>
              </div>
            </div>

            {/* Reliability Capping */}
            {confidenceCal.reliabilityCapped && (
              <div className="mb-3 rounded border border-yellow-200 bg-yellow-50 p-2">
                <div className="mb-1 flex items-center text-xs font-medium text-yellow-800">
                  <span className="mr-1">⚠️</span>
                  Reliability Limited
                </div>
                <div className="text-xs text-yellow-700">
                  Confidence capped at 60 due to data quality issues
                </div>
                {confidenceCal.reliabilityWarnings &&
                  confidenceCal.reliabilityWarnings.length > 0 && (
                    <div className="mt-2 space-y-1">
                      {confidenceCal.reliabilityWarnings.map((warning, i) => (
                        <div
                          key={i}
                          className="flex items-start text-xs text-yellow-700"
                        >
                          <span className="mr-1">•</span>
                          <span className="font-mono">{warning}</span>
                        </div>
                      ))}
                    </div>
                  )}
              </div>
            )}

            {/* Accuracy Adjustment */}
            {!confidenceCal.reliabilityCapped && confidenceCal.penalty > 0 && (
              <div className="mb-3 space-y-2">
                <div className="text-xs font-medium text-gray-700">
                  Accuracy-Based Adjustment
                </div>

                {/* Base → Adjusted Score */}
                <div className="flex items-center justify-between text-xs">
                  <span className="text-gray-500">Base Score:</span>
                  <span className="font-medium text-gray-900">
                    {confidenceCal.baseScore}
                  </span>
                </div>

                {/* Penalty Breakdown */}
                <div className="rounded border border-gray-200 bg-gray-50 p-2 text-xs">
                  <div className="mb-1 font-medium text-gray-700">
                    Penalty Factors:
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between">
                      <span className="text-gray-600">MAPE Penalty:</span>
                      <span className="font-medium text-red-600">
                        -{(confidenceCal.mapePenalty * 100).toFixed(1)}%
                      </span>
                    </div>
                    {confidenceCal.coveragePenalty !== 0 && (
                      <div className="flex justify-between">
                        <span className="text-gray-600">Coverage Penalty:</span>
                        <span
                          className={`font-medium ${confidenceCal.coveragePenalty > 0 ? "text-red-600" : "text-green-600"}`}
                        >
                          {confidenceCal.coveragePenalty > 0 ? "-" : "+"}
                          {Math.abs(
                            confidenceCal.coveragePenalty * 100
                          ).toFixed(1)}
                          %
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between border-t border-gray-300 pt-1">
                      <span className="font-medium text-gray-700">
                        Total Penalty:
                      </span>
                      <span className="font-medium text-red-600">
                        -{(confidenceCal.penalty * 100).toFixed(1)}%
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-gray-200 pt-2 text-xs">
                  <span className="text-gray-500">Adjusted Score:</span>
                  <span className="font-semibold text-gray-900">
                    {confidenceCal.adjustedScore}
                  </span>
                </div>
              </div>
            )}

            {/* Historical Performance */}
            {confidenceCal.sampleCount > 0 && (
              <div className="space-y-1 border-t border-gray-100 pt-2 text-xs">
                <div className="font-medium text-gray-700">
                  Historical Performance
                </div>
                <div className="space-y-1 text-gray-600">
                  <div className="flex justify-between">
                    <span>Avg MAPE:</span>
                    <span className="font-medium">
                      {confidenceCal.recentMAPE !== null
                        ? `${(confidenceCal.recentMAPE * 100).toFixed(1)}%`
                        : "N/A"}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Avg Coverage:</span>
                    <span className="font-medium">
                      {confidenceCal.recentCoverage !== null
                        ? `${(confidenceCal.recentCoverage * 100).toFixed(0)}%`
                        : "N/A"}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Sample Count:</span>
                    <span className="font-medium">
                      {confidenceCal.sampleCount}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* No Adjustments */}
            {!confidenceCal.reliabilityCapped &&
              confidenceCal.penalty === 0 &&
              confidenceCal.sampleCount === 0 && (
                <div className="rounded border border-blue-100 bg-blue-50 p-2 text-xs text-blue-700">
                  No historical accuracy data yet. Confidence based on
                  statistical model only.
                </div>
              )}

            {/* Tooltip arrow */}
            <div className="absolute left-1/2 top-full -translate-x-1/2 transform">
              <div className="border-4 border-x-transparent border-b-transparent border-t-white"></div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
