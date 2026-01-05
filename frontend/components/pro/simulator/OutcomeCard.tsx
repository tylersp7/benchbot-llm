/**
 * Outcome Card Component
 *
 * Displays projected outcomes for a single platform.
 * Shows conversions, CPA, ROAS with delta badges and confidence indicator.
 */

import React from "react";
import type { ProjectedOutcome } from "@/types/budget-simulator";

const PLATFORM_ICONS: Record<string, string> = {
  google_ads: "🔍",
  meta_ads: "📘",
  facebook_ads: "📘",
  instagram_ads: "📸",
  tiktok_ads: "🎵",
  linkedin_ads: "💼",
  microsoft_ads: "🪟",
  amazon_ads: "📦",
  pinterest_ads: "📌",
  snapchat_ads: "👻",
  reddit_ads: "🤖",
  twitter_ads: "🐦",
  youtube_ads: "▶️",
};

function formatPlatformName(platform: string): string {
  return platform
    .replace(/_ads$/, "")
    .replace(/_/g, " ")
    .split(" ")
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

interface OutcomeCardProps {
  outcome: ProjectedOutcome;
}

export function OutcomeCard({ outcome }: OutcomeCardProps) {
  const icon = PLATFORM_ICONS[outcome.platform] || "📊";
  const name = formatPlatformName(outcome.platform);

  // Confidence badge color
  const confidenceColor =
    outcome.confidence >= 0.7
      ? "bg-green-100 text-green-700"
      : outcome.confidence >= 0.5
        ? "bg-yellow-100 text-yellow-700"
        : "bg-red-100 text-red-700";

  // Delta badge helper
  const DeltaBadge = ({
    value,
    percent,
    invert = false,
  }: {
    value: number;
    percent?: number;
    invert?: boolean;
  }) => {
    const isPositive = invert ? value < 0 : value > 0;
    const isNegative = invert ? value > 0 : value < 0;

    if (Math.abs(value) < 0.01) return null;

    return (
      <span
        className={`rounded px-1.5 py-0.5 text-xs ${
          isPositive
            ? "bg-green-100 text-green-700"
            : isNegative
              ? "bg-red-100 text-red-700"
              : "bg-gray-100 text-gray-600"
        }`}
      >
        {isPositive ? "+" : ""}
        {percent !== undefined ? `${percent.toFixed(1)}%` : value.toFixed(0)}
      </span>
    );
  };

  return (
    <div className="rounded-lg border border-gray-200 bg-gray-50 p-4">
      {/* Header */}
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-lg">{icon}</span>
          <span className="font-medium text-gray-900">{name}</span>
        </div>
        <span className={`rounded-full px-2 py-0.5 text-xs ${confidenceColor}`}>
          {(outcome.confidence * 100).toFixed(0)}% conf.
        </span>
      </div>

      {/* Metrics */}
      <div className="space-y-2">
        {/* Conversions */}
        <div className="flex items-center justify-between">
          <span className="text-sm text-gray-600">Conversions</span>
          <div className="flex items-center gap-2">
            <span className="font-semibold text-gray-900">
              {outcome.projectedConversions.toLocaleString(undefined, {
                maximumFractionDigits: 0,
              })}
            </span>
            <DeltaBadge
              value={outcome.deltaConversions}
              percent={outcome.deltaConversionsPercent}
            />
          </div>
        </div>

        {/* CPA */}
        <div className="flex items-center justify-between">
          <span className="text-sm text-gray-600">CPA</span>
          <div className="flex items-center gap-2">
            <span className="font-semibold text-gray-900">
              $
              {outcome.projectedCPA.toLocaleString(undefined, {
                maximumFractionDigits: 2,
              })}
            </span>
            <DeltaBadge value={outcome.deltaCPA} invert />
          </div>
        </div>

        {/* ROAS */}
        <div className="flex items-center justify-between">
          <span className="text-sm text-gray-600">ROAS</span>
          <div className="flex items-center gap-2">
            <span className="font-semibold text-gray-900">
              {outcome.projectedROAS.toFixed(2)}x
            </span>
            <DeltaBadge value={outcome.deltaROAS} />
          </div>
        </div>
      </div>

      {/* Warnings */}
      {outcome.warnings.length > 0 && (
        <div className="mt-3 border-t border-gray-200 pt-3">
          {outcome.warnings.map((warning, idx) => (
            <p key={idx} className="text-xs text-yellow-700">
              ⚠️ {warning}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

export default OutcomeCard;
