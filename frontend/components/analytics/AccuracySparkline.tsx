/**
 * Forecast Accuracy Sparkline Component (Spec #4)
 *
 * REASONING:
 * Visualizes forecast accuracy trends at a glance using sparklines.
 * Provides quick visual feedback on model performance without cluttering the UI.
 *
 * DESIGN DECISIONS:
 * - Minimal SVG-based sparkline (60x20px) for inline use
 * - Color-coded badge (green/yellow/red) for quick assessment
 * - Hover tooltip shows detailed values
 * - Automatic data fetching with SWR for caching
 * - Graceful loading and error states
 *
 * USAGE:
 * ```tsx
 * <AccuracySparkline metric="leads" window={8} />
 * ```
 */

"use client";

import React, { useState } from "react";
import useSWR from "swr";

interface AccuracyPoint {
  computedAt: string;
  smape: number | null;
  coverage: number | null;
}

interface AccuracySummaryData {
  metric: string;
  window: number;
  count: number;
  points: AccuracyPoint[];
  badge: "good" | "fair" | "poor" | "unknown";
  averageSmape: number | null;
  averageCoverage: number | null;
}

interface AccuracySparklineProps {
  metric: "leads" | "conversions" | "spend";
  window?: number;
  orgId?: string;
  className?: string;
  showBadge?: boolean;
  showMetrics?: boolean;
}

const fetcher = (url: string) => fetch(url).then(res => res.json());

/**
 * Badge styling by classification
 */
const BADGE_STYLES = {
  good: "bg-green-100 text-green-800 border-green-200",
  fair: "bg-yellow-100 text-yellow-800 border-yellow-200",
  poor: "bg-red-100 text-red-800 border-red-200",
  unknown: "bg-gray-100 text-gray-600 border-gray-200",
};

const BADGE_LABELS = {
  good: "Good",
  fair: "Fair",
  poor: "Poor",
  unknown: "No Data",
};

/**
 * Generate SVG path for sparkline
 *
 * REASONING:
 * Uses SVG path with smooth curves for a clean, professional look.
 * Auto-scales to fit data range while maintaining visual clarity.
 */
function generateSparklinePath(
  points: number[],
  width: number,
  height: number,
  padding: number = 2
): string {
  if (points.length === 0) return "";

  const min = Math.min(...points);
  const max = Math.max(...points);
  const range = max - min || 1; // Prevent division by zero

  const xStep = (width - 2 * padding) / (points.length - 1 || 1);
  const yScale = (height - 2 * padding) / range;

  const pathPoints = points.map((value, index) => {
    const x = padding + index * xStep;
    const y = height - padding - (value - min) * yScale;
    return { x, y };
  });

  if (pathPoints.length === 0) return "";

  // Start path
  const firstPoint = pathPoints[0];
  if (!firstPoint) {
    return "";
  }

  let path = `M ${firstPoint.x} ${firstPoint.y}`;

  // Draw lines to each point
  for (let i = 1; i < pathPoints.length; i++) {
    const point = pathPoints[i];
    if (!point) continue;
    path += ` L ${point.x} ${point.y}`;
  }

  return path;
}

/**
 * AccuracySparkline Component
 */
