import React, { useState, useEffect, useMemo } from 'react';
import type { SimplifiedRecommendation } from '../../types/simplified-dashboard';
import { track } from '../../lib/analytics';
import { useRecommendationTracking } from '../../hooks/useRecommendationTracking';

type SortOption = 'priority' | 'impact' | 'confidence' | 'urgency';
type CategoryFilter = SimplifiedRecommendation['category'] | 'all';
type UrgencyFilter = 'all' | 'high' | 'medium' | 'low';

interface RecommendationsProps {
  data: SimplifiedRecommendation[];
  /** Show as cards or list */
  layout?: 'cards' | 'list';
  /** Current industry for filtering recommendations */
  industry?: string;
  /** Callback when user clicks upgrade on locked content */
  onUpgradeClick?: () => void;
  /** Show filter/sort controls (V2) */
  showFilters?: boolean;
}

/**
 * Category icons for recommendations
 */
const categoryIcons: Record<string, string> = {
  budget: '$',
  targeting: 'O',
  creative: '*',
  bidding: '^',
  timing: 'T',
  general: 'i',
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
  explainability: NonNullable<SimplifiedRecommendation['explainability']>;
  isOpen: boolean;
  onClose: () => void;
}) => {
  if (!isOpen) return null;

  const getTrendIcon = (trend: 'up' | 'down' | 'stable') => {
    switch (trend) {
      case 'up': return <span className="text-green-600">&#8593;</span>;
      case 'down': return <span className="text-red-600">&#8595;</span>;
      default: return <span className="text-gray-500">&#8594;</span>;
    }
  };

  return (
    <div className="mt-3 p-3 bg-gray-50 border border-gray-200 rounded-lg text-sm">
      <div className="flex justify-between items-start mb-2">
        <h4 className="font-semibold text-gray-900">Why this recommendation?</h4>
        <button
          onClick={onClose}
          className="text-gray-400 hover:text-gray-600 text-lg leading-none"
          aria-label="Close explanation"
        >
          &times;
        </button>
      </div>

      <div className="space-y-3">
        {/* Data Signal */}
        <div>
          <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">Data Signal</p>
          <p className="text-gray-700">{explainability.dataSignal}</p>
        </div>

        {/* Methodology */}
        <div>
          <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">How we know</p>
          <p className="text-gray-700">{explainability.methodology}</p>
        </div>

        {/* Confidence */}
        <div className="flex items-center gap-2">
          <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">Confidence</p>
          <div className="flex items-center gap-1">
            <div className="w-16 h-2 bg-gray-200 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full ${
                  explainability.confidence >= 75
                    ? 'bg-green-500'
                    : explainability.confidence >= 50
                    ? 'bg-yellow-500'
                    : 'bg-orange-500'
                }`}
                style={{ width: `${explainability.confidence}%` }}
              />
            </div>
            <span className="text-xs text-gray-600">{explainability.confidence}%</span>
          </div>
        </div>

        {/* Supporting Metrics */}
        {explainability.supportingMetrics && explainability.supportingMetrics.length > 0 && (
          <div>
            <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">Supporting Data</p>
            <div className="flex flex-wrap gap-2">
              {explainability.supportingMetrics.map((metric, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1 px-2 py-1 bg-white border border-gray-200 rounded text-xs"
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
            className="text-blue-600 hover:text-blue-800 text-xs inline-flex items-center gap-1"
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
  layout = 'cards',
  industry,
  onUpgradeClick,
  showFilters = false,
}: RecommendationsProps) => {
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [sortBy, setSortBy] = useState<SortOption>('priority');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [urgencyFilter, setUrgencyFilter] = useState<UrgencyFilter>('all');

  // D3 Data Feedback: Track interactions to improve recommendation ranking
  const { trackViewBatch, trackClick, trackDismiss, trackAction } = useRecommendationTracking();

  // Track recommendations viewed on mount (both analytics and D3 feedback)
  useEffect(() => {
    if (data && data.length > 0) {
      // Client-side analytics
      track("recommendation_viewed", {
        count: data.length,
        layout,
        industry: industry ?? 'all',
      });
      // D3 feedback loop: record views in database
      trackViewBatch(data);
    }
  }, [data, layout, industry, trackViewBatch]);

  // Handler for toggling explainability panel with tracking
  const handleExplainabilityToggle = (rec: SimplifiedRecommendation, isCurrentlyExpanded: boolean) => {
    if (!isCurrentlyExpanded) {
      track("recommendation_explainability_viewed", {
        recommendationId: rec.id,
        title: rec.title,
        category: rec.category ?? 'general',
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
      category: rec.category ?? 'general',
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
        rec => !rec.industries || rec.industries.length === 0 || rec.industries.includes(industry)
      );
    }

    // V2: Filter by category
    if (categoryFilter !== 'all') {
      filtered = filtered.filter(rec => rec.category === categoryFilter);
    }

    // V2: Filter by urgency
    if (urgencyFilter !== 'all') {
      filtered = filtered.filter(rec => rec.urgency === urgencyFilter);
    }

    // V2: Sort based on selected option
    switch (sortBy) {
      case 'impact':
        filtered.sort((a, b) => (b.impactScore ?? 3) - (a.impactScore ?? 3));
        break;
      case 'confidence':
        filtered.sort((a, b) => (b.confidenceScore ?? 3) - (a.confidenceScore ?? 3));
        break;
      case 'urgency':
        const urgencyOrder = { high: 0, medium: 1, low: 2 };
        filtered.sort((a, b) =>
          (urgencyOrder[a.urgency ?? 'low'] ?? 2) - (urgencyOrder[b.urgency ?? 'low'] ?? 2)
        );
        break;
      case 'priority':
      default:
        filtered.sort((a, b) => (a.priority ?? 99) - (b.priority ?? 99));
        break;
    }

    return filtered;
  }, [data, industry, categoryFilter, urgencyFilter, sortBy]);

  if (!processedData || processedData.length === 0) {
    return (
      <div className="bg-white p-4 sm:p-6 rounded-lg shadow">
        <h2 className="text-lg sm:text-xl font-semibold text-gray-800 mb-4">Recommendations</h2>
        <p className="text-gray-600 text-sm">No recommendations at this time. Keep monitoring your performance!</p>
      </div>
    );
  }

  /**
   * Get impact severity for visual styling
   */
  const getImpactLevel = (impact: string | undefined): 'high' | 'medium' | 'low' => {
    if (!impact) return 'medium';
    const lower = impact.toLowerCase();
    if (lower.includes('high') || lower.includes('significant') || lower.includes('major')) {
      return 'high';
    }
    if (lower.includes('low') || lower.includes('minor')) {
      return 'low';
    }
    return 'medium';
  };

  const impactColors = {
    high: { bg: 'bg-red-50', border: 'border-red-200', badge: 'bg-red-100 text-red-800', emoji: '🔥' },
    medium: { bg: 'bg-yellow-50', border: 'border-yellow-200', badge: 'bg-yellow-100 text-yellow-800', emoji: '⚡' },
    low: { bg: 'bg-blue-50', border: 'border-blue-200', badge: 'bg-blue-100 text-blue-800', emoji: '💡' },
  };

  if (layout === 'list') {
    return (
      <div className="bg-white p-4 sm:p-6 rounded-lg shadow">
        <h2 className="text-lg sm:text-xl font-semibold text-gray-800 mb-4">Your Action Plan</h2>
        <p className="text-sm text-gray-600 mb-6">Suggested improvements based on your current performance</p>

        {/* V2: Filter controls */}
        {showFilters && (
          <div className="flex flex-wrap gap-3 mb-4 p-3 bg-gray-50 rounded-lg">
            <div className="flex items-center gap-2">
              <label htmlFor="list-sort-select" className="text-xs text-gray-500 font-medium">Sort:</label>
              <select
                id="list-sort-select"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className="text-xs border border-gray-200 rounded px-2 py-1 bg-white"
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
                className={`relative ${colors.bg} border-l-4 ${colors.border} pl-4 py-3 rounded ${isLocked ? 'overflow-hidden' : ''}`}
              >
                <div className="flex items-start gap-3">
                  <div className="flex-shrink-0 w-8 h-8 rounded-full bg-white border border-gray-200 flex items-center justify-center text-sm font-bold text-gray-600">
                    {rec.category ? categoryIcons[rec.category] || (index + 1) : index + 1}
                  </div>
                  <div className="flex-grow">
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-gray-900">{rec.title}</h3>
                      {rec.urgency && rec.urgency !== 'low' && (
                        <span className={`text-xs font-semibold px-1.5 py-0.5 rounded ${
                          rec.urgency === 'high' ? 'bg-red-100 text-red-700' : 'bg-yellow-100 text-yellow-700'
                        }`}>
                          {rec.urgency === 'high' ? '🔥' : '⏰'}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-gray-700 mt-1">{rec.reason}</p>

                    {/* V2: Expected Outcome (only for unlocked) */}
                    {rec.expectedOutcome && !isLocked && (
                      <div className="mt-2 p-2 bg-blue-50 border border-blue-100 rounded text-xs inline-block">
                        <span className="text-blue-600 font-medium">Expected: </span>
                        <span className="text-blue-800">
                          {rec.expectedOutcome.direction === 'improve' && '↑ Improve '}
                          {rec.expectedOutcome.direction === 'increase' && '↑ Increase '}
                          {rec.expectedOutcome.direction === 'decrease' && '↓ Decrease '}
                          {rec.expectedOutcome.direction === 'reduce_waste' && '↓ Reduce '}
                          {rec.expectedOutcome.metric} by {rec.expectedOutcome.rangePct[0]}-{rec.expectedOutcome.rangePct[1]}%
                        </span>
                      </div>
                    )}

                    <div className="mt-2 flex items-center gap-3">
                      <span className={`text-xs font-semibold px-2 py-1 rounded ${colors.badge}`}>
                        Impact: {rec.estimatedImpact || 'TBD'}
                      </span>
                      {rec.explainability && !isLocked && (
                        <button
                          onClick={() => handleExplainabilityToggle(rec, isExpanded)}
                          className="text-xs text-blue-600 hover:text-blue-800 underline"
                        >
                          {isExpanded ? 'Hide details' : 'Why?'}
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
                      <p className="text-xs text-gray-600 mt-1">
                        <button
                          onClick={() => handleUpgradeClick(rec)}
                          className="text-purple-600 hover:text-purple-800 font-medium underline"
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
    <div className="flex flex-wrap gap-3 mb-4 p-3 bg-gray-50 rounded-lg">
      {/* Sort */}
      <div className="flex items-center gap-2">
        <label htmlFor="sort-select" className="text-xs text-gray-500 font-medium">Sort:</label>
        <select
          id="sort-select"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortOption)}
          className="text-xs border border-gray-200 rounded px-2 py-1 bg-white"
        >
          <option value="priority">Priority</option>
          <option value="impact">Impact</option>
          <option value="confidence">Confidence</option>
          <option value="urgency">Urgency</option>
        </select>
      </div>

      {/* Category filter */}
      <div className="flex items-center gap-2">
        <label htmlFor="category-select" className="text-xs text-gray-500 font-medium">Category:</label>
        <select
          id="category-select"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value as CategoryFilter)}
          className="text-xs border border-gray-200 rounded px-2 py-1 bg-white"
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
        <label htmlFor="urgency-select" className="text-xs text-gray-500 font-medium">Urgency:</label>
        <select
          id="urgency-select"
          value={urgencyFilter}
          onChange={(e) => setUrgencyFilter(e.target.value as UrgencyFilter)}
          className="text-xs border border-gray-200 rounded px-2 py-1 bg-white"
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
  const getUrgencyBadge = (urgency: SimplifiedRecommendation['urgency']) => {
    if (!urgency || urgency === 'low') return null;
    const config = {
      high: { bg: 'bg-red-100', text: 'text-red-700' },
      medium: { bg: 'bg-yellow-100', text: 'text-yellow-700' },
    };
    const { bg, text } = config[urgency];
    return (
      <span className={`text-xs font-semibold ${text} ${bg} px-1.5 py-0.5 rounded`}>
        {urgency === 'high' ? '🔥' : '⏰'}
      </span>
    );
  };

  // Card layout (default)
  return (
    <div className="bg-white p-4 sm:p-6 rounded-lg shadow">
      <h2 className="text-lg sm:text-xl font-semibold text-gray-800 mb-2">Recommendations</h2>
      <p className="text-sm text-gray-600 mb-4">Actions that could improve your results</p>

      {/* V2: Filter controls */}
      {showFilters && <FilterControls />}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {processedData.map((rec, index) => {
          const level = getImpactLevel(rec.estimatedImpact);
          const colors = impactColors[level];
          const isExpanded = expandedId === rec.id;
          const isLocked = rec.locked ?? false;

          return (
            <div
              key={rec.id || index}
              className={`relative ${colors.bg} border-2 ${colors.border} rounded-lg p-4 hover:shadow-md transition-shadow ${isLocked ? 'overflow-hidden' : ''}`}
            >
              {/* Header with category, title, and badges */}
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-start gap-2">
                  {rec.category && (
                    <span className="flex-shrink-0 w-6 h-6 rounded bg-white border border-gray-200 flex items-center justify-center text-xs font-bold text-gray-600">
                      {categoryIcons[rec.category] || '#'}
                    </span>
                  )}
                  <h3 className="font-bold text-gray-900 text-sm">{rec.title}</h3>
                </div>
                <div className="flex items-center gap-1.5">
                  {getUrgencyBadge(rec.urgency)}
                  {rec.priority && rec.priority <= 2 && (
                    <span className="text-xs bg-purple-100 text-purple-800 px-2 py-0.5 rounded font-medium">
                      Priority
                    </span>
                  )}
                </div>
              </div>

              <p className="text-sm text-gray-700 leading-relaxed mb-3">
                {rec.reason}
              </p>

              {/* V2: Expected Outcome (only for unlocked) */}
              {rec.expectedOutcome && !isLocked && (
                <div className="mb-3 p-2 bg-blue-50 border border-blue-100 rounded text-xs">
                  <span className="text-blue-600 font-medium">Expected: </span>
                  <span className="text-blue-800">
                    {rec.expectedOutcome.direction === 'improve' && '↑ Improve '}
                    {rec.expectedOutcome.direction === 'increase' && '↑ Increase '}
                    {rec.expectedOutcome.direction === 'decrease' && '↓ Decrease '}
                    {rec.expectedOutcome.direction === 'reduce_waste' && '↓ Reduce '}
                    {rec.expectedOutcome.metric} by {rec.expectedOutcome.rangePct[0]}-{rec.expectedOutcome.rangePct[1]}%
                  </span>
                </div>
              )}

              {/* V2: Evidence chips (only for unlocked) */}
              {rec.evidence && rec.evidence.length > 0 && !isLocked && (
                <div className="flex flex-wrap gap-1.5 mb-3">
                  {rec.evidence.slice(0, 3).map((e, i) => (
                    <span
                      key={i}
                      className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded"
                    >
                      {e}
                    </span>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between pt-3 border-t border-gray-200">
                <div className="flex items-center gap-3">
                  <span className={`text-xs font-bold px-2 py-1 rounded ${colors.badge}`}>
                    {rec.estimatedImpact || 'Medium'}
                  </span>
                  {rec.explainability && !isLocked && (
                    <button
                      onClick={() => handleExplainabilityToggle(rec, isExpanded)}
                      className="text-xs text-blue-600 hover:text-blue-800 underline"
                    >
                      {isExpanded ? 'Hide' : 'Why?'}
                    </button>
                  )}
                </div>
                {!isLocked && rec.action && (
                  <a
                    href={rec.action.url || '#'}
                    onClick={() => handleActionClick(rec)}
                    className="text-xs text-blue-600 hover:text-blue-800 font-medium"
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
                  <span className="text-2xl mb-2">🔒</span>
                  <p className="text-xs text-gray-600 mb-2 text-center px-4">
                    Unlock full recommendation details
                  </p>
                  <button
                    onClick={() => handleUpgradeClick(rec)}
                    className="text-xs px-3 py-1.5 bg-gradient-to-r from-purple-500 to-indigo-500 text-white font-medium rounded hover:opacity-90 transition-opacity"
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
        <div className="mt-6 bg-blue-50 border border-blue-200 rounded-lg p-4">
          <p className="text-sm text-blue-900">
            <span className="font-semibold">💬 Next step:</span> Try the top recommendation and monitor results for 1-2 weeks to see impact.
          </p>
        </div>
      )}
    </div>
  );
};
