import React from 'react';
import { SimpleNarrative } from './SimpleNarrative';
import type { SimplifiedRecommendation } from '../../types/simplified-dashboard';

interface RecommendationsProps {
  data: SimplifiedRecommendation[];
  /** Show as cards or list */
  layout?: 'cards' | 'list';
}

/**
 * Recommendations Component
 * 
 * Displays AI-generated, action-oriented recommendations in plain language.
 * Implements spec requirement: "Shown as cards: 'Increase Meta budget by 10 percent in these ZIP codes'"
 * Each card shows estimated impact and explanation.
 */
export const Recommendations = ({ data, layout = 'cards' }: RecommendationsProps) => {
  if (!data || data.length === 0) {
    return (
      <div className="bg-white p-6 rounded-lg shadow">
        <h2 className="text-xl font-semibold text-gray-800 mb-4">💡 Recommendations</h2>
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
      <div className="bg-white p-6 rounded-lg shadow">
        <h2 className="text-xl font-semibold text-gray-800 mb-4">💡 Your Action Plan</h2>
        <p className="text-sm text-gray-600 mb-6">Suggested improvements based on your current performance</p>
        
        <div className="space-y-4">
          {data.map((rec, index) => {
            const level = getImpactLevel(rec.estimatedImpact);
            const colors = impactColors[level];
            
            return (
              <div
                key={rec.id || index}
                className={`${colors.bg} border-l-4 ${colors.border} pl-4 py-3 rounded`}
              >
                <div className="flex items-start gap-3">
                  <span className="text-2xl flex-shrink-0">{colors.emoji}</span>
                  <div className="flex-grow">
                    <h3 className="font-semibold text-gray-900">{rec.title}</h3>
                    <p className="text-sm text-gray-700 mt-1">{rec.reason}</p>
                    <div className="mt-2">
                      <span className={`text-xs font-semibold px-2 py-1 rounded ${colors.badge}`}>
                        Impact: {rec.estimatedImpact || 'TBD'}
                      </span>
                    </div>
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
    <div className="bg-white p-6 rounded-lg shadow">
      <h2 className="text-xl font-semibold text-gray-800 mb-2">💡 Recommendations</h2>
      <p className="text-sm text-gray-600 mb-6">Actions that could improve your results</p>
      
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {data.map((rec, index) => {
          const level = getImpactLevel(rec.estimatedImpact);
          const colors = impactColors[level];
          
          return (
            <div
              key={rec.id || index}
              className={`${colors.bg} border-2 ${colors.border} rounded-lg p-4 hover:shadow-md transition-shadow`}
            >
              <div className="flex items-start justify-between mb-3">
                <h3 className="font-bold text-gray-900 text-sm pr-2">{rec.title}</h3>
                <span className="text-2xl flex-shrink-0">{colors.emoji}</span>
              </div>

              <p className="text-sm text-gray-700 leading-relaxed mb-3">
                {rec.reason}
              </p>

              <div className="flex items-center justify-between pt-3 border-t border-gray-200">
                <span className="text-xs font-semibold text-gray-600">Estimated Impact</span>
                <span className={`text-xs font-bold px-2 py-1 rounded ${colors.badge}`}>
                  {rec.estimatedImpact || 'Medium'}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {data.length > 0 && (
        <div className="mt-6 bg-blue-50 border border-blue-200 rounded-lg p-4">
          <p className="text-sm text-blue-900">
            <span className="font-semibold">💬 Next step:</span> Try the top recommendation and monitor results for 1-2 weeks to see impact.
          </p>
        </div>
      )}
    </div>
  );
};
