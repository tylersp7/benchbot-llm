import React, { useState, useEffect } from 'react';
import type { SimplifiedRecommendation } from '../../types/simplified-dashboard';
import { track } from '../../lib/analytics';

interface RecommendationsProps {
  data: SimplifiedRecommendation[];
  /** Show as cards or list */
  layout?: 'cards' | 'list';
  /** Current industry for filtering recommendations */
  industry?: string;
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
 */
export const Recommendations = ({ data, layout = 'cards', industry }: RecommendationsProps) => {
  const [expandedId, setExpandedId] = useState<number | null>(null);

  // Track recommendations viewed on mount
  useEffect(() => {
    if (data && data.length > 0) {
      track("recommendation_viewed", {
        count: data.length,
        layout,
        industry: industry ?? 'all',
      });
    }
  }, [data, layout, industry]);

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
    track("recommendation_clicked", {
      recommendationId: rec.id,
      title: rec.title,
      category: rec.category ?? 'general',
      actionLabel: rec.action?.label,
    });
  };

  // Filter and sort recommendations
  const processedData = React.useMemo(() => {
    let filtered = [...data];

    // Filter by industry if specified
    if (industry) {
      filtered = filtered.filter(
        rec => !rec.industries || rec.industries.length === 0 || rec.industries.includes(industry)
      );
    }

    // Sort by priority (lower number = higher priority)
    filtered.sort((a, b) => (a.priority ?? 99) - (b.priority ?? 99));

    return filtered;
  }, [data, industry]);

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

        <div className="space-y-4">
          {processedData.map((rec, index) => {
            const level = getImpactLevel(rec.estimatedImpact);
            const colors = impactColors[level];
            const isExpanded = expandedId === rec.id;

            return (
              <div
                key={rec.id || index}
                className={`${colors.bg} border-l-4 ${colors.border} pl-4 py-3 rounded`}
              >
                <div className="flex items-start gap-3">
                  <div className="flex-shrink-0 w-8 h-8 rounded-full bg-white border border-gray-200 flex items-center justify-center text-sm font-bold text-gray-600">
                    {rec.category ? categoryIcons[rec.category] || (index + 1) : index + 1}
                  </div>
                  <div className="flex-grow">
                    <h3 className="font-semibold text-gray-900">{rec.title}</h3>
                    <p className="text-sm text-gray-700 mt-1">{rec.reason}</p>
                    <div className="mt-2 flex items-center gap-3">
                      <span className={`text-xs font-semibold px-2 py-1 rounded ${colors.badge}`}>
                        Impact: {rec.estimatedImpact || 'TBD'}
                      </span>
                      {rec.explainability && (
                        <button
                          onClick={() => handleExplainabilityToggle(rec, isExpanded)}
                          className="text-xs text-blue-600 hover:text-blue-800 underline"
                        >
                          {isExpanded ? 'Hide details' : 'Why?'}
                        </button>
                      )}
                    </div>
                    {rec.explainability && (
                      <ExplainabilityPanel
                        explainability={rec.explainability}
                        isOpen={isExpanded}
                        onClose={() => setExpandedId(null)}
                      />
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // Card layout (default)
  return (
    <div className="bg-white p-4 sm:p-6 rounded-lg shadow">
      <h2 className="text-lg sm:text-xl font-semibold text-gray-800 mb-2">Recommendations</h2>
      <p className="text-sm text-gray-600 mb-6">Actions that could improve your results</p>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {processedData.map((rec, index) => {
          const level = getImpactLevel(rec.estimatedImpact);
          const colors = impactColors[level];
          const isExpanded = expandedId === rec.id;

          return (
            <div
              key={rec.id || index}
              className={`${colors.bg} border-2 ${colors.border} rounded-lg p-4 hover:shadow-md transition-shadow`}
            >
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-start gap-2">
                  {rec.category && (
                    <span className="flex-shrink-0 w-6 h-6 rounded bg-white border border-gray-200 flex items-center justify-center text-xs font-bold text-gray-600">
                      {categoryIcons[rec.category] || '#'}
                    </span>
                  )}
                  <h3 className="font-bold text-gray-900 text-sm">{rec.title}</h3>
                </div>
                {rec.priority && rec.priority <= 2 && (
                  <span className="text-xs bg-purple-100 text-purple-800 px-2 py-0.5 rounded font-medium">
                    Priority
                  </span>
                )}
              </div>

              <p className="text-sm text-gray-700 leading-relaxed mb-3">
                {rec.reason}
              </p>

              <div className="flex items-center justify-between pt-3 border-t border-gray-200">
                <div className="flex items-center gap-3">
                  <span className={`text-xs font-bold px-2 py-1 rounded ${colors.badge}`}>
                    {rec.estimatedImpact || 'Medium'}
                  </span>
                  {rec.explainability && (
                    <button
                      onClick={() => handleExplainabilityToggle(rec, isExpanded)}
                      className="text-xs text-blue-600 hover:text-blue-800 underline"
                    >
                      {isExpanded ? 'Hide' : 'Why?'}
                    </button>
                  )}
                </div>
                {rec.action && (
                  <a
                    href={rec.action.url || '#'}
                    onClick={() => handleActionClick(rec)}
                    className="text-xs text-blue-600 hover:text-blue-800 font-medium"
                  >
                    {rec.action.label} &#8594;
                  </a>
                )}
              </div>

              {rec.explainability && (
                <ExplainabilityPanel
                  explainability={rec.explainability}
                  isOpen={isExpanded}
                  onClose={() => setExpandedId(null)}
                />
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
