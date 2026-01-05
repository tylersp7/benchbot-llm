/**
 * Forecast Telemetry Dashboard Component
 *
 * REASONING:
 * Provides comprehensive observability for forecast operations.
 * Shows real-time metrics, model performance, accuracy trends, and alerts.
 *
 * DESIGN DECISIONS:
 * - SWR for automatic data fetching and caching
 * - Recharts for interactive visualizations
 * - Tailwind CSS for consistent styling
 * - Org-scoped data access enforced at API level
 * - Graceful loading and error states
 *
 * USAGE:
 * ```tsx
 * <ForecastTelemetryDashboard orgId="org_123" daysBack={30} />
 * ```
 */

"use client";

import React from "react";
import useSWR from "swr";
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";

// ============================================================================
// Types
// ============================================================================

interface ForecastTelemetryStats {
  totalForecasts: number;
  avgRuntimeMs: number;
  avgMae: number;
  avgSmape: number;
  modelDistribution: Record<string, number>;
  accuracyTrend: Array<{
    date: string;
    avgMae: number;
    avgSmape: number;
    forecastCount: number;
  }>;
  augmentationStats: {
    totalAugmented: number;
    successRate: number;
    policyDistribution: Record<string, number>;
  };
}

interface FoundationModelTelemetry {
  totalCalls: number;
  totalCostUsd: number;
  avgLatencyMs: number;
  cacheHitRate: number;
  providerBreakdown: Array<{
    provider: string;
    calls: number;
    costUsd: number;
    avgLatencyMs: number;
  }>;
  budgetStatus: {
    monthlyBudgetUsd: number;
    currentSpendUsd: number;
    percentUsed: number;
    daysRemaining: number;
  } | null;
}

interface AccuracyAlert {
  id: string;
  severity: "warning" | "critical";
  message: string;
  metric: string;
  currentMae: number;
  baselineMae: number;
  degradationPercent: number;
  detectedAt: string;
}

interface TelemetryResponse {
  ok: boolean;
  stats?: ForecastTelemetryStats;
  foundationModels?: FoundationModelTelemetry;
  alerts?: AccuracyAlert[];
  error?: string;
}

interface ForecastTelemetryDashboardProps {
  orgId?: string;
  daysBack?: number;
  includeFoundationModels?: boolean;
  includeAlerts?: boolean;
  alertThreshold?: number;
  className?: string;
}

const fetcher = (url: string) => fetch(url).then(res => res.json());

// ============================================================================
// Component
// ============================================================================

