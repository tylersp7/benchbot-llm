/**
 * Multi-Client Comparison Component
 *
 * Side-by-side benchmark view for comparing metrics across multiple accounts.
 */

import React, { useState, useEffect, useMemo } from 'react';

interface AccountMetrics {
  account_id: number;
  account_name: string;
  platform: string;
  metrics: Record<string, number>;
  trend: Record<string, number>;
}

interface ComparisonConfig {
  id: string;
  name: string;
  account_ids: number[];
  metrics: string[];
  date_range_preset: string;
  chart_type: string;
  normalize_data: boolean;
  is_default?: boolean;
}

interface ComparisonData {
  config: ComparisonConfig | null;
  accounts: AccountMetrics[];
  dateRange: { start: string; end: string };
}

interface Account {
  id: number;
  platform: string;
  external_account_id: string;
  account_name: string | null;
}

const METRIC_LABELS: Record<string, { label: string; format: (v: number) => string }> = {
  spend: { label: 'Ad Spend', format: (v) => `$${v.toLocaleString('en-US', { maximumFractionDigits: 0 })}` },
  leads: { label: 'Leads', format: (v) => v.toLocaleString() },
  cost_per_lead: { label: 'Cost/Lead', format: (v) => `$${v.toFixed(2)}` },
  roas: { label: 'ROAS', format: (v) => `${v.toFixed(2)}x` },
  clicks: { label: 'Clicks', format: (v) => v.toLocaleString() },
  impressions: { label: 'Impressions', format: (v) => v.toLocaleString() },
  revenue: { label: 'Revenue', format: (v) => `$${v.toLocaleString('en-US', { maximumFractionDigits: 0 })}` },
};

const PLATFORM_COLORS: Record<string, string> = {
  google_ads: '#4285F4',
  facebook: '#1877F2',
  meta: '#1877F2',
  linkedin: '#0A66C2',
  tiktok: '#000000',
  shopify: '#96BF48',
  default: '#6366F1',
};

export interface MultiClientComparisonProps {
  className?: string;
}

