/**
 * AccuracyChip Component - Displays forecast accuracy metrics
 *
 * REASONING:
 * Shows historical accuracy performance (MAPE) and last updated timestamp
 * for forecasting models. Provides transparency into forecast quality.
 *
 * DESIGN DECISIONS:
 * - Color-coded MAPE badges (green/yellow/red based on accuracy)
 * - Tooltip showing sample count and last updated date
 * - Compact design suitable for inline display
 * - Only shown when accuracy data is available (4+ samples)
 */

import React, { useState } from "react";
import { ForecastAccuracySummary } from "../lib/forecast-accuracy-types";

interface AccuracyChipProps {
  accuracySummary: ForecastAccuracySummary | null;
  className?: string;
}

/**
 * Get color classes based on MAPE value
 *
 * REASONING:
 * - MAPE < 15%: Excellent accuracy (green)
 * - MAPE 15-30%: Good accuracy (yellow)
 * - MAPE > 30%: Poor accuracy (red)
 */
const getMAPEColor = (mape: number): string => {
  if (mape < 0.15) return "bg-green-100 text-green-800 border-green-300";
  if (mape < 0.3) return "bg-yellow-100 text-yellow-800 border-yellow-300";
  return "bg-red-100 text-red-800 border-red-300";
};

/**
 * Get label for MAPE value
 */
const getMAPELabel = (mape: number): string => {
  if (mape < 0.15) return "Excellent";
  if (mape < 0.3) return "Good";
  return "Needs Improvement";
};

export const AccuracyChip: React.FC<AccuracyChipProps> = ({
  accuracySummary,
  className = "",
}) => {
  const [showTooltip, setShowTooltip] = useState(false);

  // Don't render if no accuracy data available
  if (!accuracySummary || accuracySummary.sampleCount === 0) {
    return null;
  }

  const mapePercent = (accuracySummary.avgMAPE * 100).toFixed(1);
  const daysAgo = Math.floor(
    (Date.now() - new Date(accuracySummary.lastUpdated).getTime()) /
      (1000 * 60 * 60 * 24)
  );

  return (
    <div
      className={`relative inline-flex ${className}`}
      onMouseEnter={() => setShowTooltip(true)}
      onMouseLeave={() => setShowTooltip(false)}
    >
      <div
        className={`flex items-center space-x-1 rounded-full border px-2 py-1 text-xs font-medium ${getMAPEColor(accuracySummary.avgMAPE)}`}
      >
        <span>📊</span>
        <span>MAPE {mapePercent}%</span>
      </div>

      {/* Tooltip */}
      {showTooltip && (
        <div className="absolute bottom-full left-1/2 z-50 mb-2 -translate-x-1/2 transform">
          <div className="rounded-lg border border-gray-200 bg-white p-3 shadow-lg">
            <div className="mb-2 text-xs font-semibold text-gray-900">
              Forecast Accuracy
            </div>
            <div className="space-y-1 text-xs text-gray-600">
              <div className="flex justify-between space-x-4">
                <span>Quality:</span>
                <span className="font-medium">
                  {getMAPELabel(accuracySummary.avgMAPE)}
                </span>
              </div>
              <div className="flex justify-between space-x-4">
                <span>Samples:</span>
                <span className="font-medium">
                  {accuracySummary.sampleCount}
                </span>
              </div>
              <div className="flex justify-between space-x-4">
                <span>Coverage:</span>
                <span className="font-medium">
                  {(accuracySummary.avgCoverage * 100).toFixed(0)}%
                </span>
              </div>
              <div className="flex justify-between space-x-4">
                <span>Updated:</span>
                <span className="font-medium">
                  {daysAgo === 0 ? "Today" : `${daysAgo}d ago`}
                </span>
              </div>
            </div>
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
