import React from "react";
import { TrendArrow } from "./TrendArrow";

export type PlatformMetrics = {
  platformName: string;
  platformIcon?: string; // emoji or SVG icon
  spend: number;
  clicks: number;
  conversions: number;
  roi?: number;
  roiTrend?: "up" | "down" | "neutral";
  roiChange?: number;
  performanceStatus: "excellent" | "good" | "ok" | "needs_attention";
  lastUpdated?: string;
};

interface PlatformComparisonCardProps {
  platform: PlatformMetrics;
  /** Show compact version for mobile */
  compact?: boolean;
}

/**
 * Platform Comparison Card Component
 *
 * Displays key metrics for a single ad platform (Facebook, Google, etc.)
 * in a card format suitable for Essentials/Simplified dashboard.
 *
 * Implements spec requirement: "Platform Summary Cards: e.g. Facebook, Instagram, Google"
 * With visual indicators of performance and trend highlights.
 */
export const PlatformComparisonCard: React.FC<PlatformComparisonCardProps> = ({
  platform,
  compact = false,
}) => {
  const getStatusColor = (status: PlatformMetrics["performanceStatus"]) => {
    switch (status) {
      case "excellent":
        return {
          bg: "bg-green-50",
          border: "border-green-200",
          badge: "bg-green-100 text-green-800",
          emoji: "🌟",
        };
      case "good":
        return {
          bg: "bg-blue-50",
          border: "border-blue-200",
          badge: "bg-blue-100 text-blue-800",
          emoji: "✅",
        };
      case "ok":
        return {
          bg: "bg-yellow-50",
          border: "border-yellow-200",
          badge: "bg-yellow-100 text-yellow-800",
          emoji: "⚡",
        };
      case "needs_attention":
        return {
          bg: "bg-red-50",
          border: "border-red-200",
          badge: "bg-red-100 text-red-800",
          emoji: "⚠️",
        };
    }
  };

  const statusColors = getStatusColor(platform.performanceStatus);
  const statusText = {
    excellent: "Doing great",
    good: "Good performance",
    ok: "Average",
    needs_attention: "Needs attention",
  };

  if (compact) {
    return (
      <div
        className={`${statusColors.bg} border-2 ${statusColors.border} rounded-lg p-3`}
      >
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-sm font-bold text-gray-900">
            {platform.platformIcon && (
              <span className="mr-1">{platform.platformIcon}</span>
            )}
            {platform.platformName}
          </h3>
          <span className="text-lg">{statusColors.emoji}</span>
        </div>

        <div className="space-y-1 text-xs text-gray-700">
          <div className="flex justify-between">
            <span className="text-gray-600">Spend:</span>
            <span className="font-semibold">
              ${platform.spend.toLocaleString()}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-600">Conversions:</span>
            <span className="font-semibold">{platform.conversions}</span>
          </div>
          {platform.roi !== undefined && (
            <div className="flex items-center justify-between">
              <span className="text-gray-600">ROI:</span>
              <span className="font-semibold">{platform.roi.toFixed(1)}x</span>
            </div>
          )}
        </div>

        <div className="mt-2 border-t border-gray-200 pt-2">
          <p
            className={`text-xs font-semibold ${statusColors.badge.replace("bg-", "text-").replace("100", "700").replace("text-", "bg-")}`}
          >
            {statusText[platform.performanceStatus]}
          </p>
        </div>
      </div>
    );
  }

  // Full card view
  return (
    <div
      className={`${statusColors.bg} border-2 ${statusColors.border} rounded-lg p-6 transition-shadow hover:shadow-lg`}
    >
      {/* Header */}
      <div className="mb-4 flex items-start justify-between">
        <div>
          <h3 className="text-lg font-bold text-gray-900">
            {platform.platformIcon && (
              <span className="mr-2 text-2xl">{platform.platformIcon}</span>
            )}
            {platform.platformName}
          </h3>
        </div>
        <div className="text-right">
          <span className="text-4xl">{statusColors.emoji}</span>
          <div
            className={`mt-2 rounded px-2 py-1 text-xs font-bold ${statusColors.badge}`}
          >
            {statusText[platform.performanceStatus]}
          </div>
        </div>
      </div>

      {/* Metrics Grid */}
      <div className="mb-4 grid grid-cols-2 gap-4">
        {/* Spend */}
        <div>
          <p className="mb-1 text-xs font-medium text-gray-600">Spend</p>
          <p className="text-2xl font-bold text-gray-900">
            ${platform.spend.toLocaleString()}
          </p>
        </div>

        {/* Clicks */}
        <div>
          <p className="mb-1 text-xs font-medium text-gray-600">Clicks</p>
          <p className="text-2xl font-bold text-gray-900">
            {platform.clicks.toLocaleString()}
          </p>
        </div>

        {/* Conversions */}
        <div>
          <p className="mb-1 text-xs font-medium text-gray-600">Conversions</p>
          <p className="text-2xl font-bold text-gray-900">
            {platform.conversions}
          </p>
        </div>

        {/* ROI */}
        {platform.roi !== undefined && (
          <div>
            <p className="mb-1 text-xs font-medium text-gray-600">ROI</p>
            <div className="flex items-baseline gap-2">
              <p className="text-2xl font-bold text-gray-900">
                {platform.roi.toFixed(1)}x
              </p>
              {platform.roiTrend && platform.roiChange !== undefined && (
                <TrendArrow
                  direction={platform.roiTrend}
                  percentage={platform.roiChange}
                  inline
                  size="sm"
                />
              )}
            </div>
          </div>
        )}
      </div>

      {/* Last Updated */}
      {platform.lastUpdated && (
        <p className="text-xs text-gray-500">
          Updated: {new Date(platform.lastUpdated).toLocaleDateString()}
        </p>
      )}
    </div>
  );
};

/**
 * Platform Comparison Grid Component
 * Displays multiple platforms for easy comparison
 */
interface PlatformComparisonGridProps {
  platforms: PlatformMetrics[];
  compact?: boolean;
}

export const PlatformComparisonGrid: React.FC<PlatformComparisonGridProps> = ({
  platforms,
  compact = false,
}) => {
  return (
    <div className="rounded-lg bg-white p-6 shadow">
      <h2 className="mb-2 text-xl font-semibold text-gray-800">
        📱 Platform Performance
      </h2>
      <p className="mb-6 text-sm text-gray-600">
        How each of your ad platforms is performing
      </p>

      <div
        className={`grid gap-4 ${
          compact
            ? "grid-cols-1 sm:grid-cols-2"
            : "grid-cols-1 md:grid-cols-2 lg:grid-cols-3"
        }`}
      >
        {platforms.map((platform, index) => (
          <PlatformComparisonCard
            key={`${platform.platformName}-${index}`}
            platform={platform}
            compact={compact}
          />
        ))}
      </div>
    </div>
  );
};
