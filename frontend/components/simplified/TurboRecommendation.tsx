import React, { useState, useEffect } from "react";
import type { SimplifiedRecommendation } from "../../types/simplified-dashboard";
import { track } from "../../lib/analytics";
import { useRecommendationTracking } from "../../hooks/useRecommendationTracking";

interface TurboRecommendationProps {
  /** The highest-priority recommendation to display */
  recommendation: SimplifiedRecommendation | null;
  /** Callback when user dismisses the turbo card */
  onDismiss?: () => void;
  /** Callback when user clicks upgrade (for locked content) */
  onUpgradeClick?: () => void;
}

/**
 * Platform configuration with branded colors
 */
const platformConfig: Record<
  string,
  { name: string; color: string; bgColor: string; icon: string }
> = {
  google_ads: {
    name: "Google Ads",
    color: "text-blue-700",
    bgColor: "bg-blue-50",
    icon: "G",
  },
  meta_ads: {
    name: "Meta",
    color: "text-blue-600",
    bgColor: "bg-gradient-to-r from-blue-50 to-indigo-50",
    icon: "M",
  },
  linkedin_ads: {
    name: "LinkedIn",
    color: "text-sky-700",
    bgColor: "bg-sky-50",
    icon: "in",
  },
  tiktok_ads: {
    name: "TikTok",
    color: "text-gray-900",
    bgColor: "bg-gradient-to-r from-gray-50 to-pink-50",
    icon: "T",
  },
  microsoft_ads: {
    name: "Microsoft",
    color: "text-cyan-700",
    bgColor: "bg-cyan-50",
    icon: "MS",
  },
  amazon_ads: {
    name: "Amazon",
    color: "text-orange-700",
    bgColor: "bg-orange-50",
    icon: "A",
  },
};

/**
 * Category configuration
 */
const categoryConfig: Record<string, { icon: string; label: string }> = {
  budget: { icon: "💰", label: "Budget" },
  targeting: { icon: "🎯", label: "Targeting" },
  creative: { icon: "🎨", label: "Creative" },
  bidding: { icon: "📊", label: "Bidding" },
  timing: { icon: "⏱️", label: "Timing" },
  general: { icon: "💡", label: "Insight" },
};

/**
 * TurboRecommendation Component
 *
 * Displays the single most important recommendation as a prominent hero banner.
 * V3 Enhancement: Modern design with platform badges, improved animations, better mobile UX
 */
