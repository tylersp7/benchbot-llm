/**
 * Allocation Slider Component
 *
 * Budget slider for a single platform with visual feedback.
 * Shows current vs proposed budget with change percentage.
 */

import React, { useMemo } from "react";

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

interface AllocationSliderProps {
  platform: string;
  currentBudget: number;
  proposedBudget: number;
  totalBudget: number;
  onChange: (value: number) => void;
}

export function AllocationSlider({
  platform,
  currentBudget,
  proposedBudget,
  totalBudget,
  onChange,
}: AllocationSliderProps) {
  const icon = PLATFORM_ICONS[platform] || "📊";
  const name = formatPlatformName(platform);

  const changePercent = useMemo(() => {
    if (currentBudget === 0) return 0;
    return ((proposedBudget - currentBudget) / currentBudget) * 100;
  }, [currentBudget, proposedBudget]);

  const currentShare = useMemo(() => {
    if (totalBudget === 0) return 0;
    return (currentBudget / totalBudget) * 100;
  }, [currentBudget, totalBudget]);

  const proposedShare = useMemo(() => {
    if (totalBudget === 0) return 0;
    return (proposedBudget / totalBudget) * 100;
  }, [proposedBudget, totalBudget]);

  // Max slider value is 3x current budget or $50k, whichever is larger
  const maxBudget = Math.max(currentBudget * 3, 50000, proposedBudget * 1.5);

  const hasChange = Math.abs(changePercent) > 0.5;

  return (
    <div className="rounded-lg bg-gray-50 p-4 transition-colors hover:bg-gray-100">
      {/* Platform header */}
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-xl">{icon}</span>
          <span className="font-medium text-gray-900">{name}</span>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <span className="text-gray-500">
            Current: $
            {currentBudget.toLocaleString(undefined, {
              maximumFractionDigits: 0,
            })}
          </span>
          {hasChange && (
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                changePercent > 0
                  ? "bg-green-100 text-green-700"
                  : "bg-red-100 text-red-700"
              }`}
            >
              {changePercent > 0 ? "+" : ""}
              {changePercent.toFixed(1)}%
            </span>
          )}
        </div>
      </div>

      {/* Slider row */}
      <div className="flex items-center gap-4">
        {/* Budget share bar */}
        <div className="h-2 w-16 overflow-hidden rounded-full bg-gray-200">
          <div
            className="h-full bg-blue-500 transition-all duration-200"
            style={{ width: `${Math.min(proposedShare, 100)}%` }}
          />
        </div>

        {/* Slider */}
        <input
          type="range"
          min={0}
          max={maxBudget}
          step={100}
          value={proposedBudget}
          onChange={e => onChange(parseFloat(e.target.value))}
          className="h-2 flex-1 cursor-pointer appearance-none rounded-lg bg-gray-200 accent-blue-600"
        />

        {/* Budget input */}
        <div className="relative">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-400">
            $
          </span>
          <input
            type="number"
            min={0}
            max={maxBudget}
            step={100}
            value={Math.round(proposedBudget)}
            onChange={e =>
              onChange(Math.max(0, parseFloat(e.target.value) || 0))
            }
            className="w-28 rounded-lg border border-gray-300 py-1.5 pl-6 pr-2 text-right text-sm"
          />
        </div>
      </div>

      {/* Share labels */}
      <div className="mt-2 flex items-center justify-between text-xs text-gray-500">
        <span>Share: {proposedShare.toFixed(1)}%</span>
        {hasChange && (
          <span>
            {changePercent > 0 ? "↑" : "↓"} $
            {Math.abs(proposedBudget - currentBudget).toLocaleString(
              undefined,
              {
                maximumFractionDigits: 0,
              }
            )}
          </span>
        )}
      </div>
    </div>
  );
}

export default AllocationSlider;
