/**
 * Predictive Insights Card
 *
 * Displays forward-looking recommendations based on Google Trends,
 * FRED economic data, and seasonal patterns.
 *
 * @see docs/ENHANCEMENT_ROADMAP.md - Enhancement #5
 */

import React, { useState } from "react";
import useSWR from "swr";

type PredictiveType = "opportunity" | "risk" | "preparation";
type Horizon = "7d" | "30d" | "90d";

interface PredictiveRecommendation {
  type: PredictiveType;
  horizon: Horizon;
  signal: string;
  prediction: string;
  suggestedAction: string;
  confidence: number;
  metadata: {
    sources: string[];
    signalStrength: "strong" | "moderate" | "weak";
    expiresAt: string;
  };
}

interface SeasonalPattern {
  period: string;
  effect: number;
  category?: string;
}

interface PredictiveInsightsData {
  recommendations: PredictiveRecommendation[];
  summary: {
    outlook: string;
    opportunityCount: number;
    riskCount: number;
    preparationCount: number;
    topHorizon: Horizon | null;
  };
  seasonal: {
    currentPatterns: SeasonalPattern[];
    nextMajorEvent: string | null;
  };
  _meta?: {
    hasExternalSignals: boolean;
    hasForecasts: boolean;
    externalSignalCount?: number;
    forecastCount?: number;
  };
}

const fetcher = (url: string) => fetch(url).then(r => r.json());

/**
 * Recommendation type styling
 */
const TYPE_CONFIG = {
  opportunity: {
    bg: "bg-green-50",
    border: "border-green-200",
    text: "text-green-700",
    icon: "🚀",
    label: "Opportunity",
  },
  risk: {
    bg: "bg-red-50",
    border: "border-red-200",
    text: "text-red-700",
    icon: "⚠️",
    label: "Risk",
  },
  preparation: {
    bg: "bg-blue-50",
    border: "border-blue-200",
    text: "text-blue-700",
    icon: "📋",
    label: "Prep",
  },
};

/**
 * Horizon styling
 */
const HORIZON_CONFIG = {
  "7d": { bg: "bg-orange-100", text: "text-orange-700", label: "7 days" },
  "30d": { bg: "bg-blue-100", text: "text-blue-700", label: "30 days" },
  "90d": { bg: "bg-purple-100", text: "text-purple-700", label: "90 days" },
};

/**
 * Signal strength indicator
 */
const STRENGTH_CONFIG = {
  strong: { dots: 3, label: "Strong signal" },
  moderate: { dots: 2, label: "Moderate signal" },
  weak: { dots: 1, label: "Weak signal" },
};

/**
 * Single recommendation item component
 */
