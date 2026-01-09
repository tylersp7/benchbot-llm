import React, { useState, useEffect } from "react";
import { track } from "../../lib/analytics";
import type { RecommendationCategory } from "../../types/simplified-dashboard";

export interface WeeklyTip {
  id: string | number;
  text: string;
  category?: RecommendationCategory;
  /** Optional action URL */
  actionUrl?: string;
  /** Why this tip is suggested */
  reason?: string;
}

interface WeeklyTipsBannerProps {
  /** List of 2-3 weekly tips to display */
  tips: WeeklyTip[];
  /** Callback when user dismisses the banner */
  onDismiss?: () => void;
  /** Title override */
  title?: string;
}

const categoryEmojis: Record<string, string> = {
  budget: "💰",
  creative: "🎨",
  targeting: "🎯",
  timing: "⏰",
  bidding: "📊",
  general: "💡",
  // V3: New recommendation types
  ab_test: "🧪",
  competitor: "👁️",
  landing_page: "📄",
  copy: "✍️",
  video: "🎬",
  audience: "👥",
};

/**
 * WeeklyTipsBanner Component
 *
 * Displays 2-3 auto-suggested weekly improvements at the top of the dashboard.
 * Per spec: "Auto-suggest 2-3 weekly improvements" with optional "Why?" tooltips.
 *
 * Examples:
 * - "Swap image on Instagram Ad #2"
 * - "Shift $20 budget from TikTok to Meta"
 * - "Try increasing your Instagram budget by 10%"
 */
export const WeeklyTipsBanner = ({
  tips,
  onDismiss,
  title = "This Week's Quick Wins",
}: WeeklyTipsBannerProps) => {
  const [isDismissed, setIsDismissed] = useState(false);
  const [expandedTipId, setExpandedTipId] = useState<string | number | null>(
    null
  );

  // Track banner view on mount
  useEffect(() => {
    if (tips && tips.length > 0) {
      track("weekly_tips_viewed", {
        tipCount: tips.length,
        tipIds: tips.map(t => t.id).join(","),
      });
    }
  }, [tips]);

  if (!tips || tips.length === 0 || isDismissed) return null;

  const handleDismiss = () => {
    track("weekly_tips_dismissed", {
      tipCount: tips.length,
    });
    setIsDismissed(true);
    onDismiss?.();
  };

  const handleTipClick = (tip: WeeklyTip) => {
    track("weekly_tip_clicked", {
      tipId: tip.id,
      text: tip.text,
      category: tip.category ?? "general",
    });
  };

  const handleWhyClick = (tip: WeeklyTip) => {
    const isExpanding = expandedTipId !== tip.id;
    if (isExpanding) {
      track("weekly_tip_why_clicked", {
        tipId: tip.id,
        text: tip.text,
      });
    }
    setExpandedTipId(isExpanding ? tip.id : null);
  };

  return (
    <div className="rounded-xl border border-blue-200 bg-gradient-to-r from-blue-50 to-indigo-50 p-4 shadow-sm sm:p-5">
      {/* Header */}
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="text-xl" role="img" aria-label="sparkles">
            ✨
          </span>
          <h3 className="text-base font-bold text-gray-900 sm:text-lg">
            {title}
          </h3>
        </div>
        <button
          onClick={handleDismiss}
          className="p-1 text-lg leading-none text-gray-400 hover:text-gray-600"
          aria-label="Dismiss tips"
        >
          &times;
        </button>
      </div>

      {/* Tips List */}
      <ul className="space-y-3">
        {tips.slice(0, 3).map((tip, index) => {
          const emoji = categoryEmojis[tip.category ?? "general"];
          const isExpanded = expandedTipId === tip.id;

          return (
            <li key={tip.id || index} className="flex flex-col">
              <div className="flex items-start gap-3">
                <span className="flex-shrink-0 text-lg">{emoji}</span>
                <div className="flex-grow">
                  <div className="flex flex-wrap items-center gap-2">
                    {tip.actionUrl ? (
                      <a
                        href={tip.actionUrl}
                        onClick={() => handleTipClick(tip)}
                        className="text-sm font-medium text-blue-700 hover:text-blue-900 hover:underline sm:text-base"
                      >
                        {tip.text}
                      </a>
                    ) : (
                      <span className="text-sm font-medium text-gray-800 sm:text-base">
                        {tip.text}
                      </span>
                    )}
                    {tip.reason && (
                      <button
                        onClick={() => handleWhyClick(tip)}
                        className="text-xs text-blue-600 underline hover:text-blue-800"
                      >
                        {isExpanded ? "hide" : "why?"}
                      </button>
                    )}
                  </div>

                  {/* Expanded reason */}
                  {isExpanded && tip.reason && (
                    <p className="mt-1 rounded border border-gray-200 bg-white p-2 pl-0 text-xs text-gray-600">
                      {tip.reason}
                    </p>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      {/* Footer */}
      <div className="mt-4 border-t border-blue-200 pt-3">
        <p className="text-xs text-gray-600">
          <span className="font-medium">Pro tip:</span> Focus on one change at a
          time to see what works best.
        </p>
      </div>
    </div>
  );
};
