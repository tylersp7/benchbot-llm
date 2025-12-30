import React, { useState, useEffect, useCallback, useMemo, memo } from 'react';
import { CostDeltaBadge } from '../shared/IndustryDeltaBadge';
import { track } from '../../lib/analytics';
import type { Platform, PlatformFlag } from '../../types/platform-forecast';

interface ActionStyle {
  verb: string;
  qualifier: string;
  actionable: boolean;
}

interface PlatformRecommendation {
  name: Platform;
  score: number;
  forecast: {
    conversions: number;
    roas: number;
    spend: number;
  };
  confidence: number;
  industry_delta: string;
  reason: string;
  flags: PlatformFlag[];
  // Forecast-aware fields
  action?: 'scale' | 'maintain' | 'optimize' | 'test' | 'monitor' | 'reduce';
  actionStyle?: ActionStyle;
  forecastTrend?: 'increasing' | 'stable' | 'declining';
  trendMagnitude?: number;
}

interface PlatformRecommendationCardProps {
  /** Maximum number of platforms to display */
  maxDisplay?: number;
  /** Show explainability toggle */
  showExplainability?: boolean;
  /** Custom className */
  className?: string;
}

/**
 * PlatformRecommendationCard Component
 *
 * SMB-focused card showing top 1-3 platform recommendations with:
 * - Rank indicator
 * - Platform name with confidence badge
 * - Plain-language reason
 * - Industry delta badge
 * - "Why?" toggle for explainability
 *
 * Used in the Essentials/Simplified dashboard.
 */