const RecommendationItem: React.FC<{
  recommendation: PredictiveRecommendation;
  expanded: boolean;
  onToggle: () => void;
}> = ({ recommendation, expanded, onToggle }) => {
  const typeConfig = TYPE_CONFIG[recommendation.type];
  const horizonConfig = HORIZON_CONFIG[recommendation.horizon];
  const strengthConfig =
    STRENGTH_CONFIG[recommendation.metadata.signalStrength];

  return (
    <div
      className={`rounded-lg border ${typeConfig.bg} ${typeConfig.border} transition-all`}
    >
      {/* Header - always visible */}
      <button
        onClick={onToggle}
        className="flex w-full items-start gap-3 p-4 text-left"
      >
        <span className="text-lg">{typeConfig.icon}</span>
        <div className="min-w-0 flex-grow">
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <h4 className={`font-medium ${typeConfig.text}`}>
              {recommendation.signal}
            </h4>
            <span
              className={`rounded-full px-2 py-0.5 text-xs ${horizonConfig.bg} ${horizonConfig.text}`}
            >
              {horizonConfig.label}
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-xs ${typeConfig.bg} ${typeConfig.text} border ${typeConfig.border}`}
            >
              {typeConfig.label}
            </span>
          </div>
          <p className="text-sm text-gray-600">{recommendation.prediction}</p>

          {/* Signal strength dots */}
          <div className="mt-2 flex items-center gap-2">
            <div className="flex gap-0.5" title={strengthConfig.label}>
              {[1, 2, 3].map(dot => (
                <div
                  key={dot}
                  className={`h-2 w-2 rounded-full ${
                    dot <= strengthConfig.dots ? "bg-gray-600" : "bg-gray-300"
                  }`}
                />
              ))}
            </div>
            <span className="text-xs text-gray-500">
              {recommendation.metadata.sources.join(", ")}
            </span>
          </div>
        </div>
        <span className="text-sm text-gray-400">{expanded ? "−" : "+"}</span>
      </button>

      {/* Expanded content */}
      {expanded && (
        <div className="ml-9 mt-2 border-t border-gray-200 px-4 pb-4 pt-0 pt-3">
          <div className="mb-3">
            <h5 className="mb-1 text-xs font-medium uppercase text-gray-500">
              Suggested Action
            </h5>
            <p className="text-sm text-gray-700">
              {recommendation.suggestedAction}
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs text-gray-500">
            <span>
              Confidence: {Math.round(recommendation.confidence * 100)}%
            </span>
            <span>
              Valid until:{" "}
              {new Date(recommendation.metadata.expiresAt).toLocaleDateString()}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};

/**
 * Seasonal pattern badge
 */
const SeasonalBadge: React.FC<{ pattern: SeasonalPattern }> = ({ pattern }) => {
  const isPositive = pattern.effect > 1;
  const effectPercent = Math.round((pattern.effect - 1) * 100);

  return (
    <div
      className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-sm ${
        isPositive ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"
      }`}
    >
      <span>{pattern.period}</span>
      <span className="font-medium">
        {isPositive ? "+" : ""}
        {effectPercent}%
      </span>
    </div>
  );
};

/**
 * Main Predictive Insights Card component
 */