export default function ForecastTelemetryDashboard({
  orgId,
  daysBack = 30,
  includeFoundationModels = true,
  includeAlerts = true,
  alertThreshold = 20,
  className = "",
}: ForecastTelemetryDashboardProps) {
  // Build API URL
  const params = new URLSearchParams({
    daysBack: daysBack.toString(),
    includeFoundationModels: String(includeFoundationModels),
    includeAlerts: String(includeAlerts),
    alertThreshold: alertThreshold.toString(),
    ...(orgId && { orgId }),
  });
  const apiUrl = `/api/telemetry/forecast?${params}`;

  // Fetch data with SWR
  const { data, error, isLoading } = useSWR<TelemetryResponse>(
    apiUrl,
    fetcher,
    {
      refreshInterval: 60000, // Refresh every minute
      revalidateOnFocus: true,
    }
  );

  // Loading state
  if (isLoading) {
    return (
      <div className={`space-y-6 ${className}`}>
        <div className="h-32 animate-pulse rounded-lg bg-gray-200"></div>
        <div className="h-64 animate-pulse rounded-lg bg-gray-200"></div>
        <div className="h-64 animate-pulse rounded-lg bg-gray-200"></div>
      </div>
    );
  }

  // Error state
  if (error || !data || !data.ok) {
    return (
      <div
        className={`rounded-lg border border-red-200 bg-red-50 p-4 ${className}`}
      >
        <div className="flex items-center gap-2">
          <svg
            className="h-5 w-5 text-red-600"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
          <p className="text-sm font-medium text-red-800">
            Failed to load telemetry data
          </p>
        </div>
        {data?.error && (
          <p className="mt-2 text-sm text-red-700">{data.error}</p>
        )}
      </div>
    );
  }

  const { stats, foundationModels, alerts } = data;

  // No data state
  if (!stats || stats.totalForecasts === 0) {
    return (
      <div
        className={`rounded-lg border border-gray-200 bg-gray-50 p-8 text-center ${className}`}
      >
        <svg
          className="mx-auto h-12 w-12 text-gray-400"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
          />
        </svg>
        <h3 className="mt-2 text-sm font-medium text-gray-900">
          No forecast data
        </h3>
        <p className="mt-1 text-sm text-gray-500">
          Generate some reports to see telemetry data.
        </p>
      </div>
    );
  }

  // Transform data for charts
  const modelDistributionData = Object.entries(stats.modelDistribution).map(
    ([model, count]) => ({
      model,
      count,
    })
  );

  return (
    <div className={`space-y-6 ${className}`}>
      {/* Alerts Section */}
      {alerts && alerts.length > 0 && (
        <div className="rounded-lg border border-yellow-200 bg-yellow-50 p-4">
          <div className="flex items-start gap-3">
            <svg
              className="mt-0.5 h-5 w-5 flex-shrink-0 text-yellow-600"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
              />
            </svg>
            <div className="flex-1">
              <h3 className="text-sm font-medium text-yellow-800">
                Active Forecast Accuracy Alerts ({alerts.length})
              </h3>
              <div className="mt-2 space-y-2">
                {alerts.slice(0, 5).map(alert => (
                  <div
                    key={alert.id}
                    className={`rounded border p-2 text-sm ${
                      alert.severity === "critical"
                        ? "border-red-300 bg-red-50"
                        : "border-yellow-300 bg-yellow-50"
                    }`}
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <span
                          className={`mr-2 rounded px-2 py-0.5 text-xs font-medium ${
                            alert.severity === "critical"
                              ? "bg-red-100 text-red-800"
                              : "bg-yellow-100 text-yellow-800"
                          }`}
                        >
                          {alert.severity.toUpperCase()}
                        </span>
                        <span className="font-medium">{alert.metric}</span>
                      </div>
                      <span className="text-xs text-gray-500">
                        {new Date(alert.detectedAt).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="mt-1 text-gray-700">{alert.message}</p>
                    <p className="mt-1 text-xs text-gray-600">
                      Current MAE: {alert.currentMae.toFixed(2)} (was{" "}
                      {alert.baselineMae.toFixed(2)})
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Overall Statistics Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Total Forecasts"
          value={stats.totalForecasts.toLocaleString()}
          subtitle={`Last ${daysBack} days`}
          icon="chart"
        />
        <StatCard
          title="Avg MAE"
          value={stats.avgMae.toFixed(2)}
          subtitle="Mean Absolute Error"
          icon="accuracy"
        />
        <StatCard
          title="Avg sMAPE"
          value={`${stats.avgSmape.toFixed(1)}%`}
          subtitle="Symmetric MAPE"
          icon="percentage"
        />
        <StatCard
          title="Avg Runtime"
          value={`${stats.avgRuntimeMs.toFixed(0)}ms`}
          subtitle="Execution time"
          icon="clock"
        />
      </div>

      {/* Model Distribution */}
      <div className="rounded-lg border border-gray-200 bg-white p-4">
        <h3 className="mb-4 text-lg font-medium text-gray-900">
          Model Distribution
        </h3>
        <ResponsiveContainer width="100%" height={300}>
          <BarChart data={modelDistributionData}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="model" />
            <YAxis />
            <Tooltip />
            <Bar dataKey="count" fill="#3b82f6" />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Accuracy Trend */}
      <div className="rounded-lg border border-gray-200 bg-white p-4">
        <h3 className="mb-4 text-lg font-medium text-gray-900">
          Accuracy Trend Over Time
        </h3>
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={stats.accuracyTrend}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis
              dataKey="date"
              tickFormatter={date => new Date(date).toLocaleDateString()}
            />
            <YAxis />
            <Tooltip
              labelFormatter={date => new Date(date).toLocaleDateString()}
            />
            <Legend />
            <Line
              type="monotone"
              dataKey="avgMae"
              stroke="#ef4444"
              strokeWidth={2}
              name="Avg MAE"
              dot={{ r: 4 }}
            />
            <Line
              type="monotone"
              dataKey="avgSmape"
              stroke="#3b82f6"
              strokeWidth={2}
              name="Avg sMAPE"
              dot={{ r: 4 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* Foundation Model Usage (if available) */}
      {foundationModels && foundationModels.totalCalls > 0 && (
        <div className="rounded-lg border border-gray-200 bg-white p-4">
          <h3 className="mb-4 text-lg font-medium text-gray-900">
            Foundation Model Usage
          </h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              title="Total API Calls"
              value={foundationModels.totalCalls.toLocaleString()}
              subtitle={`$${foundationModels.totalCostUsd.toFixed(2)} spent`}
              icon="api"
              small
            />
            <StatCard
              title="Avg Latency"
              value={`${foundationModels.avgLatencyMs.toFixed(0)}ms`}
              subtitle="API response time"
              icon="clock"
              small
            />
            <StatCard
              title="Cache Hit Rate"
              value={`${(foundationModels.cacheHitRate * 100).toFixed(1)}%`}
              subtitle="Cost savings"
              icon="cache"
              small
            />
            {foundationModels.budgetStatus && (
              <StatCard
                title="Budget Status"
                value={`${foundationModels.budgetStatus.percentUsed.toFixed(0)}%`}
                subtitle={`${foundationModels.budgetStatus.daysRemaining} days left`}
                icon="dollar"
                small
                highlight={foundationModels.budgetStatus.percentUsed > 80}
              />
            )}
          </div>

          {/* Provider Breakdown */}
          {foundationModels.providerBreakdown.length > 0 && (
            <div className="mt-4">
              <h4 className="mb-2 text-sm font-medium text-gray-700">
                Provider Breakdown
              </h4>
              <div className="space-y-2">
                {foundationModels.providerBreakdown.map(provider => (
                  <div
                    key={provider.provider}
                    className="flex items-center justify-between rounded border border-gray-200 p-2"
                  >
                    <div>
                      <span className="font-medium">{provider.provider}</span>
                      <span className="ml-2 text-sm text-gray-600">
                        {provider.calls.toLocaleString()} calls
                      </span>
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-medium">
                        ${provider.costUsd.toFixed(2)}
                      </div>
                      <div className="text-xs text-gray-500">
                        {provider.avgLatencyMs.toFixed(0)}ms avg
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// StatCard Component
// ============================================================================

interface StatCardProps {
  title: string;
  value: string;
  subtitle: string;
  icon:
    | "chart"
    | "accuracy"
    | "percentage"
    | "clock"
    | "api"
    | "cache"
    | "dollar";
  small?: boolean;
  highlight?: boolean;
}

function StatCard({
  title,
  value,
  subtitle,
  icon,
  small = false,
  highlight = false,
}: StatCardProps) {
  const iconMap = {
    chart: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
      />
    ),
    accuracy: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
      />
    ),
    percentage: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M7 12l3-3 3 3 4-4M8 21l4-4 4 4M3 4h18M4 4h16v12a1 1 0 01-1 1H5a1 1 0 01-1-1V4z"
      />
    ),
    clock: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
      />
    ),
    api: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M8 9l3 3-3 3m5 0h3M5 20h14a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
      />
    ),
    cache: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M5 12h14M5 12a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v4a2 2 0 01-2 2M5 12a2 2 0 00-2 2v4a2 2 0 002 2h14a2 2 0 002-2v-4a2 2 0 00-2-2m-2-4h.01M17 16h.01"
      />
    ),
    dollar: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
      />
    ),
  };

  return (
    <div
      className={`rounded-lg border p-4 ${
        highlight
          ? "border-yellow-300 bg-yellow-50"
          : "border-gray-200 bg-white"
      }`}
    >
      <div className="flex items-center justify-between">
        <h4
          className={`font-medium text-gray-700 ${small ? "text-sm" : "text-base"}`}
        >
          {title}
        </h4>
        <svg
          className={`text-gray-400 ${small ? "h-5 w-5" : "h-6 w-6"}`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          {iconMap[icon]}
        </svg>
      </div>
      <div
        className={`mt-2 font-bold ${small ? "text-xl" : "text-2xl"} ${highlight ? "text-yellow-900" : "text-gray-900"}`}
      >
        {value}
      </div>
      <p className={`text-gray-600 ${small ? "text-xs" : "text-sm"}`}>
        {subtitle}
      </p>
    </div>
  );
}
