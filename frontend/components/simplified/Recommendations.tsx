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
 * Platform configuration with branded colors and icons
 */
const platformConfig: Record<
  string,
  { name: string; color: string; bgColor: string; borderColor: string; icon: string }
> = {
  google_ads: {
    name: "Google Ads",
    color: "text-blue-700",
    bgColor: "bg-blue-50",
    borderColor: "border-blue-200",
    icon: "G",
  },
  meta_ads: {
    name: "Meta",
    color: "text-blue-600",
    bgColor: "bg-gradient-to-r from-blue-50 to-indigo-50",
    borderColor: "border-blue-200",
    icon: "M",
  },
  linkedin_ads: {
    name: "LinkedIn",
    color: "text-sky-700",
    bgColor: "bg-sky-50",
    borderColor: "border-sky-200",
    icon: "in",
  },
  tiktok_ads: {
    name: "TikTok",
    color: "text-gray-900",
    bgColor: "bg-gradient-to-r from-gray-50 to-pink-50",
    borderColor: "border-gray-300",
    icon: "T",
  },
  microsoft_ads: {
    name: "Microsoft",
    color: "text-cyan-700",
    bgColor: "bg-cyan-50",
    borderColor: "border-cyan-200",
    icon: "MS",
  },
  amazon_ads: {
    name: "Amazon",
    color: "text-orange-700",
    bgColor: "bg-orange-50",
    borderColor: "border-orange-200",
    icon: "A",
  },
  pinterest_ads: {
    name: "Pinterest",
    color: "text-red-600",
    bgColor: "bg-red-50",
    borderColor: "border-red-200",
    icon: "P",
  },
};

/**
 * Category icons with better visual representation
 * V3: Added new recommendation types (ab_test, competitor, creative variants)
 */
const categoryConfig: Record<
  string,
  { icon: string; label: string; color: string }
> = {
  budget: { icon: "💰", label: "Budget", color: "text-green-600" },
  targeting: { icon: "🎯", label: "Targeting", color: "text-purple-600" },
  creative: { icon: "🎨", label: "Creative", color: "text-pink-600" },
  bidding: { icon: "📊", label: "Bidding", color: "text-blue-600" },
  timing: { icon: "⏱️", label: "Timing", color: "text-orange-600" },
  general: { icon: "💡", label: "Insight", color: "text-gray-600" },
  // V3: New recommendation types
  ab_test: { icon: "🧪", label: "A/B Test", color: "text-violet-600" },
  competitor: { icon: "👁️", label: "Competitor", color: "text-red-600" },
  landing_page: { icon: "📄", label: "Landing Page", color: "text-teal-600" },
  copy: { icon: "✍️", label: "Ad Copy", color: "text-indigo-600" },
  video: { icon: "🎬", label: "Video", color: "text-rose-600" },
  audience: { icon: "👥", label: "Audience", color: "text-cyan-600" },
};

/**
 * Platform Badge Component
 */