export const PredictiveInsightsCard: React.FC<{
  className?: string;
  maxDisplay?: number;
}> = ({ className = "", maxDisplay = 3 }) => {
  const [expandedIdx, setExpandedIdx] = useState<number | null>(null);
  const [showAll, setShowAll] = useState(false);

  const { data, error, isLoading } = useSWR<{
    ok: boolean;
    data: PredictiveInsightsData;
  }>(
    "/api/dashboard/predictive-insights",
    fetcher,
    { refreshInterval: 300000 } // Refresh every 5 minutes
  );

  if (isLoading) {
    return (
      <div
        className={`rounded-xl border border-gray-200 bg-white p-6 ${className}`}
      >
        <div className="animate-pulse">
          <div className="mb-4 h-6 w-1/3 rounded bg-gray-200"></div>
          <div className="space-y-3">
            <div className="h-24 rounded bg-gray-100"></div>
            <div className="h-24 rounded bg-gray-100"></div>
          </div>
        </div>
      </div>
    );
  }

  if (error || !data?.ok || !data?.data) {
    return (
      <div
        data-testid="predictive-insights-card"
        className={`rounded-xl border border-gray-200 bg-white p-6 ${className}`}
      >
        <div className="text-center text-gray-500">
          <span className="mb-2 block text-2xl">🔮</span>
          <p>Unable to load predictive insights</p>
        </div>
      </div>
    );
  }

  const recommendations = data.data.recommendations ?? [];
  const summary = data.data.summary ?? {
    outlook: "No signals yet",
    opportunityCount: 0,
    riskCount: 0,
    preparationCount: 0,
    topHorizon: null,
  };
  const seasonal = data.data.seasonal ?? {
    currentPatterns: [],
    nextMajorEvent: null,
  };
  const { _meta } = data.data;
  const hasExternalSignals = _meta?.hasExternalSignals ?? true;
  const hasForecasts = _meta?.hasForecasts ?? true;

  // Empty state
  if (recommendations.length === 0) {
    return (
      <div
        data-testid="predictive-insights-card"
        className={`rounded-xl border border-gray-200 bg-white shadow-sm ${className}`}
      >
        <div className="rounded-t-xl border-b border-gray-100 bg-gradient-to-r from-purple-50 to-pink-50 px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="text-2xl">🔮</span>
            <h3 className="font-semibold text-gray-900">Predictive Insights</h3>
          </div>
        </div>
        <div className="p-6 text-center text-gray-500">
          <p>
            No significant market signals detected. Continue monitoring for
            changes.
          </p>
          {seasonal.currentPatterns.length > 0 && (
            <div className="mt-4">
              <p className="mb-2 text-sm text-gray-600">
                Current seasonal factors:
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                {seasonal.currentPatterns.map((pattern, idx) => (
                  <SeasonalBadge key={idx} pattern={pattern} />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  const displayRecs = showAll
    ? recommendations
    : recommendations.slice(0, maxDisplay);
  const hasMore = recommendations.length > maxDisplay;

  return (
    <div
      data-testid="predictive-insights-card"
      className={`rounded-xl border border-gray-200 bg-white shadow-sm ${className}`}
    >
      {/* Header */}
      <div className="rounded-t-xl border-b border-gray-100 bg-gradient-to-r from-purple-50 to-pink-50 px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-2xl">🔮</span>
            <div>
              <h3 className="font-semibold text-gray-900">
                Predictive Insights
              </h3>
              <p className="text-sm text-gray-600">{summary.outlook}</p>
            </div>
          </div>

          {/* Quick stats */}
          <div className="hidden items-center gap-3 text-sm sm:flex">
            {summary.opportunityCount > 0 && (
              <span className="font-medium text-green-600">
                {summary.opportunityCount} opportunities
              </span>
            )}
            {summary.riskCount > 0 && (
              <span className="font-medium text-red-600">
                {summary.riskCount} risks
              </span>
            )}
            {summary.preparationCount > 0 && (
              <span className="font-medium text-blue-600">
                {summary.preparationCount} prep items
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Seasonal patterns (if any) */}
      {seasonal.currentPatterns.length > 0 && (
        <div className="border-b border-gray-100 bg-gray-50 px-6 py-3">
          <p className="mb-2 text-xs text-gray-500">Active seasonal factors:</p>
          <div className="flex flex-wrap gap-2">
            {seasonal.currentPatterns.slice(0, 3).map((pattern, idx) => (
              <SeasonalBadge key={idx} pattern={pattern} />
            ))}
          </div>
        </div>
      )}

      {/* External signals guidance banner */}
      {(!hasExternalSignals || !hasForecasts) && (
        <div className="border-b border-amber-100 bg-amber-50 px-4 py-2">
          <p className="text-xs text-amber-700">
            <span className="font-medium">Tip:</span>{" "}
            {!hasExternalSignals && !hasForecasts
              ? "Connect data sources to unlock trend and forecast-based predictions."
              : !hasExternalSignals
                ? "Enable Google Trends or FRED signals for market-aware predictions."
                : "Upload historical data to enable forecast-based recommendations."}
          </p>
        </div>
      )}

      {/* Recommendations List */}
      <div className="space-y-3 p-4">
        {displayRecs.map((rec, idx) => (
          <RecommendationItem
            key={idx}
            recommendation={rec}
            expanded={expandedIdx === idx}
            onToggle={() => setExpandedIdx(expandedIdx === idx ? null : idx)}
          />
        ))}
      </div>

      {/* Show More / Less */}
      {hasMore && (
        <div className="rounded-b-xl border-t border-gray-100 bg-gray-50 px-6 py-3">
          <button
            onClick={() => setShowAll(!showAll)}
            className="text-sm font-medium text-blue-600 hover:text-blue-700"
          >
            {showAll
              ? "Show fewer insights"
              : `Show ${recommendations.length - maxDisplay} more insight${
                  recommendations.length - maxDisplay > 1 ? "s" : ""
                }`}
          </button>
        </div>
      )}
    </div>
  );
};

export default PredictiveInsightsCard;