export const MultiClientComparison: React.FC<MultiClientComparisonProps> = ({
  className = '',
}) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [configs, setConfigs] = useState<ComparisonConfig[]>([]);
  const [selectedConfig, setSelectedConfig] = useState<string | null>(null);
  const [comparisonData, setComparisonData] = useState<ComparisonData | null>(null);

  // Quick compare mode
  const [quickCompareIds, setQuickCompareIds] = useState<number[]>([]);
  const [dateRange, setDateRange] = useState('7d');

  // Load initial data
  useEffect(() => {
    fetchInitialData();
  }, []);

  // Fetch comparison data when config selected
  useEffect(() => {
    if (selectedConfig) {
      fetchComparisonData(selectedConfig);
    }
  }, [selectedConfig]);

  const fetchInitialData = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/comparisons');
      const data = await response.json();

      if (!response.ok) throw new Error(data.error);

      setAccounts(data.accounts || []);
      setConfigs(data.configs || []);

      // Auto-select default config if exists
      const defaultConfig = data.configs?.find((c: ComparisonConfig) => c.is_default);
      if (defaultConfig) {
        setSelectedConfig(defaultConfig.id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  const fetchComparisonData = async (configId: string) => {
    setLoading(true);
    try {
      const response = await fetch(`/api/comparisons?configId=${configId}&includeData=true`);
      const data = await response.json();

      if (!response.ok) throw new Error(data.error);

      setComparisonData(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load comparison');
    } finally {
      setLoading(false);
    }
  };

  const runQuickCompare = async () => {
    if (quickCompareIds.length < 2) {
      setError('Select at least 2 accounts to compare');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      // Create temporary comparison
      const response = await fetch('/api/comparisons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Quick Compare',
          account_ids: quickCompareIds,
          date_range_preset: dateRange,
        }),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error);

      // Fetch comparison data
      await fetchComparisonData(data.config.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create comparison');
    } finally {
      setLoading(false);
    }
  };

  const toggleAccountSelection = (id: number) => {
    setQuickCompareIds(prev =>
      prev.includes(id)
        ? prev.filter(a => a !== id)
        : [...prev, id].slice(0, 10) // Max 10
    );
  };

  // Calculate max values for bar chart scaling
  const maxValues = useMemo(() => {
    if (!comparisonData?.accounts) return {};
    const maxes: Record<string, number> = {};
    const metrics = comparisonData.config?.metrics || ['spend', 'leads', 'cost_per_lead', 'roas'];

    metrics.forEach(metric => {
      maxes[metric] = Math.max(
        ...comparisonData.accounts.map(a => a.metrics[metric] || 0),
        1 // Prevent division by zero
      );
    });

    return maxes;
  }, [comparisonData]);

  if (loading && !comparisonData) {
    return (
      <div className={`bg-white rounded-lg border border-gray-200 p-8 ${className}`}>
        <div className="flex items-center justify-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600" />
        </div>
      </div>
    );
  }

  return (
    <div className={`bg-white rounded-lg border border-gray-200 ${className}`}>
      {/* Header */}
      <div className="px-4 py-3 border-b border-gray-200 flex items-center justify-between">
        <h2 className="text-lg font-medium text-gray-900">Multi-Client Comparison</h2>

        {configs.length > 0 && (
          <select
            value={selectedConfig || ''}
            onChange={(e) => setSelectedConfig(e.target.value || null)}
            className="text-sm rounded-md border-gray-300 focus:ring-indigo-500 focus:border-indigo-500"
          >
            <option value="">Quick Compare</option>
            {configs.map(c => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        )}
      </div>

      {error && (
        <div className="px-4 py-2 bg-red-50 border-b border-red-200 text-sm text-red-600">
          {error}
        </div>
      )}

      {/* Quick Compare Selection */}
      {!selectedConfig && (
        <div className="p-4 bg-gray-50 border-b border-gray-200">
          <div className="flex items-center gap-4 mb-3">
            <span className="text-sm font-medium text-gray-700">Select accounts:</span>
            <select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value)}
              className="text-sm rounded-md border-gray-300"
            >
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
              <option value="90d">Last 90 days</option>
              <option value="mtd">Month to date</option>
            </select>
            <button
              onClick={runQuickCompare}
              disabled={quickCompareIds.length < 2 || loading}
              className="ml-auto px-4 py-1.5 text-sm font-medium rounded-md bg-indigo-600 text-white
                         hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Compare {quickCompareIds.length > 0 && `(${quickCompareIds.length})`}
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {accounts.map(account => (
              <button
                key={account.id}
                onClick={() => toggleAccountSelection(account.id)}
                className={`px-3 py-1.5 text-sm rounded-full border transition-colors ${
                  quickCompareIds.includes(account.id)
                    ? 'bg-indigo-100 border-indigo-300 text-indigo-700'
                    : 'bg-white border-gray-300 text-gray-700 hover:border-gray-400'
                }`}
              >
                <span
                  className="inline-block w-2 h-2 rounded-full mr-2"
                  style={{ backgroundColor: PLATFORM_COLORS[account.platform] || PLATFORM_COLORS.default }}
                />
                {account.account_name || account.external_account_id}
              </button>
            ))}
            {accounts.length === 0 && (
              <p className="text-sm text-gray-500">No accounts found. Connect ad platforms to compare.</p>
            )}
          </div>
        </div>
      )}

      {/* Comparison Results */}
      {comparisonData && comparisonData.accounts.length > 0 && (
        <div className="p-4">
          {/* Date range */}
          <p className="text-xs text-gray-500 mb-4">
            Comparing {comparisonData.dateRange.start} to {comparisonData.dateRange.end}
          </p>

          {/* Metrics comparison table */}
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead>
                <tr className="border-b border-gray-200">
                  <th className="text-left text-xs font-medium text-gray-500 uppercase tracking-wider py-2 px-2">
                    Account
                  </th>
                  {(comparisonData.config?.metrics || ['spend', 'leads', 'cost_per_lead', 'roas']).map(metric => (
                    <th key={metric} className="text-right text-xs font-medium text-gray-500 uppercase tracking-wider py-2 px-2">
                      {METRIC_LABELS[metric]?.label || metric}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {comparisonData.accounts.map((account, _idx) => (
                  <tr key={account.account_id} className="hover:bg-gray-50">
                    <td className="py-3 px-2">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-3 h-3 rounded-full"
                          style={{ backgroundColor: PLATFORM_COLORS[account.platform] || PLATFORM_COLORS.default }}
                        />
                        <div>
                          <p className="text-sm font-medium text-gray-900">{account.account_name}</p>
                          <p className="text-xs text-gray-500">{account.platform}</p>
                        </div>
                      </div>
                    </td>
                    {(comparisonData.config?.metrics || ['spend', 'leads', 'cost_per_lead', 'roas']).map(metric => {
                      const value = account.metrics[metric] || 0;
                      const max = maxValues[metric] || 1;
                      const pct = (value / max) * 100;
                      const trend = account.trend[metric];
                      const formatter = METRIC_LABELS[metric]?.format || ((v: number) => v.toFixed(2));

                      return (
                        <td key={metric} className="py-3 px-2 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <div className="w-24 h-2 bg-gray-100 rounded-full overflow-hidden">
                              <div
                                className="h-full rounded-full transition-all"
                                style={{
                                  width: `${pct}%`,
                                  backgroundColor: PLATFORM_COLORS[account.platform] || PLATFORM_COLORS.default,
                                }}
                              />
                            </div>
                            <span className="text-sm font-medium text-gray-900 min-w-[60px]">
                              {formatter(value)}
                            </span>
                            {trend !== undefined && (
                              <span className={`text-xs ${trend > 0 ? 'text-green-600' : trend < 0 ? 'text-red-600' : 'text-gray-400'}`}>
                                {trend > 0 ? '+' : ''}{trend.toFixed(1)}%
                              </span>
                            )}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Summary */}
          <div className="mt-4 pt-4 border-t border-gray-200">
            <h4 className="text-sm font-medium text-gray-700 mb-2">Summary</h4>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {['spend', 'leads', 'cost_per_lead', 'roas'].map(metric => {
                const values = comparisonData.accounts.map(a => a.metrics[metric] || 0);
                const total = values.reduce((a, b) => a + b, 0);
                const avg = total / values.length;
                const formatter = METRIC_LABELS[metric]?.format || ((v: number) => v.toFixed(2));

                return (
                  <div key={metric} className="bg-gray-50 rounded-lg p-3">
                    <p className="text-xs text-gray-500">{METRIC_LABELS[metric]?.label || metric}</p>
                    <p className="text-lg font-semibold text-gray-900">
                      {metric === 'cost_per_lead' || metric === 'roas' ? formatter(avg) : formatter(total)}
                    </p>
                    <p className="text-xs text-gray-400">
                      {metric === 'cost_per_lead' || metric === 'roas' ? 'avg' : 'total'}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Empty state */}
      {comparisonData && comparisonData.accounts.length === 0 && (
        <div className="p-8 text-center text-gray-500">
          <p>No data available for the selected accounts and date range.</p>
        </div>
      )}
    </div>
  );
};

export default MultiClientComparison;