const PlatformBadge = ({ platform }: { platform: string | undefined }) => {
  if (!platform) return null;
  const config = platformConfig[platform];
  if (!config) return null;

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${config.bgColor} ${config.color} ${config.borderColor} border`}
    >
      <span className="font-bold">{config.icon}</span>
      <span className="hidden sm:inline">{config.name}</span>
    </span>
  );
};

/**
 * Category Badge Component
 */
const CategoryBadge = ({
  category,
}: {
  category: SimplifiedRecommendation["category"];
}) => {
  if (!category) return null;
  const config = categoryConfig[category] || categoryConfig.general;

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md bg-gray-100 px-2 py-1 text-xs font-medium ${config.color}`}
    >
      <span>{config.icon}</span>
      <span className="hidden sm:inline">{config.label}</span>
    </span>
  );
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
        return <span className="text-green-600">↑</span>;
      case "down":
        return <span className="text-red-600">↓</span>;
      default:
        return <span className="text-gray-500">→</span>;
    }
  };

  return (
    <div className="mt-4 animate-in fade-in slide-in-from-top-2 rounded-xl border border-gray-200 bg-gradient-to-br from-gray-50 to-white p-4 text-sm shadow-inner duration-200">
      <div className="mb-3 flex items-start justify-between">
        <h4 className="flex items-center gap-2 font-semibold text-gray-900">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-100 text-xs">
            ?
          </span>
          Why this recommendation?
        </h4>
        <button
          onClick={onClose}
          className="flex h-8 w-8 items-center justify-center rounded-full text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600"
          aria-label="Close explanation"
        >
          ✕
        </button>
      </div>

      <div className="space-y-4">
        {/* Data Signal */}
        <div className="rounded-lg bg-white p-3 shadow-sm">
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">
            Data Signal
          </p>
          <p className="text-gray-700">{explainability.dataSignal}</p>
        </div>

        {/* Methodology */}
        <div className="rounded-lg bg-white p-3 shadow-sm">
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">
            How we know
          </p>
          <p className="text-gray-700">{explainability.methodology}</p>
        </div>

        {/* Confidence */}
        <div className="flex items-center gap-3 rounded-lg bg-white p-3 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
            Confidence
          </p>
          <div className="flex flex-1 items-center gap-2">
            <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-gray-200">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  explainability.confidence >= 75
                    ? "bg-gradient-to-r from-green-400 to-green-500"
                    : explainability.confidence >= 50
                      ? "bg-gradient-to-r from-yellow-400 to-yellow-500"
                      : "bg-gradient-to-r from-orange-400 to-orange-500"
                }`}
                style={{ width: `${explainability.confidence}%` }}
              />
            </div>
            <span className="min-w-[3rem] text-right text-sm font-semibold text-gray-700">
              {explainability.confidence}%
            </span>
          </div>
        </div>

        {/* Supporting Metrics */}
        {explainability.supportingMetrics &&
          explainability.supportingMetrics.length > 0 && (
            <div className="rounded-lg bg-white p-3 shadow-sm">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
                Supporting Data
              </p>
              <div className="flex flex-wrap gap-2">
                {explainability.supportingMetrics.map((metric, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-medium"
                  >
                    <span className="text-gray-600">{metric.name}:</span>
                    <span className="text-gray-900">{metric.value}</span>
                    {getTrendIcon(metric.trend)}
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
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-50 px-3 py-2 text-sm font-medium text-blue-600 transition-colors hover:bg-blue-100"
          >
            Learn more
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
            </svg>
          </a>
        )}
      </div>
    </div>
  );
};

/**
 * A/B Test Details Panel Component
 * V3: Shows structured A/B test experiment information
 */
const ABTestDetailsPanel = ({
  details,
}: {
  details: NonNullable<SimplifiedRecommendation["abTestDetails"]>;
}) => (
  <div className="mt-4 rounded-xl border border-violet-200 bg-gradient-to-br from-violet-50 to-purple-50 p-4">
    <div className="mb-3 flex items-center gap-2">
      <span className="text-lg">🧪</span>
      <h4 className="font-semibold text-violet-900">A/B Test Experiment</h4>
    </div>

    <div className="space-y-3">
      {/* Test Element */}
      <div className="rounded-lg bg-white/80 p-3 shadow-sm">
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">
          Testing
        </p>
        <p className="font-medium text-gray-900">{details.testElement}</p>
      </div>

      {/* Variants */}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-gray-200 bg-white/80 p-3 shadow-sm">
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">
            Control (A)
          </p>
          <p className="text-sm text-gray-700">{details.controlVariant}</p>
        </div>
        <div className="rounded-lg border border-violet-200 bg-violet-50/50 p-3 shadow-sm">
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-violet-600">
            Test (B)
          </p>
          <p className="text-sm text-gray-700">{details.testVariant}</p>
        </div>
      </div>

      {/* Hypothesis */}
      <div className="rounded-lg bg-white/80 p-3 shadow-sm">
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">
          Hypothesis
        </p>
        <p className="text-sm italic text-gray-700">&ldquo;{details.hypothesis}&rdquo;</p>
      </div>

      {/* Metrics row */}
      <div className="flex flex-wrap gap-2">
        <span className="inline-flex items-center gap-1 rounded-full border border-violet-200 bg-violet-100 px-3 py-1.5 text-xs font-semibold text-violet-700">
          📊 Measure: {details.primaryMetric}
        </span>
        <span className="inline-flex items-center gap-1 rounded-full border border-gray-200 bg-gray-100 px-3 py-1.5 text-xs font-medium text-gray-700">
          ⏱️ {details.recommendedDuration} days
        </span>
        {details.trafficSplit && (
          <span className="inline-flex items-center gap-1 rounded-full border border-gray-200 bg-gray-100 px-3 py-1.5 text-xs font-medium text-gray-700">
            📊 Split: {details.trafficSplit}
          </span>
        )}
        {details.minSampleSize && (
          <span className="inline-flex items-center gap-1 rounded-full border border-gray-200 bg-gray-100 px-3 py-1.5 text-xs font-medium text-gray-700">
            👥 Min: {details.minSampleSize.toLocaleString()} samples
          </span>
        )}
      </div>
    </div>
  </div>
);

/**
 * Competitor Insight Panel Component
 * V3: Shows competitor analysis information
 */
const CompetitorInsightPanel = ({
  insight,
}: {
  insight: NonNullable<SimplifiedRecommendation["competitorInsight"]>;
}) => {
  const sourceLabels: Record<string, string> = {
    ad_library: "Ad Library",
    auction_insights: "Auction Insights",
    market_analysis: "Market Analysis",
  };

  const getTrendIcon = (trend: "up" | "down" | "stable") => {
    switch (trend) {
      case "up":
        return <span className="text-red-600">↑</span>;
      case "down":
        return <span className="text-green-600">↓</span>;
      default:
        return <span className="text-gray-500">→</span>;
    }
  };

  return (
    <div className="mt-4 rounded-xl border border-red-200 bg-gradient-to-br from-red-50 to-orange-50 p-4">
      <div className="mb-3 flex items-center gap-2">
        <span className="text-lg">👁️</span>
        <h4 className="font-semibold text-red-900">Competitor Intelligence</h4>
      </div>

      <div className="space-y-3">
        {/* Competitor name and source */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-3 py-1.5 text-sm font-semibold text-red-700">
            {insight.competitorName}
          </span>
          {insight.source && (
            <span className="inline-flex items-center gap-1 rounded-full border border-gray-200 bg-white px-2.5 py-1 text-xs font-medium text-gray-600">
              📡 {sourceLabels[insight.source] || insight.source}
            </span>
          )}
          {insight.detectedAt && (
            <span className="text-xs text-gray-500">
              Detected {new Date(insight.detectedAt).toLocaleDateString()}
            </span>
          )}
        </div>

        {/* Observation */}
        <div className="rounded-lg bg-white/80 p-3 shadow-sm">
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">
            Observation
          </p>
          <p className="text-sm text-gray-700">{insight.observation}</p>
        </div>

        {/* Competitor metric */}
        {insight.competitorMetric && (
          <div className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-red-50/50 px-3 py-2">
            <span className="text-xs font-semibold text-gray-600">
              {insight.competitorMetric.name}:
            </span>
            <span className="font-bold text-gray-900">
              {insight.competitorMetric.value}
            </span>
            {getTrendIcon(insight.competitorMetric.trend)}
          </div>
        )}
      </div>
    </div>
  );
};

/**
 * Creative Details Panel Component
 * V3: Shows creative suggestion details (copy, video, landing page, etc.)
 */
const CreativeDetailsPanel = ({
  details,
}: {
  details: NonNullable<SimplifiedRecommendation["creativeDetails"]>;
}) => {
  const typeConfig: Record<
    string,
    {
      icon: string;
      label: string;
      containerClass: string;
      titleClass: string;
      suggestedBorderClass: string;
      suggestedBgClass: string;
      suggestedLabelClass: string;
    }
  > = {
    copy: {
      icon: "✍️",
      label: "Ad Copy",
      containerClass: "border-indigo-200 bg-gradient-to-br from-indigo-50 to-purple-50",
      titleClass: "text-indigo-900",
      suggestedBorderClass: "border-indigo-200",
      suggestedBgClass: "bg-indigo-50/50",
      suggestedLabelClass: "text-indigo-600",
    },
    image: {
      icon: "🖼️",
      label: "Image",
      containerClass: "border-pink-200 bg-gradient-to-br from-pink-50 to-purple-50",
      titleClass: "text-pink-900",
      suggestedBorderClass: "border-pink-200",
      suggestedBgClass: "bg-pink-50/50",
      suggestedLabelClass: "text-pink-600",
    },
    video: {
      icon: "🎬",
      label: "Video",
      containerClass: "border-rose-200 bg-gradient-to-br from-rose-50 to-purple-50",
      titleClass: "text-rose-900",
      suggestedBorderClass: "border-rose-200",
      suggestedBgClass: "bg-rose-50/50",
      suggestedLabelClass: "text-rose-600",
    },
    landing_page: {
      icon: "📄",
      label: "Landing Page",
      containerClass: "border-teal-200 bg-gradient-to-br from-teal-50 to-purple-50",
      titleClass: "text-teal-900",
      suggestedBorderClass: "border-teal-200",
      suggestedBgClass: "bg-teal-50/50",
      suggestedLabelClass: "text-teal-600",
    },
  };

  const config = typeConfig[details.creativeType] || typeConfig.copy;

  return (
    <div className={`mt-4 rounded-xl border p-4 ${config.containerClass}`}>
      <div className="mb-3 flex items-center gap-2">
        <span className="text-lg">{config.icon}</span>
        <h4 className={`font-semibold ${config.titleClass}`}>{config.label} Suggestion</h4>
      </div>

      <div className="space-y-3">
        {/* Current vs Suggested */}
        {details.currentVersion && (
          <div className="rounded-lg border border-gray-200 bg-white/80 p-3 shadow-sm">
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">
              Current
            </p>
            <p className="text-sm text-gray-600 line-through decoration-gray-400">
              {details.currentVersion}
            </p>
          </div>
        )}

        <div className={`rounded-lg border p-3 shadow-sm ${config.suggestedBorderClass} ${config.suggestedBgClass}`}>
          <p className={`mb-1 text-xs font-semibold uppercase tracking-wide ${config.suggestedLabelClass}`}>
            Suggested
          </p>
          <p className="text-sm font-medium text-gray-900">{details.suggestedVersion}</p>
        </div>

        {/* Examples */}
        {details.examples && details.examples.length > 0 && (
          <div className="rounded-lg bg-white/80 p-3 shadow-sm">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
              Inspiration Examples
            </p>
            <ul className="space-y-1.5">
              {details.examples.map((example, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-gray-700">
                  <span className="mt-1 text-xs text-gray-400">•</span>
                  {example}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Best practices */}
        {details.bestPractices && details.bestPractices.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {details.bestPractices.map((practice, i) => (
              <span
                key={i}
                className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700"
              >
                ✓ {practice}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

/**
 * Modern Filter Controls Component
 */
const FilterControls = ({
  sortBy,
  setSortBy,
  categoryFilter,
  setCategoryFilter,
  urgencyFilter,
  setUrgencyFilter,
}: {
  sortBy: SortOption;
  setSortBy: (v: SortOption) => void;
  categoryFilter: CategoryFilter;
  setCategoryFilter: (v: CategoryFilter) => void;
  urgencyFilter: UrgencyFilter;
  setUrgencyFilter: (v: UrgencyFilter) => void;
}) => (
  <div className="mb-6 flex flex-wrap items-center gap-3 rounded-xl border border-gray-200 bg-gray-50/50 p-3 backdrop-blur-sm">
    {/* Sort */}
    <div className="flex items-center gap-2">
      <label
        htmlFor="sort-select"
        className="text-xs font-semibold uppercase tracking-wide text-gray-500"
      >
        Sort
      </label>
      <select
        id="sort-select"
        value={sortBy}
        onChange={e => setSortBy(e.target.value as SortOption)}
        className="min-h-[44px] rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-700 shadow-sm transition-colors hover:border-gray-300 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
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
        className="text-xs font-semibold uppercase tracking-wide text-gray-500"
      >
        Category
      </label>
      <select
        id="category-select"
        value={categoryFilter}
        onChange={e => setCategoryFilter(e.target.value as CategoryFilter)}
        className="min-h-[44px] rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-700 shadow-sm transition-colors hover:border-gray-300 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
      >
        <option value="all">All Categories</option>
        <option value="budget">💰 Budget</option>
        <option value="targeting">🎯 Targeting</option>
        <option value="creative">🎨 Creative</option>
        <option value="bidding">📊 Bidding</option>
        <option value="timing">⏱️ Timing</option>
        <option value="general">💡 General</option>
        <option value="ab_test">🧪 A/B Test</option>
        <option value="competitor">👁️ Competitor</option>
        <option value="landing_page">📄 Landing Page</option>
        <option value="copy">✍️ Ad Copy</option>
        <option value="video">🎬 Video</option>
        <option value="audience">👥 Audience</option>
      </select>
    </div>

    {/* Urgency filter */}
    <div className="flex items-center gap-2">
      <label
        htmlFor="urgency-select"
        className="text-xs font-semibold uppercase tracking-wide text-gray-500"
      >
        Urgency
      </label>
      <select
        id="urgency-select"
        value={urgencyFilter}
        onChange={e => setUrgencyFilter(e.target.value as UrgencyFilter)}
        className="min-h-[44px] rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-700 shadow-sm transition-colors hover:border-gray-300 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
      >
        <option value="all">Any Urgency</option>
        <option value="high">🔥 High</option>
        <option value="medium">⏰ Medium</option>
        <option value="low">📋 Low</option>
      </select>
    </div>
  </div>
);

/**
 * Recommendations Component
 *
 * V3 Enhancement: Modern card design, platform badges, improved mobile UX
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
  const { trackViewBatch, trackClick, trackAction } =
    useRecommendationTracking();

  // Track recommendations viewed on mount
  useEffect(() => {
    if (data && data.length > 0) {
      track("recommendation_viewed", {
        count: data.length,
        layout,
        industry: industry ?? "all",
      });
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
    track("recommendation_clicked", {
      recommendationId: rec.id,
      title: rec.title,
      category: rec.category ?? "general",
      actionLabel: rec.action?.label,
    });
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

  // Filter and sort recommendations
  const processedData = useMemo(() => {
    let filtered = [...data];

    if (industry) {
      filtered = filtered.filter(
        rec =>
          !rec.industries ||
          rec.industries.length === 0 ||
          rec.industries.includes(industry)
      );
    }

    if (categoryFilter !== "all") {
      filtered = filtered.filter(rec => rec.category === categoryFilter);
    }

    if (urgencyFilter !== "all") {
      filtered = filtered.filter(rec => rec.urgency === urgencyFilter);
    }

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

  // Empty state
  if (!processedData || processedData.length === 0) {
    return (
      <div className="rounded-2xl border border-gray-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-gray-100">
          <svg className="h-8 w-8 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
          </svg>
        </div>
        <h2 className="mb-2 text-lg font-semibold text-gray-900">
          No recommendations yet
        </h2>
        <p className="text-sm text-gray-600">
          Keep monitoring your performance - we&apos;ll surface insights as they emerge.
        </p>
      </div>
    );
  }

  const getImpactConfig = (impact: string | undefined) => {
    if (!impact) return { level: "medium" as const, gradient: "from-amber-50 to-yellow-50", border: "border-amber-200", badge: "bg-amber-100 text-amber-700" };
    const lower = impact.toLowerCase();
    if (lower.includes("high") || lower.includes("significant") || lower.includes("major")) {
      return { level: "high" as const, gradient: "from-rose-50 to-red-50", border: "border-rose-200", badge: "bg-rose-100 text-rose-700" };
    }
    if (lower.includes("low") || lower.includes("minor")) {
      return { level: "low" as const, gradient: "from-sky-50 to-blue-50", border: "border-sky-200", badge: "bg-sky-100 text-sky-700" };
    }
    return { level: "medium" as const, gradient: "from-amber-50 to-yellow-50", border: "border-amber-200", badge: "bg-amber-100 text-amber-700" };
  };

  const getUrgencyBadge = (urgency: SimplifiedRecommendation["urgency"]) => {
    if (!urgency || urgency === "low") return null;
    const config = {
      high: { bg: "bg-red-100", text: "text-red-700", icon: "🔥", label: "Urgent" },
      medium: { bg: "bg-amber-100", text: "text-amber-700", icon: "⏰", label: "Act Soon" },
    };
    const { bg, text, icon, label } = config[urgency];
    return (
      <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${text} ${bg}`}>
        <span>{icon}</span>
        <span className="hidden sm:inline">{label}</span>
      </span>
    );
  };

  // List layout
  if (layout === "list") {
    return (
      <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
        <h2 className="mb-2 text-xl font-bold text-gray-900">
          Your Action Plan
        </h2>
        <p className="mb-6 text-sm text-gray-600">
          Suggested improvements based on your current performance
        </p>

        {showFilters && (
          <FilterControls
            sortBy={sortBy}
            setSortBy={setSortBy}
            categoryFilter={categoryFilter}
            setCategoryFilter={setCategoryFilter}
            urgencyFilter={urgencyFilter}
            setUrgencyFilter={setUrgencyFilter}
          />
        )}

        <div className="space-y-4">
          {processedData.map((rec, index) => {
            const impactConfig = getImpactConfig(rec.estimatedImpact);
            const isExpanded = expandedId === rec.id;
            const isLocked = rec.locked ?? false;

            return (
              <div
                key={rec.id || index}
                className={`group relative overflow-hidden rounded-xl border-l-4 ${impactConfig.border} bg-gradient-to-r ${impactConfig.gradient} p-4 transition-all duration-200 hover:shadow-md active:scale-[0.99] sm:p-5`}
              >
                <div className="flex items-start gap-4">
                  {/* Category/Index indicator */}
                  <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl border border-gray-200 bg-white text-lg shadow-sm">
                    {rec.category ? categoryConfig[rec.category]?.icon || "💡" : index + 1}
                  </div>

                  <div className="min-w-0 flex-1">
                    {/* Header row */}
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-gray-900">
                        {rec.title}
                      </h3>
                      <PlatformBadge platform={rec.platform} />
                      {getUrgencyBadge(rec.urgency)}
                    </div>

                    <p className="mb-3 text-sm leading-relaxed text-gray-700">
                      {rec.reason}
                    </p>

                    {/* Expected Outcome */}
                    {rec.expectedOutcome && !isLocked && (
                      <div className="mb-3 inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm">
                        <span className="font-semibold text-emerald-600">Expected:</span>
                        <span className="text-emerald-800">
                          {rec.expectedOutcome.direction === "improve" && "↑ "}
                          {rec.expectedOutcome.direction === "increase" && "↑ "}
                          {rec.expectedOutcome.direction === "decrease" && "↓ "}
                          {rec.expectedOutcome.direction === "reduce_waste" && "↓ "}
                          {rec.expectedOutcome.metric} {rec.expectedOutcome.rangePct[0]}-{rec.expectedOutcome.rangePct[1]}%
                        </span>
                      </div>
                    )}

                    {/* Action row */}
                    <div className="flex flex-wrap items-center gap-3">
                      <span className={`rounded-full px-3 py-1.5 text-xs font-bold ${impactConfig.badge}`}>
                        {rec.estimatedImpact || "Medium Impact"}
                      </span>
                      {rec.explainability && !isLocked && (
                        <button
                          onClick={() => handleExplainabilityToggle(rec, isExpanded)}
                          className="min-h-[44px] rounded-lg px-3 py-2 text-sm font-medium text-blue-600 transition-colors hover:bg-blue-50 active:bg-blue-100"
                        >
                          {isExpanded ? "Hide details" : "Why?"}
                        </button>
                      )}
                      {!isLocked && rec.action && (
                        <a
                          href={rec.action.url || "#"}
                          onClick={() => handleActionClick(rec)}
                          className="ml-auto min-h-[44px] rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-all hover:bg-indigo-700 hover:shadow active:scale-95"
                        >
                          {rec.action.label} →
                        </a>
                      )}
                    </div>

                    {/* Explainability panel */}
                    {!isLocked && rec.explainability && (
                      <ExplainabilityPanel
                        explainability={rec.explainability}
                        isOpen={isExpanded}
                        onClose={() => setExpandedId(null)}
                      />
                    )}

                    {/* V3: Type-specific detail panels */}
                    {!isLocked && rec.abTestDetails && (
                      <ABTestDetailsPanel details={rec.abTestDetails} />
                    )}
                    {!isLocked && rec.competitorInsight && (
                      <CompetitorInsightPanel insight={rec.competitorInsight} />
                    )}
                    {!isLocked && rec.creativeDetails && (
                      <CreativeDetailsPanel details={rec.creativeDetails} />
                    )}
                  </div>
                </div>

                {/* Lock overlay */}
                {isLocked && (
                  <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-r from-white/95 to-white/98 backdrop-blur-[2px]">
                    <div className="text-center">
                      <span className="text-3xl">🔒</span>
                      <p className="mt-2 text-sm text-gray-600">
                        <button
                          onClick={() => handleUpgradeClick(rec)}
                          className="min-h-[44px] rounded-lg bg-gradient-to-r from-purple-600 to-indigo-600 px-4 py-2 font-semibold text-white shadow-lg transition-all hover:from-purple-700 hover:to-indigo-700 hover:shadow-xl active:scale-95"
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

  // Card layout (default) - modern design
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
      {showTitle && (
        <div className="mb-6">
          <h2 className="text-xl font-bold text-gray-900">Recommendations</h2>
          <p className="mt-1 text-sm text-gray-600">
            Actions that could improve your results
          </p>
        </div>
      )}

      {showFilters && (
        <FilterControls
          sortBy={sortBy}
          setSortBy={setSortBy}
          categoryFilter={categoryFilter}
          setCategoryFilter={setCategoryFilter}
          urgencyFilter={urgencyFilter}
          setUrgencyFilter={setUrgencyFilter}
        />
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {processedData.map((rec, index) => {
          const impactConfig = getImpactConfig(rec.estimatedImpact);
          const isExpanded = expandedId === rec.id;
          const isLocked = rec.locked ?? false;

          return (
            <div
              key={rec.id || index}
              className={`group relative overflow-hidden rounded-2xl border-2 ${impactConfig.border} bg-gradient-to-br ${impactConfig.gradient} p-5 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-lg active:translate-y-0 ${isLocked ? "" : ""}`}
            >
              {/* Header */}
              <div className="mb-4 flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <CategoryBadge category={rec.category} />
                  <PlatformBadge platform={rec.platform} />
                </div>
                <div className="flex items-center gap-2">
                  {getUrgencyBadge(rec.urgency)}
                  {rec.priority && rec.priority <= 2 && (
                    <span className="rounded-full bg-gradient-to-r from-purple-500 to-indigo-500 px-3 py-1 text-xs font-bold text-white shadow-sm">
                      #1 Priority
                    </span>
                  )}
                </div>
              </div>

              {/* Title */}
              <h3 className="mb-2 text-base font-bold leading-tight text-gray-900 sm:text-lg">
                {rec.title}
              </h3>

              {/* Description */}
              <p className="mb-4 text-sm leading-relaxed text-gray-700">
                {rec.reason}
              </p>

              {/* Expected Outcome */}
              {rec.expectedOutcome && !isLocked && (
                <div className="mb-4 rounded-xl border border-emerald-200 bg-gradient-to-r from-emerald-50 to-teal-50 p-3">
                  <div className="flex items-center gap-2 text-sm">
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-700">
                      Expected
                    </span>
                    <span className="font-medium text-emerald-800">
                      {rec.expectedOutcome.direction === "improve" && "↑ Improve "}
                      {rec.expectedOutcome.direction === "increase" && "↑ Increase "}
                      {rec.expectedOutcome.direction === "decrease" && "↓ Decrease "}
                      {rec.expectedOutcome.direction === "reduce_waste" && "↓ Reduce "}
                      {rec.expectedOutcome.metric} by {rec.expectedOutcome.rangePct[0]}-{rec.expectedOutcome.rangePct[1]}%
                    </span>
                  </div>
                </div>
              )}

              {/* Evidence chips */}
              {rec.evidence && rec.evidence.length > 0 && !isLocked && (
                <div className="mb-4 flex flex-wrap gap-2">
                  {rec.evidence.slice(0, 3).map((e, i) => (
                    <span
                      key={i}
                      className="rounded-full border border-gray-200 bg-white/80 px-3 py-1 text-xs font-medium text-gray-600 shadow-sm"
                    >
                      {e}
                    </span>
                  ))}
                </div>
              )}

              {/* Footer */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-200/60 pt-4">
                <div className="flex items-center gap-3">
                  <span className={`rounded-full px-3 py-1.5 text-xs font-bold ${impactConfig.badge}`}>
                    {rec.estimatedImpact || "Medium"}
                  </span>
                  {rec.explainability && !isLocked && (
                    <button
                      onClick={() => handleExplainabilityToggle(rec, isExpanded)}
                      className="min-h-[44px] rounded-lg px-3 py-2 text-sm font-medium text-blue-600 transition-colors hover:bg-blue-50 active:bg-blue-100"
                    >
                      {isExpanded ? "Hide" : "Why?"}
                    </button>
                  )}
                </div>
                {!isLocked && rec.action && (
                  <a
                    href={rec.action.url || "#"}
                    onClick={() => handleActionClick(rec)}
                    className="min-h-[44px] rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-md transition-all hover:from-indigo-700 hover:to-blue-700 hover:shadow-lg active:scale-95"
                  >
                    {rec.action.label} →
                  </a>
                )}
              </div>

              {/* Explainability panel */}
              {!isLocked && rec.explainability && (
                <ExplainabilityPanel
                  explainability={rec.explainability}
                  isOpen={isExpanded}
                  onClose={() => setExpandedId(null)}
                />
              )}

              {/* V3: Type-specific detail panels */}
              {!isLocked && rec.abTestDetails && (
                <ABTestDetailsPanel details={rec.abTestDetails} />
              )}
              {!isLocked && rec.competitorInsight && (
                <CompetitorInsightPanel insight={rec.competitorInsight} />
              )}
              {!isLocked && rec.creativeDetails && (
                <CreativeDetailsPanel details={rec.creativeDetails} />
              )}

              {/* Lock overlay */}
              {isLocked && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-t from-white via-white/98 to-white/90 backdrop-blur-[2px]">
                  <span className="mb-3 text-4xl">🔒</span>
                  <p className="mb-4 px-6 text-center text-sm text-gray-600">
                    Unlock full recommendation details
                  </p>
                  <button
                    onClick={() => handleUpgradeClick(rec)}
                    className="min-h-[44px] rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 px-6 py-3 font-semibold text-white shadow-lg transition-all hover:from-purple-700 hover:to-indigo-700 hover:shadow-xl active:scale-95"
                  >
                    Upgrade to Pro ✨
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Call to action footer */}
      {processedData.length > 0 && (
        <div className="mt-8 rounded-xl border border-blue-200 bg-gradient-to-r from-blue-50 to-indigo-50 p-5">
          <p className="flex items-center gap-3 text-sm text-blue-900">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-100 text-lg">
              💬
            </span>
            <span>
              <span className="font-semibold">Next step:</span> Try the top
              recommendation and monitor results for 1-2 weeks to see impact.
            </span>
          </p>
        </div>
      )}
    </div>
  );
};