export default function AccuracySparkline({
  metric,
  window = 8,
  orgId,
  className = "",
  showBadge = true,
  showMetrics = true,
}: AccuracySparklineProps) {
  const [hoveredPoint, setHoveredPoint] = useState<number | null>(null);

  // Build API URL
  const params = new URLSearchParams({
    metric,
    window: window.toString(),
    ...(orgId && { orgId }),
  });
  const apiUrl = `/api/accuracy/summary?${params}`;

  // Fetch data with SWR (auto-caching + revalidation)
  const { data, error, isLoading } = useSWR<AccuracySummaryData>(
    apiUrl,
    fetcher,
    {
      refreshInterval: 60000, // Refresh every minute
      revalidateOnFocus: false,
    }
  );

  // Loading state
  if (isLoading) {
    return (
      <div className={`flex items-center gap-2 ${className}`}>
        <div className="h-5 w-16 animate-pulse rounded bg-gray-200"></div>
        {showBadge && (
          <div className="h-5 w-12 animate-pulse rounded bg-gray-200"></div>
        )}
      </div>
    );
  }

  // Error state
  if (error || !data) {
    return (
      <div
        className={`flex items-center gap-2 text-xs text-gray-500 ${className}`}
      >
        <span>No accuracy data</span>
      </div>
    );
  }

  // No data state
  if (data.count === 0) {
    return (
      <div className={`flex items-center gap-2 ${className}`}>
        {showBadge && (
          <span
            className={`rounded border px-2 py-0.5 text-xs font-medium ${BADGE_STYLES.unknown}`}
          >
            {BADGE_LABELS.unknown}
          </span>
        )}
        <span className="text-xs text-gray-500">No samples yet</span>
      </div>
    );
  }

  // Extract sMAPE values for sparkline (primary metric)
  const smapeValues = data.points
    .map(point => (typeof point.smape === "number" ? point.smape : undefined))
    .filter((value): value is number => typeof value === "number");

  // Sparkline dimensions
  const sparklineWidth = 60;
  const sparklineHeight = 20;

  return (
    <div className={`flex items-center gap-2 ${className}`} data-pdf-exclude>
      {/* Badge */}
      {showBadge && (
        <span
          className={`rounded border px-2 py-0.5 text-xs font-medium ${BADGE_STYLES[data.badge]}`}
          title={`Badge based on avg sMAPE: ${data.averageSmape ?? "N/A"}%, coverage: ${data.averageCoverage ?? "N/A"}%`}
        >
          {BADGE_LABELS[data.badge]}
        </span>
      )}

      {/* Sparkline SVG */}
      {smapeValues.length > 0 && (
        <div className="group relative">
          <svg
            width={sparklineWidth}
            height={sparklineHeight}
            className="inline-block"
            role="img"
            aria-label={`Accuracy trend for ${metric}`}
          >
            {/* Background */}
            <rect
              x="0"
              y="0"
              width={sparklineWidth}
              height={sparklineHeight}
              fill="transparent"
              stroke="#e5e7eb"
              strokeWidth="1"
              rx="2"
            />

            {/* Sparkline path */}
            <path
              d={generateSparklinePath(
                smapeValues,
                sparklineWidth,
                sparklineHeight
              )}
              fill="none"
              stroke={
                data.badge === "good"
                  ? "#10b981"
                  : data.badge === "fair"
                    ? "#f59e0b"
                    : "#ef4444"
              }
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Data points */}
            {smapeValues.map((value, index) => {
              const min = Math.min(...smapeValues);
              const max = Math.max(...smapeValues);
              const range = max - min || 1;
              const xStep =
                (sparklineWidth - 4) / (smapeValues.length - 1 || 1);
              const yScale = (sparklineHeight - 4) / range;
              const x = 2 + index * xStep;
              const y = sparklineHeight - 2 - (value - min) * yScale;

              return (
                <circle
                  key={index}
                  cx={x}
                  cy={y}
                  r={hoveredPoint === index ? 2.5 : 1.5}
                  fill={
                    data.badge === "good"
                      ? "#10b981"
                      : data.badge === "fair"
                        ? "#f59e0b"
                        : "#ef4444"
                  }
                  className="transition-all duration-150"
                  onMouseEnter={() => setHoveredPoint(index)}
                  onMouseLeave={() => setHoveredPoint(null)}
                />
              );
            })}
          </svg>

          {/* Tooltip on hover */}
          {(() => {
            if (hoveredPoint === null) return null;
            const point = data.points[hoveredPoint];
            if (!point) return null;

            return (
              <div className="absolute bottom-full left-1/2 mb-2 -translate-x-1/2 whitespace-nowrap rounded bg-gray-900 px-2 py-1 text-xs text-white shadow-lg">
                <div>
                  sMAPE:{" "}
                  {typeof point.smape === "number"
                    ? `${point.smape.toFixed(1)}%`
                    : "N/A"}
                </div>
                <div>
                  Coverage:{" "}
                  {typeof point.coverage === "number"
                    ? `${point.coverage.toFixed(1)}%`
                    : "N/A"}
                </div>
                <div className="text-gray-400">
                  {new Date(point.computedAt).toLocaleDateString()}
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* Average metrics (optional) */}
      {showMetrics && data.averageSmape !== null && (
        <div className="text-xs text-gray-600">
          <span className="font-medium">{data.averageSmape.toFixed(1)}%</span>{" "}
          sMAPE
          {data.averageCoverage !== null && (
            <span className="ml-2">
              <span className="font-medium">
                {data.averageCoverage.toFixed(1)}%
              </span>{" "}
              coverage
            </span>
          )}
        </div>
      )}
    </div>
  );
}
