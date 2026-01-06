import React, { useState, useEffect, useMemo } from "react";
import type { SimplifiedRecommendation } from "../../types/simplified-dashboard";
import { track } from "../../lib/analytics";
import { useRecommendationTracking } from "../../hooks/useRecommendationTracking";

type SortOption = "priority" | "impact" | "confidence" | "urgency";
type CategoryFilter = SimplifiedRecommendation["category"] | "all";
type UrgencyFilter = "all" | "high" | "medium" | "low";

interface RecommendationsProps {
  data: SimplifiedRecommendation[];
  /** Show as cards or list */
  layout?: "cards" | "list";
  /** Current industry for filtering recommendations */
  industry?: string;
  /** Callback when user clicks upgrade on locked content */
  onUpgradeClick?: () => void;
  /** Show filter/sort controls (V2) */
  showFilters?: boolean;
  /** Show component title/header */
  showTitle?: boolean;
}

/**
 * Category icons for recommendations
 */
const categoryIcons: Record<string, string> = {
  budget: "$",
  targeting: "O",
  creative: "*",
  bidding: "^",
  timing: "T",
  general: "i",
};

/**
 * Explainability Panel Component
 * Per spec: "Why?" links that reveal methodology
 */
const ExplainabilityPanel = ({
  explainability,
  isOpen,
  onClose,
}: {
  explainability: NonNullable<SimplifiedRecommendation["explainability"]>;
  isOpen: boolean;
  onClose: () => void;
}) => {
  if (!isOpen) return null;

  const getTrendIcon = (trend: "up" | "down" | "stable") => {
    switch (trend) {
      case "up":
        return <span className="text-green-600">&#8593;</span>;
      case "down":
        return <span className="text-red-600">&#8595;</span>;
      default:
        return <span className="text-gray-500">&#8594;</span>;
    }
  };

  return (
    <div className="mt-3 rounded-lg border border-gray-200 bg-gray-50 p-3 text-sm">
      <div className="mb-2 flex items-start justify-between">
        <h4 className="font-semibold text-gray-900">
          Why this recommendation?
        </h4>
        <button
          onClick={onClose}
          className="text-lg leading-none text-gray-400 hover:text-gray-600"
          aria-label="Close explanation"
        >
          &times;
        </button>
      </div>

      <div className="space-y-3">
        {/* Data Signal */}
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
            Data Signal
          </p>
          <p className="text-gray-700">{explainability.dataSignal}</p>
        </div>

        {/* Methodology */}
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
            How we know
          </p>
          <p className="text-gray-700">{explainability.methodology}</p>
        </div>

        {/* Confidence */}
        <div className="flex items-center gap-2">
          <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
            Confidence
          </p>
          <div className="flex items-center gap-1">
            <div className="h-2 w-16 overflow-hidden rounded-full bg-gray-200">
              <div
                className={`h-full rounded-full ${
                  explainability.confidence >= 75
                    ? "bg-green-500"
                    : explainability.confidence >= 50
                      ? "bg-yellow-500"
                      : "bg-orange-500"
                }`}
                style={{ width: `${explainability.confidence}%` }}
              />
            </div>
            <span className="text-xs text-gray-600">
              {explainability.confidence}%
            </span>
          </div>
        </div>

        {/* Supporting Metrics */}
        {explainability.supportingMetrics &&
          explainability.supportingMetrics.length > 0 && (
            <div>
              <p className="mb-1 text-xs font-medium uppercase tracking-wide text-gray-500">
                Supporting Data
              </p>
              <div className="flex flex-wrap gap-2">
                {explainability.supportingMetrics.map((metric, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1 rounded border border-gray-200 bg-white px-2 py-1 text-xs"
                  >
                    {metric.name}: {metric.value} {getTrendIcon(metric.trend)}
                  </span>
                ))}
              </div>
            </div>
          )}

        {/* Learn More Link */}
        {explainability.learnMoreUrl && (
          <a
            href={explainability.learnMoreUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800"
          >
            Learn more &#8599;
          </a>
        )}
      </div>
    </div>
  );
};

/**
 * Recommendations Component
 *
 * Displays AI-generated, action-oriented recommendations in plain language.
 * Implements spec requirement: "Shown as cards: 'Increase Meta budget by 10 percent in these ZIP codes'"
 * Each card shows estimated impact and explanation.
 *
 * Per spec: Priority-ordered, with "Why?" explainability links
 *
 * V2 Enhancement: Filter by category/urgency, sort by impact/confidence, lock UI
 */
export const Recommendations = ({
  data,
  layout = "cards",
  industry,
  onUpgradeClick,
  showFilters = false,
  showTitle = true,
}: RecommendationsProps) => {
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [sortBy, setSortBy] = useState<SortOption>("priority");
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");
  const [urgencyFilter, setUrgencyFilter] = useState<UrgencyFilter>("all");

  // D3 Data Feedback: Track interactions to improve recommendation ranking
  const { trackViewBatch, trackClick, trackDismiss, trackAction } =
    useRecommendationTracking();

  // Track recommendations viewed on mount (both analytics and D3 feedback)
  useEffect(() => {
    if (data && data.length > 0) {
      // Client-side analytics
      track("recommendation_viewed", {
        count: data.length,
        layout,
        industry: industry ?? "all",
      });
      // D3 feedback loop: record views in database
      trackViewBatch(data);
    }
  }, [data, layout, industry, trackViewBatch]);

  // Handler for toggling explainability panel with tracking
  const handleExplainabilityToggle = (
    rec: SimplifiedRecommendation,
    isCurrentlyExpanded: boolean
  ) => {
    if (!isCurrentlyExpanded) {
      track("recommendation_explainability_viewed", {
        recommendationId: rec.id,
        title: rec.title,
        category: rec.category ?? "general",
      });
    }
    setExpandedId(isCurrentlyExpanded ? null : rec.id);
  };

  // Handler for recommendation action clicks
  const handleActionClick = (rec: SimplifiedRecommendation) => {
    // Client-side analytics
    track("recommendation_clicked", {
      recommendationId: rec.id,
      title: rec.title,
      category: rec.category ?? "general",
      actionLabel: rec.action?.label,
    });
    // D3 feedback loop: record click and action in database
    trackClick(rec);
    trackAction(rec);
  };

  // Handler for upgrade clicks
  const handleUpgradeClick = (rec: SimplifiedRecommendation) => {
    track("recommendation_upgrade_clicked", {
      recommendationId: rec.id,
      title: rec.title,
    });
    onUpgradeClick?.();
  };

  // Filter and sort recommendations (V2 enhanced)
  const processedData = useMemo(() => {
    let filtered = [...data];

    // Filter by industry if specified
    if (industry) {
      filtered = filtered.filter(
        rec =>
          !rec.industries ||
          rec.industries.length === 0 ||
          rec.industries.includes(industry)
      );
    }

    // V2: Filter by category
    if (categoryFilter !== "all") {
      filtered = filtered.filter(rec => rec.category === categoryFilter);
    }

    // V2: Filter by urgency
    if (urgencyFilter !== "all") {
      filtered = filtered.filter(rec => rec.urgency === urgencyFilter);
    }

    // V2: Sort based on selected option
    switch (sortBy) {
      case "impact":
        filtered.sort((a, b) => (b.impactScore ?? 3) - (a.impactScore ?? 3));
        break;
      case "confidence":
        filtered.sort(
          (a, b) => (b.confidenceScore ?? 3) - (a.confidenceScore ?? 3)
        );
        break;
      case "urgency":
        const urgencyOrder = { high: 0, medium: 1, low: 2 };
        filtered.sort(
          (a, b) =>
            (urgencyOrder[a.urgency ?? "low"] ?? 2) -
            (urgencyOrder[b.urgency ?? "low"] ?? 2)
        );
        break;
      case "priority":
      default:
        filtered.sort((a, b) => (a.priority ?? 99) - (b.priority ?? 99));
        break;
    }

    return filtered;
  }, [data, industry, categoryFilter, urgencyFilter, sortBy]);

  if (!processedData || processedData.length === 0) {
    return (
      <div className="rounded-lg bg-white p-4 shadow sm:p-6">
        <h2 className="mb-4 text-lg font-semibold text-gray-800 sm:text-xl">
          Recommendations
        </h2>
        <p className="text-sm text-gray-600">
          No recommendations at this time. Keep monitoring your performance!
        </p>
      </div>
    );
  }

  /**
   * Get impact severity for visual styling
   */
  const getImpactLevel = (
    impact: string | undefined
  ): "high" | "medium" | "low" => {
    if (!impact) return "medium";
    const lower = impact.toLowerCase();
    if (
      lower.includes("high") ||
      lower.includes("significant") ||
      lower.includes("major")
    ) {
      return "high";
    }
    if (lower.includes("low") || lower.includes("minor")) {
      return "low";
    }
    return "medium";
  };

  const impactColors = {
    high: {
      bg: "bg-red-50",
      border: "border-red-200",
      badge: "bg-red-100 text-red-800",
      emoji: "🔥",
    },
    medium: {
      bg: "bg-yellow-50",
      border: "border-yellow-200",
      badge: "bg-yellow-100 text-yellow-800",
      emoji: "⚡",
    },
    low: {
      bg: "bg-blue-50",
      border: "border-blue-200",
      badge: "bg-blue-100 text-blue-800",
      emoji: "💡",
    },
  };

  if (layout === "list") {
    return (
      <div className="rounded-lg bg-white p-4 shadow sm:p-6">
        <h2 className="mb-4 text-lg font-semibold text-gray-800 sm:text-xl">
          Your Action Plan
        </h2>
        <p className="mb-6 text-sm text-gray-600">
          Suggested improvements based on your current performance
        </p>

        {/* V2: Filter controls */}
        {showFilters && (
          <div className="mb-4 flex flex-wrap gap-3 rounded-lg bg-gray-50 p-3">
            <div className="flex items-center gap-2">
              <label
                htmlFor="list-sort-select"
                className="text-xs font-medium text-gray-500"
              >
                Sort:
              </label>
              <select
                id="list-sort-select"
                value={sortBy}
                onChange={e => setSortBy(e.target.value as SortOption)}
                className="rounded border border-gray-200 bg-white px-2 py-1 text-xs"
              >
                <option value="priority">Priority</option>
                <option value="impact">Impact</option>
                <option value="confidence">Confidence</option>
                <option value="urgency">Urgency</option>
              </select>
            </div>
          </div>
        )}

        <div className="space-y-4">
          {processedData.map((rec, index) => {
            const level = getImpactLevel(rec.estimatedImpact);
            const colors = impactColors[level];
            const isExpanded = expandedId === rec.id;
            const isLocked = rec.locked ?? false;

            return (
              <div
                key={rec.id || index}
                className={`relative ${colors.bg} border-l-4 ${colors.border} rounded py-3 pl-4 ${isLocked ? "overflow-hidden" : ""}`}
              >
                <div className="flex items-start gap-3">
                  <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full border border-gray-200 bg-white text-sm font-bold text-gray-600">
                    {rec.category
                      ? categoryIcons[rec.category] || index + 1
                      : index + 1}
                  </div>
                  <div className="flex-grow">
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-gray-900">
                        {rec.title}
                      </h3>
                      {rec.urgency && rec.urgency !== "low" && (
                        <span
                          className={`rounded px-1.5 py-0.5 text-xs font-semibold ${
                            rec.urgency === "high"
                              ? "bg-red-100 text-red-700"
                              : "bg-yellow-100 text-yellow-700"
                          }`}
                        >
                          {rec.urgency === "high" ? "🔥" : "⏰"}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-sm text-gray-700">{rec.reason}</p>

                    {/* V2: Expected Outcome (only for unlocked) */}
                    {rec.expectedOutcome && !isLocked && (
                      <div className="mt-2 inline-block rounded border border-blue-100 bg-blue-50 p-2 text-xs">
                        <span className="font-medium text-blue-600">
                          Expected:{" "}
                        </span>
                        <span className="text-blue-800">
                          {rec.expectedOutcome.direction === "improve" &&
                            "↑ Improve "}
                          {rec.expectedOutcome.direction === "increase" &&
                            "↑ Increase "}
                          {rec.expectedOutcome.direction === "decrease" &&
                            "↓ Decrease "}
                          {rec.expectedOutcome.direction === "reduce_waste" &&
                            "↓ Reduce "}
                          {rec.expectedOutcome.metric} by{" "}
                          {rec.expectedOutcome.rangePct[0]}-
                          {rec.expectedOutcome.rangePct[1]}%
                        </span>
                      </div>
                    )}

                    <div className="mt-2 flex items-center gap-3">
                      <span
                        className={`rounded px-2 py-1 text-xs font-semibold ${colors.badge}`}
                      >
                        Impact: {rec.estimatedImpact || "TBD"}
                      </span>
                      {rec.explainability && !isLocked && (
                        <button
                          onClick={() =>
                            handleExplainabilityToggle(rec, isExpanded)
                          }
                          className="text-xs text-blue-600 underline hover:text-blue-800"
                        >
                          {isExpanded ? "Hide details" : "Why?"}
                        </button>
                      )}
                    </div>
                    {!isLocked && rec.explainability && (
                      <ExplainabilityPanel
                        explainability={rec.explainability}
                        isOpen={isExpanded}
                        onClose={() => setExpandedId(null)}
                      />
                    )}
                  </div>
                </div>

                {/* V2: Lock overlay for locked recommendations */}
                {isLocked && (
                  <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-r from-white/90 to-white/95">
                    <div className="text-center">
                      <span className="text-xl">🔒</span>
                      <p className="mt-1 text-xs text-gray-600">
                        <button
                          onClick={() => handleUpgradeClick(rec)}
                          className="font-medium text-purple-600 underline hover:text-purple-800"
                        >
                          Upgrade to unlock
                        </button>
                      </p>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // Filter controls component (V2)
  const FilterControls = () => (
    <div className="mb-4 flex flex-wrap gap-3 rounded-lg bg-gray-50 p-3">
      {/* Sort */}
      <div className="flex items-center gap-2">
        <label
          htmlFor="sort-select"
          className="text-xs font-medium text-gray-500"
        >
          Sort:
        </label>
        <select
          id="sort-select"
          value={sortBy}
          onChange={e => setSortBy(e.target.value as SortOption)}
          className="rounded border border-gray-200 bg-white px-2 py-1 text-xs"
        >
          <option value="priority">Priority</option>
          <option value="impact">Impact</option>
          <option value="confidence">Confidence</option>
          <option value="urgency">Urgency</option>
        </select>
      </div>

      {/* Category filter */}
      <div className="flex items-center gap-2">
        <label
          htmlFor="category-select"
          className="text-xs font-medium text-gray-500"
        >
          Category:
        </label>
        <select
          id="category-select"
          value={categoryFilter}
          onChange={e => setCategoryFilter(e.target.value as CategoryFilter)}
          className="rounded border border-gray-200 bg-white px-2 py-1 text-xs"
        >
          <option value="all">All</option>
          <option value="budget">Budget</option>
          <option value="targeting">Targeting</option>
          <option value="creative">Creative</option>
          <option value="bidding">Bidding</option>
          <option value="timing">Timing</option>
          <option value="general">General</option>
        </select>
      </div>

      {/* Urgency filter */}
      <div className="flex items-center gap-2">
        <label
          htmlFor="urgency-select"
          className="text-xs font-medium text-gray-500"
        >
          Urgency:
        </label>
        <select
          id="urgency-select"
          value={urgencyFilter}
          onChange={e => setUrgencyFilter(e.target.value as UrgencyFilter)}
          className="rounded border border-gray-200 bg-white px-2 py-1 text-xs"
        >
          <option value="all">All</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
      </div>
    </div>
  );

  // V2: Get urgency badge for card
  const getUrgencyBadge = (urgency: SimplifiedRecommendation["urgency"]) => {
    if (!urgency || urgency === "low") return null;
    const config = {
      high: { bg: "bg-red-100", text: "text-red-700" },
      medium: { bg: "bg-yellow-100", text: "text-yellow-700" },
    };
    const { bg, text } = config[urgency];
    return (
      <span
        className={`text-xs font-semibold ${text} ${bg} rounded px-1.5 py-0.5`}
      >
        {urgency === "high" ? "🔥" : "⏰"}
      </span>
    );
  };

  // Card layout (default)
  return (
    <div className="rounded-lg bg-white p-4 shadow sm:p-6">
      {showTitle && (
        <>
          <h2 className="mb-2 text-lg font-semibold text-gray-800 sm:text-xl">
            Recommendations
          </h2>
          <p className="mb-4 text-sm text-gray-600">
            Actions that could improve your results
          </p>
        </>
      )}

      {/* V2: Filter controls */}
      {showFilters && <FilterControls />}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {processedData.map((rec, index) => {
          const level = getImpactLevel(rec.estimatedImpact);
          const colors = impactColors[level];
          const isExpanded = expandedId === rec.id;
          const isLocked = rec.locked ?? false;

          return (
            <div
              key={rec.id || index}
              className={`relative ${colors.bg} border-2 ${colors.border} rounded-lg p-4 transition-shadow hover:shadow-md ${isLocked ? "overflow-hidden" : ""}`}
            >
              {/* Header with category, title, and badges */}
              <div className="mb-3 flex items-start justify-between">
                <div className="flex items-start gap-2">
                  {rec.category && (
                    <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded border border-gray-200 bg-white text-xs font-bold text-gray-600">
                      {categoryIcons[rec.category] || "#"}
                    </span>
                  )}
                  <h3 className="text-sm font-bold text-gray-900">
                    {rec.title}
                  </h3>
                </div>
                <div className="flex items-center gap-1.5">
                  {getUrgencyBadge(rec.urgency)}
                  {rec.priority && rec.priority <= 2 && (
                    <span className="rounded bg-purple-100 px-2 py-0.5 text-xs font-medium text-purple-800">
                      Priority
                    </span>
                  )}
                </div>
              </div>

              <p className="mb-3 text-sm leading-relaxed text-gray-700">
                {rec.reason}
              </p>

              {/* V2: Expected Outcome (only for unlocked) */}
              {rec.expectedOutcome && !isLocked && (
                <div className="mb-3 rounded border border-blue-100 bg-blue-50 p-2 text-xs">
                  <span className="font-medium text-blue-600">Expected: </span>
                  <span className="text-blue-800">
                    {rec.expectedOutcome.direction === "improve" &&
                      "↑ Improve "}
                    {rec.expectedOutcome.direction === "increase" &&
                      "↑ Increase "}
                    {rec.expectedOutcome.direction === "decrease" &&
                      "↓ Decrease "}
                    {rec.expectedOutcome.direction === "reduce_waste" &&
                      "↓ Reduce "}
                    {rec.expectedOutcome.metric} by{" "}
                    {rec.expectedOutcome.rangePct[0]}-
                    {rec.expectedOutcome.rangePct[1]}%
                  </span>
                </div>
              )}

              {/* V2: Evidence chips (only for unlocked) */}
              {rec.evidence && rec.evidence.length > 0 && !isLocked && (
                <div className="mb-3 flex flex-wrap gap-1.5">
                  {rec.evidence.slice(0, 3).map((e, i) => (
                    <span
                      key={i}
                      className="rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-600"
                    >
                      {e}
                    </span>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between border-t border-gray-200 pt-3">
                <div className="flex items-center gap-3">
                  <span
                    className={`rounded px-2 py-1 text-xs font-bold ${colors.badge}`}
                  >
                    {rec.estimatedImpact || "Medium"}
                  </span>
                  {rec.explainability && !isLocked && (
                    <button
                      onClick={() =>
                        handleExplainabilityToggle(rec, isExpanded)
                      }
                      className="text-xs text-blue-600 underline hover:text-blue-800"
                    >
                      {isExpanded ? "Hide" : "Why?"}
                    </button>
                  )}
                </div>
                {!isLocked && rec.action && (
                  <a
                    href={rec.action.url || "#"}
                    onClick={() => handleActionClick(rec)}
                    className="text-xs font-medium text-blue-600 hover:text-blue-800"
                  >
                    {rec.action.label} &#8594;
                  </a>
                )}
              </div>

              {!isLocked && rec.explainability && (
                <ExplainabilityPanel
                  explainability={rec.explainability}
                  isOpen={isExpanded}
                  onClose={() => setExpandedId(null)}
                />
              )}

              {/* V2: Lock overlay for locked recommendations */}
              {isLocked && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-t from-white via-white/95 to-transparent pt-16">
                  <span className="mb-2 text-2xl">🔒</span>
                  <p className="mb-2 px-4 text-center text-xs text-gray-600">
                    Unlock full recommendation details
                  </p>
                  <button
                    onClick={() => handleUpgradeClick(rec)}
                    className="rounded bg-gradient-to-r from-purple-500 to-indigo-500 px-3 py-1.5 text-xs font-medium text-white transition-opacity hover:opacity-90"
                  >
                    Upgrade to Pro ✨
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {processedData.length > 0 && (
        <div className="mt-6 rounded-lg border border-blue-200 bg-blue-50 p-4">
          <p className="text-sm text-blue-900">
            <span className="font-semibold">💬 Next step:</span> Try the top
            recommendation and monitor results for 1-2 weeks to see impact.
          </p>
        </div>
      )}
    </div>
  );
};
