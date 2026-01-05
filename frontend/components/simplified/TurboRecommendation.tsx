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
 * TurboRecommendation Component
 *
 * Displays the single most important recommendation as a prominent hero banner
 * at the top of the Essentials dashboard. Per spec: "One recommendation at a time"
 * with prominent display and optional "Why?" explainer.
 *
 * V2 Enhancement: Supports locked content, urgency badges, and expected outcomes.
 */
export const TurboRecommendation = ({
  recommendation,
  onDismiss,
  onUpgradeClick,
}: TurboRecommendationProps) => {
  const [showExplainer, setShowExplainer] = useState(false);
  const [isDismissed, setIsDismissed] = useState(false);

  // D3 Data Feedback: Track interactions to improve recommendation ranking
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
    // Client-side analytics
    track("turbo_recommendation_action_clicked", {
      recommendationId: recommendation.id,
      title: recommendation.title,
      category: recommendation.category ?? "general",
      actionLabel: recommendation.action?.label,
    });
    // D3 feedback loop: record click and action in database
    trackClick(recommendation);
    trackAction(recommendation);
  };

  const handleDismiss = () => {
    // Client-side analytics
    track("turbo_recommendation_dismissed", {
      recommendationId: recommendation.id,
      title: recommendation.title,
    });
    // D3 feedback loop: record dismissal in database
    trackDismissInteraction(recommendation);
    setIsDismissed(true);
    onDismiss?.();
  };

  const getImpactGradient = (impact: string | undefined): string => {
    const lower = (impact ?? "").toLowerCase();
    if (lower.includes("high") || lower.includes("significant")) {
      return "from-red-500 to-orange-500";
    }
    if (lower.includes("low") || lower.includes("minor")) {
      return "from-blue-500 to-cyan-500";
    }
    return "from-yellow-500 to-amber-500";
  };

  const getUrgencyBadge = () => {
    if (!recommendation.urgency || recommendation.urgency === "low")
      return null;
    const config = {
      high: { bg: "bg-red-100", text: "text-red-700", label: "Urgent" },
      medium: {
        bg: "bg-yellow-100",
        text: "text-yellow-700",
        label: "Act Soon",
      },
    };
    const { bg, text, label } = config[recommendation.urgency];
    return (
      <span
        className={`text-xs font-semibold uppercase tracking-wide ${text} ${bg} rounded px-2 py-1`}
      >
        {label}
      </span>
    );
  };

  const getRiskBadge = () => {
    if (!recommendation.riskLevel) return null;
    const config = {
      low: { icon: "✓", text: "text-green-600", label: "Low Risk" },
      medium: { icon: "◐", text: "text-yellow-600", label: "Medium Risk" },
      high: { icon: "⚠", text: "text-red-600", label: "High Risk" },
    };
    const { icon, text, label } = config[recommendation.riskLevel];
    return (
      <span className={`text-xs ${text} flex items-center gap-1`}>
        <span>{icon}</span> {label}
      </span>
    );
  };

  const handleUpgradeClick = () => {
    track("turbo_recommendation_upgrade_clicked", {
      recommendationId: recommendation.id,
      title: recommendation.title,
    });
    onUpgradeClick?.();
  };

  const gradient = getImpactGradient(recommendation.estimatedImpact);

  return (
    <div
      className={`relative overflow-hidden rounded-xl bg-gradient-to-r shadow-lg ${gradient} p-1`}
    >
      <div className="rounded-lg bg-white p-4 sm:p-6">
        {/* Header */}
        <div className="mb-3 flex items-start justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-2xl" role="img" aria-label="lightning">
              ⚡
            </span>
            <span className="rounded bg-orange-100 px-2 py-1 text-xs font-bold uppercase tracking-wide text-orange-600">
              Top Action
            </span>
            {getUrgencyBadge()}
          </div>
          <button
            onClick={handleDismiss}
            className="p-1 text-xl leading-none text-gray-400 hover:text-gray-600"
            aria-label="Dismiss recommendation"
          >
            &times;
          </button>
        </div>

        {/* Main Content */}
        <h2 className="mb-2 text-lg font-bold text-gray-900 sm:text-xl">
          {recommendation.title}
        </h2>
        <p className="mb-4 text-sm leading-relaxed text-gray-700 sm:text-base">
          {recommendation.reason}
        </p>

        {/* V2: Expected Outcome */}
        {recommendation.expectedOutcome && !isLocked && (
          <div className="mb-4 rounded-lg border border-blue-100 bg-blue-50 p-3">
            <div className="flex items-center gap-2 text-sm">
              <span className="font-medium text-blue-600">Expected:</span>
              <span className="text-blue-800">
                {recommendation.expectedOutcome.direction === "improve" &&
                  "↑ Improve "}
                {recommendation.expectedOutcome.direction === "increase" &&
                  "↑ Increase "}
                {recommendation.expectedOutcome.direction === "decrease" &&
                  "↓ Decrease "}
                {recommendation.expectedOutcome.direction === "reduce_waste" &&
                  "↓ Reduce "}
                {recommendation.expectedOutcome.metric} by{" "}
                {recommendation.expectedOutcome.rangePct[0]}-
                {recommendation.expectedOutcome.rangePct[1]}%
              </span>
            </div>
          </div>
        )}

        {/* Impact & Actions */}
        <div className="mb-3 flex flex-wrap items-center gap-3">
          {recommendation.estimatedImpact && (
            <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-3 py-1 text-sm font-semibold text-green-700">
              <span>📈</span> {recommendation.estimatedImpact}
            </span>
          )}
          {getRiskBadge()}
          {recommendation.explainability && !isLocked && (
            <button
              onClick={handleWhyClick}
              className="text-sm font-medium text-blue-600 underline hover:text-blue-800"
            >
              {showExplainer ? "Hide details" : "Why this?"}
            </button>
          )}
        </div>

        {/* V2: Evidence chips */}
        {recommendation.evidence &&
          recommendation.evidence.length > 0 &&
          !isLocked && (
            <div className="mb-4 flex flex-wrap gap-2">
              {recommendation.evidence.map((e, i) => (
                <span
                  key={i}
                  className="rounded bg-gray-100 px-2 py-1 text-xs text-gray-600"
                >
                  {e}
                </span>
              ))}
            </div>
          )}

        {/* Explainability Panel */}
        {showExplainer && recommendation.explainability && (
          <div className="mb-4 space-y-3 rounded-lg border border-gray-200 bg-gray-50 p-4 text-sm">
            <div>
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">
                Data Signal
              </p>
              <p className="text-gray-700">
                {recommendation.explainability.dataSignal}
              </p>
            </div>
            <div>
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">
                How we know
              </p>
              <p className="text-gray-700">
                {recommendation.explainability.methodology}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                Confidence
              </p>
              <div className="flex items-center gap-2">
                <div className="h-2 w-20 overflow-hidden rounded-full bg-gray-200">
                  <div
                    className={`h-full rounded-full ${
                      recommendation.explainability.confidence >= 75
                        ? "bg-green-500"
                        : recommendation.explainability.confidence >= 50
                          ? "bg-yellow-500"
                          : "bg-orange-500"
                    }`}
                    style={{
                      width: `${recommendation.explainability.confidence}%`,
                    }}
                  />
                </div>
                <span className="text-xs font-medium text-gray-600">
                  {recommendation.explainability.confidence}%
                </span>
              </div>
            </div>
          </div>
        )}

        {/* CTA Button or Lock Overlay */}
        {isLocked ? (
          <div className="relative">
            {/* Locked content overlay */}
            <div className="rounded-lg border border-gray-200 bg-gradient-to-b from-gray-50 to-gray-100 p-4 text-center">
              <span className="mb-2 block text-2xl">🔒</span>
              <p className="mb-3 text-sm text-gray-600">
                Unlock full recommendation details
              </p>
              <button
                onClick={handleUpgradeClick}
                className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-purple-500 to-indigo-500 px-5 py-2.5 font-semibold text-white shadow-sm transition-opacity hover:opacity-90"
              >
                Upgrade to Pro
                <span aria-hidden="true">✨</span>
              </button>
            </div>
          </div>
        ) : (
          recommendation.action && (
            <a
              href={recommendation.action.url || "#"}
              onClick={handleActionClick}
              className={`inline-flex items-center gap-2 bg-gradient-to-r px-5 py-2.5 ${gradient} rounded-lg font-semibold text-white shadow-sm transition-opacity hover:opacity-90`}
            >
              {recommendation.action.label}
              <span aria-hidden="true">&#8594;</span>
            </a>
          )
        )}

        {/* Footer hint */}
        <p className="mt-4 text-xs text-gray-500">
          {isLocked
            ? "Upgrade to see specific actions and expected results."
            : "Try this for 1-2 weeks to see results. More recommendations below."}
        </p>
      </div>
    </div>
  );
};
