import React, { useState } from 'react';
import type { SimplifiedRecommendation } from '../../types/simplified-dashboard';
import { track } from '../../lib/analytics';

interface TurboRecommendationProps {
  /** The highest-priority recommendation to display */
  recommendation: SimplifiedRecommendation | null;
  /** Callback when user dismisses the turbo card */
  onDismiss?: () => void;
}

/**
 * TurboRecommendation Component
 *
 * Displays the single most important recommendation as a prominent hero banner
 * at the top of the Essentials dashboard. Per spec: "One recommendation at a time"
 * with prominent display and optional "Why?" explainer.
 */
export const TurboRecommendation = ({ recommendation, onDismiss }: TurboRecommendationProps) => {
  const [showExplainer, setShowExplainer] = useState(false);
  const [isDismissed, setIsDismissed] = useState(false);

  if (!recommendation || isDismissed) return null;

  const handleWhyClick = () => {
    if (!showExplainer) {
      track("turbo_recommendation_why_clicked", {
        recommendationId: recommendation.id,
        title: recommendation.title,
        category: recommendation.category ?? 'general',
      });
    }
    setShowExplainer(!showExplainer);
  };

  const handleActionClick = () => {
    track("turbo_recommendation_action_clicked", {
      recommendationId: recommendation.id,
      title: recommendation.title,
      category: recommendation.category ?? 'general',
      actionLabel: recommendation.action?.label,
    });
  };

  const handleDismiss = () => {
    track("turbo_recommendation_dismissed", {
      recommendationId: recommendation.id,
      title: recommendation.title,
    });
    setIsDismissed(true);
    onDismiss?.();
  };

  const getImpactGradient = (impact: string | undefined): string => {
    const lower = (impact ?? '').toLowerCase();
    if (lower.includes('high') || lower.includes('significant')) {
      return 'from-red-500 to-orange-500';
    }
    if (lower.includes('low') || lower.includes('minor')) {
      return 'from-blue-500 to-cyan-500';
    }
    return 'from-yellow-500 to-amber-500';
  };

  const gradient = getImpactGradient(recommendation.estimatedImpact);

  return (
    <div className={`relative overflow-hidden rounded-xl shadow-lg bg-gradient-to-r ${gradient} p-1`}>
      <div className="bg-white rounded-lg p-4 sm:p-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex items-center gap-2">
            <span className="text-2xl" role="img" aria-label="lightning">⚡</span>
            <span className="text-xs font-bold uppercase tracking-wide text-orange-600 bg-orange-100 px-2 py-1 rounded">
              Top Action
            </span>
          </div>
          <button
            onClick={handleDismiss}
            className="text-gray-400 hover:text-gray-600 text-xl leading-none p-1"
            aria-label="Dismiss recommendation"
          >
            &times;
          </button>
        </div>

        {/* Main Content */}
        <h2 className="text-lg sm:text-xl font-bold text-gray-900 mb-2">
          {recommendation.title}
        </h2>
        <p className="text-sm sm:text-base text-gray-700 mb-4 leading-relaxed">
          {recommendation.reason}
        </p>

        {/* Impact & Actions */}
        <div className="flex flex-wrap items-center gap-3 mb-3">
          {recommendation.estimatedImpact && (
            <span className="inline-flex items-center gap-1 text-sm font-semibold text-green-700 bg-green-100 px-3 py-1 rounded-full">
              <span>📈</span> {recommendation.estimatedImpact}
            </span>
          )}
          {recommendation.explainability && (
            <button
              onClick={handleWhyClick}
              className="text-sm text-blue-600 hover:text-blue-800 font-medium underline"
            >
              {showExplainer ? 'Hide details' : 'Why this?'}
            </button>
          )}
        </div>

        {/* Explainability Panel */}
        {showExplainer && recommendation.explainability && (
          <div className="mb-4 p-4 bg-gray-50 border border-gray-200 rounded-lg text-sm space-y-3">
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Data Signal</p>
              <p className="text-gray-700">{recommendation.explainability.dataSignal}</p>
            </div>
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">How we know</p>
              <p className="text-gray-700">{recommendation.explainability.methodology}</p>
            </div>
            <div className="flex items-center gap-2">
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Confidence</p>
              <div className="flex items-center gap-2">
                <div className="w-20 h-2 bg-gray-200 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      recommendation.explainability.confidence >= 75
                        ? 'bg-green-500'
                        : recommendation.explainability.confidence >= 50
                        ? 'bg-yellow-500'
                        : 'bg-orange-500'
                    }`}
                    style={{ width: `${recommendation.explainability.confidence}%` }}
                  />
                </div>
                <span className="text-xs text-gray-600 font-medium">
                  {recommendation.explainability.confidence}%
                </span>
              </div>
            </div>
          </div>
        )}

        {/* CTA Button */}
        {recommendation.action && (
          <a
            href={recommendation.action.url || '#'}
            onClick={handleActionClick}
            className={`inline-flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r ${gradient} text-white font-semibold rounded-lg hover:opacity-90 transition-opacity shadow-sm`}
          >
            {recommendation.action.label}
            <span aria-hidden="true">&#8594;</span>
          </a>
        )}

        {/* Footer hint */}
        <p className="text-xs text-gray-500 mt-4">
          Try this for 1-2 weeks to see results. More recommendations below.
        </p>
      </div>
    </div>
  );
};