export const PlatformRecommendationCard = ({
  maxDisplay = 3,
  showExplainability = true,
  className = '',
}: PlatformRecommendationCardProps) => {
  const [platforms, setPlatforms] = useState<PlatformRecommendation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedPlatform, setExpandedPlatform] = useState<string | null>(null);

  useEffect(() => {
    fetchRecommendations();
  }, []);

  const fetchRecommendations = async () => {
    try {
      setLoading(true);
      const response = await fetch('/api/forecast/recommendations');
      const data = await response.json();

      if (data.success && data.data?.platforms) {
        setPlatforms(data.data.platforms.slice(0, maxDisplay));
        track('platform_recommendation_viewed', {
          platformCount: data.data.platforms.length,
          topPlatform: data.data.platforms[0]?.name,
        });
      } else {
        setError(data.error || 'Failed to load recommendations');
      }
    } catch (err) {
      setError('Failed to load recommendations');
      console.error('[PlatformRecommendationCard] Error:', err);
    } finally {
      setLoading(false);
    }
  };

  // Memoize event handler to prevent child re-renders
  const handleWhyClick = useCallback((platform: PlatformRecommendation) => {
    setExpandedPlatform((prev) => {
      const isExpanding = prev !== platform.name;
      if (isExpanding) {
        track('platform_recommendation_why_clicked', {
          platform: platform.name,
          rank: platforms.indexOf(platform) + 1,
        });
      }
      return isExpanding ? platform.name : null;
    });
  }, [platforms]);

  const getPlatformIcon = (platform: Platform): string => {
    const icons: Record<Platform, string> = {
      google_ads: '🔍',
      meta_ads: '📱',
      linkedin_ads: '💼',
      tiktok_ads: '🎵',
      microsoft_ads: '🪟',
      amazon_ads: '📦',
      pinterest_ads: '📌',
      snapchat_ads: '👻',
      reddit_ads: '🤖',
    };
    return icons[platform] || '📊';
  };

  const getPlatformDisplayName = (platform: Platform): string => {
    const names: Record<Platform, string> = {
      google_ads: 'Google Ads',
      meta_ads: 'Meta Ads',
      linkedin_ads: 'LinkedIn',
      tiktok_ads: 'TikTok',
      microsoft_ads: 'Microsoft',
      amazon_ads: 'Amazon',
      pinterest_ads: 'Pinterest',
      snapchat_ads: 'Snapchat',
      reddit_ads: 'Reddit',
    };
    return names[platform] || platform;
  };

  const getConfidenceBadge = (confidence: number): { text: string; color: string; icon: string } => {
    if (confidence >= 0.7) {
      return { text: 'High', color: 'bg-green-100 text-green-700', icon: '✓' };
    }
    if (confidence >= 0.5) {
      return { text: 'Medium', color: 'bg-yellow-100 text-yellow-700', icon: '~' };
    }
    return { text: 'Low', color: 'bg-gray-100 text-gray-600', icon: '?' };
  };

  const getTrendIndicator = (trend?: 'increasing' | 'stable' | 'declining', magnitude?: number): { icon: string; color: string; text: string } | null => {
    if (!trend) return null;

    const absChange = Math.abs(magnitude || 0);
    const changeText = absChange > 0 ? ` ${absChange.toFixed(0)}%` : '';

    switch (trend) {
      case 'increasing':
        return { icon: '↑', color: 'text-green-600', text: `Trending up${changeText}` };
      case 'declining':
        return { icon: '↓', color: 'text-red-600', text: `Trending down${changeText}` };
      case 'stable':
        return { icon: '→', color: 'text-gray-500', text: 'Stable' };
      default:
        return null;
    }
  };

  const getActionBadge = (action?: string, actionStyle?: ActionStyle): { text: string; color: string } | null => {
    if (!action || !actionStyle) return null;

    const actionColors: Record<string, string> = {
      scale: 'bg-green-100 text-green-700 border-green-200',
      maintain: 'bg-blue-100 text-blue-700 border-blue-200',
      optimize: 'bg-yellow-100 text-yellow-700 border-yellow-200',
      test: 'bg-purple-100 text-purple-700 border-purple-200',
      monitor: 'bg-gray-100 text-gray-600 border-gray-200',
      reduce: 'bg-red-100 text-red-700 border-red-200',
    };

    const actionText = actionStyle.qualifier
      ? `${actionStyle.verb} ${actionStyle.qualifier}`
      : actionStyle.verb;

    return {
      text: actionText,
      color: actionColors[action] || 'bg-gray-100 text-gray-600 border-gray-200',
    };
  };

  const getFlagBadge = (flags: PlatformFlag[]): { text: string; color: string } | null => {
    if (flags.includes('validated')) {
      return { text: 'Validated', color: 'bg-blue-100 text-blue-700' };
    }
    if (flags.includes('industry_only')) {
      return { text: 'Industry data', color: 'bg-purple-100 text-purple-700' };
    }
    if (flags.includes('insufficient_data')) {
      return { text: 'Limited data', color: 'bg-orange-100 text-orange-700' };
    }
    return null;
  };

  if (loading) {
    return (
      <div className={`bg-white rounded-xl shadow-md p-6 ${className}`}>
        <div className="animate-pulse">
          <div className="h-6 bg-gray-200 rounded w-48 mb-4" />
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-20 bg-gray-100 rounded-lg" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className={`bg-white rounded-xl shadow-md p-6 ${className}`}>
        <div className="text-center py-4">
          <span className="text-2xl mb-2">⚠️</span>
          <p className="text-gray-600 text-sm">{error}</p>
          <button
            onClick={fetchRecommendations}
            className="mt-3 text-blue-600 hover:text-blue-700 text-sm font-medium"
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  if (platforms.length === 0) {
    return (
      <div className={`bg-white rounded-xl shadow-md p-6 ${className}`}>
        <div className="text-center py-4">
          <span className="text-2xl mb-2">🔗</span>
          <p className="text-gray-600 text-sm">
            Connect your ad platforms to see personalized recommendations.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={`bg-white rounded-xl shadow-md overflow-hidden ${className}`}>
      {/* Header */}
      <div className="px-6 py-4 border-b border-gray-100">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold text-gray-900">
            Platform Recommendations
          </h3>
          <span className="text-xs text-gray-500 bg-gray-100 px-2 py-1 rounded">
            Based on your data
          </span>
        </div>
      </div>

      {/* Platform list */}
      <div className="divide-y divide-gray-100">
        {platforms.map((platform, index) => {
          const isExpanded = expandedPlatform === platform.name;
          const confidenceBadge = getConfidenceBadge(platform.confidence);
          const flagBadge = getFlagBadge(platform.flags);
          const actionBadge = getActionBadge(platform.action, platform.actionStyle);
          const trendIndicator = getTrendIndicator(platform.forecastTrend, platform.trendMagnitude);

          return (
            <div
              key={platform.name}
              className="px-6 py-4 hover:bg-gray-50 transition-colors"
            >
              {/* Main row */}
              <div className="flex items-start gap-3">
                {/* Rank */}
                <div
                  className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center font-bold text-white ${
                    index === 0
                      ? 'bg-gradient-to-br from-yellow-400 to-orange-500'
                      : index === 1
                      ? 'bg-gradient-to-br from-gray-300 to-gray-400'
                      : 'bg-gradient-to-br from-orange-300 to-orange-400'
                  }`}
                >
                  {index + 1}
                </div>

                {/* Platform info */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-lg">{getPlatformIcon(platform.name)}</span>
                    <span className="font-medium text-gray-900">
                      {getPlatformDisplayName(platform.name)}
                    </span>
                    {/* Action badge - confidence-gated recommendation */}
                    {actionBadge && (
                      <span
                        className={`text-xs px-2 py-0.5 rounded-full border font-medium ${actionBadge.color}`}
                      >
                        {actionBadge.text}
                      </span>
                    )}
                    {/* Trend indicator */}
                    {trendIndicator && (
                      <span className={`text-xs font-medium ${trendIndicator.color}`} title={trendIndicator.text}>
                        {trendIndicator.icon}
                      </span>
                    )}
                    <CostDeltaBadge delta={platform.industry_delta} size="sm" />
                    {flagBadge && (
                      <span
                        className={`text-xs px-1.5 py-0.5 rounded ${flagBadge.color}`}
                      >
                        {flagBadge.text}
                      </span>
                    )}
                  </div>

                  {/* Reason */}
                  <p className="text-sm text-gray-600 mt-1 line-clamp-2">
                    {platform.reason}
                  </p>

                  {/* Forecast summary with trend (if has data) */}
                  {platform.forecast.conversions > 0 && (
                    <div className="flex items-center gap-4 mt-2 text-xs text-gray-500 flex-wrap">
                      <span>
                        Est. conversions: <strong>{platform.forecast.conversions.toFixed(0)}</strong>
                      </span>
                      {platform.forecast.roas > 0 && (
                        <span>
                          Est. ROAS: <strong>{platform.forecast.roas.toFixed(2)}x</strong>
                        </span>
                      )}
                      {trendIndicator && (
                        <span className={trendIndicator.color}>
                          {trendIndicator.text}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Confidence indicator for low-confidence platforms */}
                  {platform.confidence < 0.5 && (
                    <div className="mt-2 flex items-center gap-1.5 text-xs text-gray-500">
                      <span className={`px-1.5 py-0.5 rounded ${confidenceBadge.color}`}>
                        {confidenceBadge.icon} {confidenceBadge.text} confidence
                      </span>
                      <span>- More data will improve accuracy</span>
                    </div>
                  )}
                </div>

                {/* Why button */}
                {showExplainability && (
                  <button
                    onClick={() => handleWhyClick(platform)}
                    className="flex-shrink-0 text-blue-600 hover:text-blue-700 text-sm font-medium"
                  >
                    {isExpanded ? 'Less' : 'Why?'}
                  </button>
                )}
              </div>

              {/* Expanded explainability */}
              {isExpanded && (
                <div className="mt-3 ml-0 sm:ml-11 p-3 bg-blue-50 rounded-lg text-sm">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 text-gray-700">
                    <div>
                      <span className="text-gray-500">Score:</span>{' '}
                      <strong>{(platform.score * 100).toFixed(0)}/100</strong>
                    </div>
                    <div>
                      <span className="text-gray-500">Confidence:</span>{' '}
                      <span className={`px-1.5 py-0.5 rounded ${confidenceBadge.color}`}>
                        <strong>{(platform.confidence * 100).toFixed(0)}%</strong> ({confidenceBadge.text})
                      </span>
                    </div>
                    <div>
                      <span className="text-gray-500">vs Industry:</span>{' '}
                      <strong>{platform.industry_delta}</strong>
                    </div>
                    <div>
                      <span className="text-gray-500">Forecast trend:</span>{' '}
                      {trendIndicator ? (
                        <span className={trendIndicator.color}>
                          <strong>{trendIndicator.icon} {trendIndicator.text}</strong>
                        </span>
                      ) : (
                        <span className="text-gray-400">N/A</span>
                      )}
                    </div>
                    <div>
                      <span className="text-gray-500">Recommended action:</span>{' '}
                      {actionBadge ? (
                        <span className={`px-1.5 py-0.5 rounded ${actionBadge.color.split(' ').slice(0, 2).join(' ')}`}>
                          <strong>{actionBadge.text}</strong>
                        </span>
                      ) : (
                        <span className="text-gray-400">N/A</span>
                      )}
                    </div>
                    <div>
                      <span className="text-gray-500">Data quality:</span>{' '}
                      <strong>
                        {platform.flags.includes('validated')
                          ? 'Full data'
                          : platform.flags.includes('industry_only')
                          ? 'Partial'
                          : 'Limited'}
                      </strong>
                    </div>
                  </div>
                  <p className="mt-2 text-gray-600 text-xs">
                    {platform.confidence >= 0.7
                      ? 'High confidence recommendation based on sufficient historical data.'
                      : platform.confidence >= 0.5
                      ? 'Moderate confidence - consider testing before major budget changes.'
                      : 'Low confidence due to limited data. Continue collecting data before acting.'}
                    {platform.forecastTrend === 'declining' && platform.confidence >= 0.5 && (
                      ' Forecast shows declining trend - optimization recommended over scaling.'
                    )}
                    {platform.forecastTrend === 'increasing' && platform.confidence >= 0.7 && (
                      ' Forecast shows positive trend - scaling opportunity detected.'
                    )}
                  </p>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Footer */}
      <div className="px-6 py-3 bg-gray-50 border-t border-gray-100">
        <p className="text-xs text-gray-500 text-center">
          Rankings updated based on the last 30 days of performance data
        </p>
      </div>
    </div>
  );
};

export default PlatformRecommendationCard;