export const TurboRecommendation = ({
  recommendation,
  onDismiss,
  onUpgradeClick,
}: TurboRecommendationProps) => {
  const [showExplainer, setShowExplainer] = useState(false);
  const [isDismissed, setIsDismissed] = useState(false);
  const [isAnimatingOut, setIsAnimatingOut] = useState(false);

  // D3 Data Feedback: Track interactions
  const {
    trackView,
    trackClick,
    trackDismiss: trackDismissInteraction,
    trackAction,
  } = useRecommendationTracking();

  // Track view when recommendation is displayed
  useEffect(() => {
    if (recommendation && !isDismissed) {
      trackView(recommendation);
    }
  }, [recommendation, isDismissed, trackView]);

  if (!recommendation || isDismissed) return null;

  const isLocked = recommendation.locked ?? false;

  const handleWhyClick = () => {
    if (!showExplainer) {
      track("turbo_recommendation_why_clicked", {
        recommendationId: recommendation.id,
        title: recommendation.title,
        category: recommendation.category ?? "general",
      });
    }
    setShowExplainer(!showExplainer);
  };

  const handleActionClick = () => {
    track("turbo_recommendation_action_clicked", {
      recommendationId: recommendation.id,
      title: recommendation.title,
      category: recommendation.category ?? "general",
      actionLabel: recommendation.action?.label,
    });
    trackClick(recommendation);
    trackAction(recommendation);
  };

  const handleDismiss = () => {
    track("turbo_recommendation_dismissed", {
      recommendationId: recommendation.id,
      title: recommendation.title,
    });
    trackDismissInteraction(recommendation);
    setIsAnimatingOut(true);
    setTimeout(() => {
      setIsDismissed(true);
      onDismiss?.();
    }, 300);
  };

  const getImpactGradient = (impact: string | undefined): string => {
    const lower = (impact ?? "").toLowerCase();
    if (lower.includes("high") || lower.includes("significant")) {
      return "from-rose-500 via-red-500 to-orange-500";
    }
    if (lower.includes("low") || lower.includes("minor")) {
      return "from-sky-500 via-blue-500 to-cyan-500";
    }
    return "from-amber-500 via-yellow-500 to-orange-400";
  };

  const getUrgencyConfig = () => {
    if (!recommendation.urgency || recommendation.urgency === "low") return null;
    const config = {
      high: { bg: "bg-red-100", text: "text-red-700", label: "Urgent", icon: "🔥" },
      medium: { bg: "bg-amber-100", text: "text-amber-700", label: "Act Soon", icon: "⏰" },
    };
    return config[recommendation.urgency];
  };

  const getRiskConfig = () => {
    if (!recommendation.riskLevel) return null;
    const config = {
      low: { icon: "✓", text: "text-emerald-600", bg: "bg-emerald-50", label: "Low Risk" },
      medium: { icon: "◐", text: "text-amber-600", bg: "bg-amber-50", label: "Medium Risk" },
      high: { icon: "⚠", text: "text-red-600", bg: "bg-red-50", label: "High Risk" },
    };
    return config[recommendation.riskLevel];
  };

  const handleUpgradeClick = () => {
    track("turbo_recommendation_upgrade_clicked", {
      recommendationId: recommendation.id,
      title: recommendation.title,
    });
    onUpgradeClick?.();
  };

  const gradient = getImpactGradient(recommendation.estimatedImpact);
  const urgencyConfig = getUrgencyConfig();
  const riskConfig = getRiskConfig();
  const platformCfg = recommendation.platform ? platformConfig[recommendation.platform] : null;
  const categoryCfg = recommendation.category ? categoryConfig[recommendation.category] : null;

  return (
    <div
      className={`relative overflow-hidden rounded-2xl bg-gradient-to-r ${gradient} p-1 shadow-xl transition-all duration-300 ${isAnimatingOut ? "translate-y-4 scale-95 opacity-0" : "translate-y-0 scale-100 opacity-100"}`}
    >
      <div className="rounded-xl bg-white p-5 sm:p-6">
        {/* Header */}
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {/* Top Action badge */}
            <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-orange-500 to-amber-500 px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-white shadow-sm">
              <span className="text-base">⚡</span>
              Top Action
            </span>

            {/* Category badge */}
            {categoryCfg && (
              <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-700">
                <span>{categoryCfg.icon}</span>
                <span className="hidden sm:inline">{categoryCfg.label}</span>
              </span>
            )}

            {/* Platform badge */}
            {platformCfg && (
              <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${platformCfg.bgColor} ${platformCfg.color} border border-current/20`}>
                <span className="font-bold">{platformCfg.icon}</span>
                <span className="hidden sm:inline">{platformCfg.name}</span>
              </span>
            )}

            {/* Urgency badge */}
            {urgencyConfig && (
              <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${urgencyConfig.bg} ${urgencyConfig.text}`}>
                <span>{urgencyConfig.icon}</span>
                <span className="hidden sm:inline">{urgencyConfig.label}</span>
              </span>
            )}
          </div>

          {/* Dismiss button */}
          <button
            onClick={handleDismiss}
            className="flex h-10 w-10 items-center justify-center rounded-full text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600 active:bg-gray-200"
            aria-label="Dismiss recommendation"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Title */}
        <h2 className="mb-3 text-xl font-bold leading-tight text-gray-900 sm:text-2xl">
          {recommendation.title}
        </h2>

        {/* Description */}
        <p className="mb-5 text-base leading-relaxed text-gray-700">
          {recommendation.reason}
        </p>

        {/* Expected Outcome */}
        {recommendation.expectedOutcome && !isLocked && (
          <div className="mb-5 rounded-xl border border-emerald-200 bg-gradient-to-r from-emerald-50 to-teal-50 p-4">
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <span className="rounded-full bg-emerald-100 px-3 py-1 font-semibold text-emerald-700">
                Expected Outcome
              </span>
              <span className="font-medium text-emerald-800">
                {recommendation.expectedOutcome.direction === "improve" && "↑ Improve "}
                {recommendation.expectedOutcome.direction === "increase" && "↑ Increase "}
                {recommendation.expectedOutcome.direction === "decrease" && "↓ Decrease "}
                {recommendation.expectedOutcome.direction === "reduce_waste" && "↓ Reduce "}
                {recommendation.expectedOutcome.metric} by {recommendation.expectedOutcome.rangePct[0]}-{recommendation.expectedOutcome.rangePct[1]}%
              </span>
            </div>
          </div>
        )}

        {/* Impact & Risk indicators */}
        <div className="mb-5 flex flex-wrap items-center gap-3">
          {recommendation.estimatedImpact && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-green-100 to-emerald-100 px-4 py-2 text-sm font-semibold text-green-700 shadow-sm">
              <span>📈</span>
              {recommendation.estimatedImpact}
            </span>
          )}
          {riskConfig && (
            <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium ${riskConfig.bg} ${riskConfig.text}`}>
              <span>{riskConfig.icon}</span>
              {riskConfig.label}
            </span>
          )}
          {recommendation.explainability && !isLocked && (
            <button
              onClick={handleWhyClick}
              className="min-h-[44px] rounded-lg px-4 py-2 text-sm font-semibold text-blue-600 transition-colors hover:bg-blue-50 active:bg-blue-100"
            >
              {showExplainer ? "Hide details" : "Why this?"}
            </button>
          )}
        </div>

        {/* Evidence chips */}
        {recommendation.evidence && recommendation.evidence.length > 0 && !isLocked && (
          <div className="mb-5 flex flex-wrap gap-2">
            {recommendation.evidence.map((e, i) => (
              <span
                key={i}
                className="rounded-full border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-medium text-gray-600"
              >
                {e}
              </span>
            ))}
          </div>
        )}

        {/* Explainability Panel */}
        {showExplainer && recommendation.explainability && (
          <div className="mb-5 animate-in fade-in slide-in-from-top-2 rounded-xl border border-gray-200 bg-gradient-to-br from-gray-50 to-white p-5 shadow-inner duration-200">
            <div className="space-y-4">
              <div className="rounded-lg bg-white p-4 shadow-sm">
                <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">
                  Data Signal
                </p>
                <p className="text-gray-700">{recommendation.explainability.dataSignal}</p>
              </div>
              <div className="rounded-lg bg-white p-4 shadow-sm">
                <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">
                  How we know
                </p>
                <p className="text-gray-700">{recommendation.explainability.methodology}</p>
              </div>
              <div className="flex items-center gap-4 rounded-lg bg-white p-4 shadow-sm">
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                  Confidence
                </p>
                <div className="flex flex-1 items-center gap-3">
                  <div className="h-3 flex-1 overflow-hidden rounded-full bg-gray-200">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        recommendation.explainability.confidence >= 75
                          ? "bg-gradient-to-r from-green-400 to-green-500"
                          : recommendation.explainability.confidence >= 50
                            ? "bg-gradient-to-r from-yellow-400 to-yellow-500"
                            : "bg-gradient-to-r from-orange-400 to-orange-500"
                      }`}
                      style={{ width: `${recommendation.explainability.confidence}%` }}
                    />
                  </div>
                  <span className="min-w-[3rem] text-right text-sm font-bold text-gray-700">
                    {recommendation.explainability.confidence}%
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* CTA or Lock Overlay */}
        {isLocked ? (
          <div className="rounded-xl border border-gray-200 bg-gradient-to-br from-gray-50 to-gray-100 p-6 text-center">
            <span className="mb-3 block text-4xl">🔒</span>
            <p className="mb-4 text-sm text-gray-600">
              Unlock full recommendation details and action steps
            </p>
            <button
              onClick={handleUpgradeClick}
              className="min-h-[48px] rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 px-8 py-3 font-bold text-white shadow-lg transition-all hover:from-purple-700 hover:to-indigo-700 hover:shadow-xl active:scale-95"
            >
              Upgrade to Pro ✨
            </button>
          </div>
        ) : (
          recommendation.action && (
            <a
              href={recommendation.action.url || "#"}
              onClick={handleActionClick}
              className={`inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-gradient-to-r ${gradient} px-8 py-3 font-bold text-white shadow-lg transition-all hover:shadow-xl active:scale-95`}
            >
              {recommendation.action.label}
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
              </svg>
            </a>
          )
        )}

        {/* Footer hint */}
        <p className="mt-5 text-sm text-gray-500">
          {isLocked
            ? "Upgrade to see specific actions and expected results."
            : "Try this for 1-2 weeks to see results. More recommendations below."}
        </p>
      </div>
    </div>
  );
};
