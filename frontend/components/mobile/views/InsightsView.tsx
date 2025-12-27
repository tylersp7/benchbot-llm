/**
 * Insights View (Mobile)
 *
 * Tab view for recommendations, predictive insights, and geo insights.
 * Uses collapsible sections for organization.
 */

import React, { useState, useEffect } from 'react';
import { MobileWidgetCard } from '../MobileWidgetCard';
import { CollapsibleSection } from '../CollapsibleSection';
import type { SimplifiedDashboardData, Recommendation } from '../../../types/simplified-dashboard';

interface InsightsViewProps {
  data: SimplifiedDashboardData | null;
  isLoading: boolean;
}

/**
 * Recommendation priority badge
 */
const PriorityBadge: React.FC<{ priority: 'high' | 'medium' | 'low' }> = ({ priority }) => {
  const colors = {
    high: 'bg-red-100 text-red-700',
    medium: 'bg-amber-100 text-amber-700',
    low: 'bg-green-100 text-green-700',
  };

  return (
    <span className={`inline-flex items-center px-2 py-0.5 text-xs font-medium rounded-full ${colors[priority]}`}>
      {priority}
    </span>
  );
};

/**
 * Recommendation card
 */
const RecommendationCard: React.FC<{ recommendation: Recommendation }> = ({ recommendation }) => {
  const [isExpanded, setIsExpanded] = useState(false);

  return (
    <div className="bg-white rounded-xl border border-gray-100 p-4 shadow-sm">
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full text-left"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <PriorityBadge priority={recommendation.priority} />
              {recommendation.platform && (
                <span className="text-xs text-gray-500">{recommendation.platform}</span>
              )}
            </div>
            <h3 className="font-medium text-gray-900 text-sm">{recommendation.title}</h3>
          </div>
          <svg
            className={`w-5 h-5 text-gray-400 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
          </svg>
        </div>
      </button>

      {isExpanded && (
        <div className="mt-3 pt-3 border-t border-gray-100">
          <p className="text-sm text-gray-600 mb-3">{recommendation.description}</p>
          {recommendation.impact && (
            <p className="text-xs text-green-700 font-medium">
              Expected impact: {recommendation.impact}
            </p>
          )}
          {recommendation.steps && recommendation.steps.length > 0 && (
            <div className="mt-3">
              <p className="text-xs font-medium text-gray-700 mb-2">Steps:</p>
              <ol className="text-sm text-gray-600 space-y-1">
                {recommendation.steps.map((step, idx) => (
                  <li key={idx} className="flex gap-2">
                    <span className="text-primary-brand font-medium">{idx + 1}.</span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

/**
 * Insight card for geo/predictive insights
 */
interface Insight {
  id: string;
  title: string;
  description: string;
  type: 'geo' | 'predictive' | 'trend';
  confidence?: number;
  region?: string;
}

const InsightCard: React.FC<{ insight: Insight }> = ({ insight }) => {
  const icons = {
    geo: '🌍',
    predictive: '🔮',
    trend: '📈',
  };

  return (
    <div className="bg-white rounded-xl border border-gray-100 p-4 shadow-sm">
      <div className="flex items-start gap-3">
        <span className="text-xl">{icons[insight.type]}</span>
        <div className="flex-1 min-w-0">
          <h3 className="font-medium text-gray-900 text-sm mb-1">{insight.title}</h3>
          <p className="text-sm text-gray-600">{insight.description}</p>
          {insight.confidence !== undefined && (
            <div className="mt-2 flex items-center gap-2">
              <span className="text-xs text-gray-500">Confidence:</span>
              <div className="flex-1 h-1.5 bg-gray-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-primary-brand rounded-full"
                  style={{ width: `${insight.confidence}%` }}
                />
              </div>
              <span className="text-xs font-medium text-gray-600">{insight.confidence}%</span>
            </div>
          )}
          {insight.region && (
            <p className="text-xs text-gray-500 mt-2">Region: {insight.region}</p>
          )}
        </div>
      </div>
    </div>
  );
};

/**
 * Empty state
 */
const EmptyState: React.FC<{ message: string }> = ({ message }) => (
  <div className="text-center py-8 px-4">
    <div className="w-12 h-12 mx-auto mb-3 rounded-full bg-gray-100 flex items-center justify-center">
      <svg className="w-6 h-6 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z" />
      </svg>
    </div>
    <p className="text-sm text-gray-500">{message}</p>
  </div>
);

/**
 * Insights View Component
 */
export const InsightsView: React.FC<InsightsViewProps> = ({ data, isLoading }) => {
  const [geoInsights, setGeoInsights] = useState<Insight[]>([]);
  const [predictiveInsights, setPredictiveInsights] = useState<Insight[]>([]);
  const [insightsLoading, setInsightsLoading] = useState(true);

  useEffect(() => {
    const fetchInsights = async () => {
      try {
        const [geoRes, predictiveRes] = await Promise.all([
          fetch('/api/dashboard/geo-insights').catch(() => null),
          fetch('/api/dashboard/predictive-insights').catch(() => null),
        ]);

        if (geoRes?.ok) {
          const geoData = await geoRes.json();
          setGeoInsights(
            (geoData.insights || []).slice(0, 3).map((i: any, idx: number) => ({
              id: `geo-${idx}`,
              title: i.title || i.region,
              description: i.description || i.insight,
              type: 'geo' as const,
              region: i.region,
            }))
          );
        }

        if (predictiveRes?.ok) {
          const predictiveData = await predictiveRes.json();
          setPredictiveInsights(
            (predictiveData.predictions || []).slice(0, 3).map((p: any, idx: number) => ({
              id: `pred-${idx}`,
              title: p.title || p.metric,
              description: p.description || p.prediction,
              type: 'predictive' as const,
              confidence: p.confidence,
            }))
          );
        }
      } catch (err) {
        console.error('Failed to fetch insights:', err);
      } finally {
        setInsightsLoading(false);
      }
    };

    fetchInsights();
  }, []);

  if (isLoading) {
    return (
      <div className="space-y-4">
        {[1, 2, 3].map((i) => (
          <MobileWidgetCard key={i} title="" isLoading>
            <div />
          </MobileWidgetCard>
        ))}
      </div>
    );
  }

  const recommendations = data?.recommendations || [];

  return (
    <div className="space-y-6">
      {/* Recommendations */}
      <CollapsibleSection
        title="Recommendations"
        itemCount={recommendations.length}
        defaultExpanded={true}
      >
        {recommendations.length > 0 ? (
          <div className="space-y-3">
            {recommendations.slice(0, 5).map((rec, idx) => (
              <RecommendationCard key={idx} recommendation={rec} />
            ))}
          </div>
        ) : (
          <EmptyState message="No recommendations yet. Connect more data sources to unlock insights." />
        )}
      </CollapsibleSection>

      {/* Predictive Insights */}
      <CollapsibleSection
        title="Predictive Insights"
        itemCount={predictiveInsights.length}
        defaultExpanded={predictiveInsights.length > 0}
      >
        {insightsLoading ? (
          <div className="animate-pulse space-y-3">
            <div className="h-20 bg-gray-100 rounded-xl" />
            <div className="h-20 bg-gray-100 rounded-xl" />
          </div>
        ) : predictiveInsights.length > 0 ? (
          <div className="space-y-3">
            {predictiveInsights.map((insight) => (
              <InsightCard key={insight.id} insight={insight} />
            ))}
          </div>
        ) : (
          <EmptyState message="Predictive insights will appear once we have more historical data." />
        )}
      </CollapsibleSection>

      {/* Geo Insights */}
      <CollapsibleSection
        title="Regional Insights"
        itemCount={geoInsights.length}
        defaultExpanded={geoInsights.length > 0}
      >
        {insightsLoading ? (
          <div className="animate-pulse space-y-3">
            <div className="h-20 bg-gray-100 rounded-xl" />
          </div>
        ) : geoInsights.length > 0 ? (
          <div className="space-y-3">
            {geoInsights.map((insight) => (
              <InsightCard key={insight.id} insight={insight} />
            ))}
          </div>
        ) : (
          <EmptyState message="Geographic insights will appear when regional data is available." />
        )}
      </CollapsibleSection>
    </div>
  );
};

export default InsightsView;
