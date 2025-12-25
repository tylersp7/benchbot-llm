import React, { useState, useEffect, useMemo } from 'react';
import { CostDeltaBadge } from '../shared/IndustryDeltaBadge';
import { track } from '../../lib/analytics';
import type { Platform, PlatformFlag } from '../../types/platform-forecast';

interface PlatformData {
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
}

type SortKey = 'rank' | 'score' | 'roas' | 'conversions' | 'confidence' | 'spend';
type SortDirection = 'asc' | 'desc';

interface PlatformComparisonTableProps {
  /** Show raw forecast values */
  showRawForecasts?: boolean;
  /** Enable CSV export */
  enableExport?: boolean;
  /** Custom className */
  className?: string;
}

/**
 * PlatformComparisonTable Component
 *
 * Enterprise comparison table with full metrics for Pro users:
 * - Sortable columns
 * - Confidence bars
 * - Justification notes
 * - CSV export option
 *
 * Used in the Pro dashboard and ReportBuilder.
 */
export const PlatformComparisonTable = ({
  showRawForecasts = true,
  enableExport = true,
  className = '',
}: PlatformComparisonTableProps) => {
  const [platforms, setPlatforms] = useState<PlatformData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<SortKey>('rank');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
  const [methodology, setMethodology] = useState<string>('');
  const [generatedAt, setGeneratedAt] = useState<string>('');

  useEffect(() => {
    fetchRecommendations();
  }, []);

  const fetchRecommendations = async () => {
    try {
      setLoading(true);
      const response = await fetch('/api/forecast/recommendations?force_refresh=false');
      const data = await response.json();

      if (data.success && data.data?.platforms) {
        setPlatforms(data.data.platforms);
        setMethodology(data.data.methodology);
        setGeneratedAt(data.data.generated_at);
        track('platform_comparison_viewed', {
          platformCount: data.data.platforms.length,
          cached: data.cached,
        });
      } else {
        setError(data.error || 'Failed to load comparison data');
      }
    } catch (err) {
      setError('Failed to load comparison data');
      console.error('[PlatformComparisonTable] Error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSort = (key: SortKey) => {
    track('platform_comparison_sorted', { sortKey: key, direction: sortDirection });

    if (sortKey === key) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortKey(key);
      setSortDirection(key === 'rank' ? 'asc' : 'desc');
    }
  };

  const sortedPlatforms = useMemo(() => {
    const sorted = [...platforms];
    sorted.sort((a, b) => {
      let aValue: number;
      let bValue: number;

      switch (sortKey) {
        case 'rank':
          aValue = platforms.indexOf(a);
          bValue = platforms.indexOf(b);
          break;
        case 'score':
          aValue = a.score;
          bValue = b.score;
          break;
        case 'roas':
          aValue = a.forecast.roas;
          bValue = b.forecast.roas;
          break;
        case 'conversions':
          aValue = a.forecast.conversions;
          bValue = b.forecast.conversions;
          break;
        case 'confidence':
          aValue = a.confidence;
          bValue = b.confidence;
          break;
        case 'spend':
          aValue = a.forecast.spend;
          bValue = b.forecast.spend;
          break;
        default:
          return 0;
      }

      const diff = aValue - bValue;
      return sortDirection === 'asc' ? diff : -diff;
    });

    return sorted;
  }, [platforms, sortKey, sortDirection]);

  const handleExport = () => {
    track('platform_comparison_exported', { format: 'csv' });

    const headers = ['Rank', 'Platform', 'Score', 'ROAS', 'Conversions', 'Spend', 'Confidence', 'Industry Delta', 'Status', 'Reason'];
    const rows = sortedPlatforms.map((p, i) => [
      i + 1,
      getPlatformDisplayName(p.name),
      p.score.toFixed(3),
      p.forecast.roas.toFixed(2),
      p.forecast.conversions.toFixed(0),
      p.forecast.spend.toFixed(0),
      (p.confidence * 100).toFixed(0) + '%',
      p.industry_delta,
      p.flags.join(', '),
      `"${p.reason.replace(/"/g, '""')}"`,
    ]);

    const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `platform-comparison-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const getPlatformDisplayName = (platform: Platform): string => {
    const names: Record<Platform, string> = {
      google_ads: 'Google Ads',
      meta_ads: 'Meta Ads',
      linkedin_ads: 'LinkedIn Ads',
      tiktok_ads: 'TikTok Ads',
      microsoft_ads: 'Microsoft Ads',
      amazon_ads: 'Amazon Ads',
      pinterest_ads: 'Pinterest Ads',
      snapchat_ads: 'Snapchat Ads',
      reddit_ads: 'Reddit Ads',
    };
    return names[platform] || platform;
  };

  const getStatusBadge = (flags: PlatformFlag[]): { text: string; color: string } => {
    if (flags.includes('validated')) {
      return { text: 'Validated', color: 'bg-green-100 text-green-700' };
    }
    if (flags.includes('industry_only')) {
      return { text: 'Industry Only', color: 'bg-yellow-100 text-yellow-700' };
    }
    return { text: 'Limited', color: 'bg-red-100 text-red-700' };
  };

  const SortIcon = ({ active, direction }: { active: boolean; direction: SortDirection }) => (
    <span className={`ml-1 ${active ? 'text-blue-600' : 'text-gray-400'}`}>
      {active && direction === 'desc' ? '↓' : active && direction === 'asc' ? '↑' : '↕'}
    </span>
  );

  const SortableHeader = ({ label, sortKeyName }: { label: string; sortKeyName: SortKey }) => (
    <th
      className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100 select-none"
      onClick={() => handleSort(sortKeyName)}
    >
      <span className="flex items-center">
        {label}
        <SortIcon active={sortKey === sortKeyName} direction={sortDirection} />
      </span>
    </th>
  );

  if (loading) {
    return (
      <div className={`bg-white rounded-xl shadow-md p-6 ${className}`}>
        <div className="animate-pulse">
          <div className="h-6 bg-gray-200 rounded w-48 mb-4" />
          <div className="h-64 bg-gray-100 rounded" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className={`bg-white rounded-xl shadow-md p-6 ${className}`}>
        <div className="text-center py-8">
          <span className="text-3xl mb-3 block">⚠️</span>
          <p className="text-gray-600">{error}</p>
          <button
            onClick={fetchRecommendations}
            className="mt-4 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (platforms.length === 0) {
    return (
      <div className={`bg-white rounded-xl shadow-md p-6 ${className}`}>
        <div className="text-center py-8">
          <span className="text-3xl mb-3 block">📊</span>
          <p className="text-gray-600">No platform data available.</p>
          <p className="text-sm text-gray-500 mt-2">Connect ad platforms to see comparisons.</p>
        </div>
      </div>
    );
  }

  return (
    <div className={`bg-white rounded-xl shadow-md overflow-hidden ${className}`}>
      {/* Header */}
      <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold text-gray-900">Platform Comparison</h3>
          <p className="text-xs text-gray-500 mt-1">
            Methodology: {methodology} | Generated: {new Date(generatedAt).toLocaleString()}
          </p>
        </div>
        {enableExport && (
          <button
            onClick={handleExport}
            className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 flex items-center gap-1"
          >
            <span>📥</span> Export CSV
          </button>
        )}
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <SortableHeader label="Rank" sortKeyName="rank" />
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Platform
              </th>
              <SortableHeader label="Score" sortKeyName="score" />
              {showRawForecasts && (
                <>
                  <SortableHeader label="ROAS" sortKeyName="roas" />
                  <SortableHeader label="Conversions" sortKeyName="conversions" />
                  <SortableHeader label="Spend" sortKeyName="spend" />
                </>
              )}
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                vs Industry
              </th>
              <SortableHeader label="Confidence" sortKeyName="confidence" />
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Status
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Notes
              </th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {sortedPlatforms.map((platform, index) => {
              const originalRank = platforms.indexOf(platform) + 1;
              const statusBadge = getStatusBadge(platform.flags);

              return (
                <tr
                  key={platform.name}
                  className={`hover:bg-gray-50 ${index === 0 && sortKey === 'rank' ? 'bg-green-50' : ''}`}
                >
                  {/* Rank */}
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span
                      className={`inline-flex items-center justify-center w-7 h-7 rounded-full text-sm font-bold ${
                        originalRank === 1
                          ? 'bg-yellow-100 text-yellow-700'
                          : originalRank === 2
                          ? 'bg-gray-100 text-gray-700'
                          : originalRank === 3
                          ? 'bg-orange-100 text-orange-700'
                          : 'bg-gray-50 text-gray-500'
                      }`}
                    >
                      {originalRank}
                    </span>
                  </td>

                  {/* Platform */}
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span className="font-medium text-gray-900">
                      {getPlatformDisplayName(platform.name)}
                    </span>
                  </td>

                  {/* Score */}
                  <td className="px-4 py-3 whitespace-nowrap">
                    <div className="flex items-center gap-2">
                      <div className="w-16 h-2 bg-gray-200 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-blue-500 rounded-full"
                          style={{ width: `${platform.score * 100}%` }}
                        />
                      </div>
                      <span className="text-sm text-gray-700">
                        {(platform.score * 100).toFixed(0)}
                      </span>
                    </div>
                  </td>

                  {/* Raw forecasts */}
                  {showRawForecasts && (
                    <>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700">
                        {platform.forecast.roas > 0 ? `${platform.forecast.roas.toFixed(2)}x` : '-'}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700">
                        {platform.forecast.conversions > 0
                          ? platform.forecast.conversions.toFixed(0)
                          : '-'}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700">
                        {platform.forecast.spend > 0
                          ? `$${platform.forecast.spend.toFixed(0)}`
                          : '-'}
                      </td>
                    </>
                  )}

                  {/* Industry delta */}
                  <td className="px-4 py-3 whitespace-nowrap">
                    <CostDeltaBadge delta={platform.industry_delta} size="sm" />
                  </td>

                  {/* Confidence */}
                  <td className="px-4 py-3 whitespace-nowrap">
                    <div className="flex items-center gap-2">
                      <div className="w-12 h-2 bg-gray-200 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            platform.confidence >= 0.7
                              ? 'bg-green-500'
                              : platform.confidence >= 0.5
                              ? 'bg-yellow-500'
                              : 'bg-red-400'
                          }`}
                          style={{ width: `${platform.confidence * 100}%` }}
                        />
                      </div>
                      <span className="text-xs text-gray-500">
                        {(platform.confidence * 100).toFixed(0)}%
                      </span>
                    </div>
                  </td>

                  {/* Status */}
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span
                      className={`text-xs px-2 py-1 rounded-full ${statusBadge.color}`}
                    >
                      {statusBadge.text}
                    </span>
                  </td>

                  {/* Notes */}
                  <td className="px-4 py-3 text-sm text-gray-600 max-w-xs">
                    <p className="line-clamp-2" title={platform.reason}>
                      {platform.reason}
                    </p>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Footer */}
      <div className="px-6 py-3 bg-gray-50 border-t border-gray-200 text-xs text-gray-500">
        <p>
          Scores based on weighted performance formula: (conversions per $1000 × industry multiplier) × confidence.
          Rankings reflect 30-day rolling averages.
        </p>
      </div>
    </div>
  );
};

export default PlatformComparisonTable;
