/**
 * Alert Volume Monitoring Dashboard
 *
 * REASONING:
 * Provides real-time visibility into alert trends, patterns, and system health.
 * Helps operations teams identify issues early and optimize alert thresholds.
 *
 * DESIGN DECISIONS:
 * - Real-time data fetching with SWR
 * - Visual severity distribution (pie chart / bar chart)
 * - Time-series trends (last 30 days)
 * - Key metrics: total alerts, critical/warning ratio, resolution time
 * - Drill-down capability by severity and status
 *
 * USAGE:
 * ```tsx
 * <AlertVolumeMonitor />
 * ```
 */

"use client";

import React from "react";
import useSWR from "swr";

interface AlertStats {
  total: number;
  critical: number;
  warning: number;
  active: number;
  resolved: number;
  archived: number;
  avgResolutionHours: number;
  topAlertingOrgs: Array<{
    orgName: string;
    alertCount: number;
    criticalCount: number;
  }>;
  dailyTrend: Array<{
    date: string;
    critical: number;
    warning: number;
  }>;
}

const fetcher = (url: string) => fetch(url).then(res => res.json());

export default function AlertVolumeMonitor() {
  const { data, error, isLoading } = useSWR<{
    ok: boolean;
    stats?: AlertStats;
  }>(
    "/api/admin/alerts/stats",
    fetcher,
    { refreshInterval: 60000 } // Refresh every 60 seconds
  );

  if (isLoading) {
    return (
      <div className="rounded-lg border border-gray-200 bg-white p-6">
        <div className="flex items-center gap-3">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-gray-300 border-t-blue-600"></div>
          <span className="text-sm text-gray-600">
            Loading alert statistics...
          </span>
        </div>
      </div>
    );
  }

  if (error || !data?.ok || !data?.stats) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-6">
        <p className="text-sm text-red-800">
          Failed to load alert statistics. Please try again later.
        </p>
      </div>
    );
  }

  const stats = data.stats;
  const criticalPercent =
    stats.total > 0 ? Math.round((stats.critical / stats.total) * 100) : 0;
  const warningPercent =
    stats.total > 0 ? Math.round((stats.warning / stats.total) * 100) : 0;
  const resolutionRate =
    stats.total > 0 ? Math.round((stats.resolved / stats.total) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-lg font-semibold text-gray-900">
          Alert Volume Monitor
        </h2>
        <p className="text-sm text-gray-600">
          Real-time alert statistics and trends (last 30 days)
        </p>
      </div>

      {/* Key Metrics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Total Alerts */}
        <div className="rounded-lg border border-gray-200 bg-white p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Alerts</p>
              <p className="mt-1 text-3xl font-bold text-gray-900">
                {stats.total}
              </p>
            </div>
            <div className="rounded-full bg-blue-100 p-3">
              <svg
                className="h-6 w-6 text-blue-600"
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
            </div>
          </div>
        </div>

        {/* Critical Alerts */}
        <div className="rounded-lg border border-red-200 bg-red-50 p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-red-700">Critical</p>
              <p className="mt-1 text-3xl font-bold text-red-900">
                {stats.critical}
              </p>
              <p className="mt-1 text-xs text-red-600">
                {criticalPercent}% of total
              </p>
            </div>
            <div className="rounded-full bg-red-200 p-3">
              <svg
                className="h-6 w-6 text-red-700"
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
            </div>
          </div>
        </div>

        {/* Warning Alerts */}
        <div className="rounded-lg border border-yellow-200 bg-yellow-50 p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-yellow-700">Warning</p>
              <p className="mt-1 text-3xl font-bold text-yellow-900">
                {stats.warning}
              </p>
              <p className="mt-1 text-xs text-yellow-600">
                {warningPercent}% of total
              </p>
            </div>
            <div className="rounded-full bg-yellow-200 p-3">
              <svg
                className="h-6 w-6 text-yellow-700"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
            </div>
          </div>
        </div>

        {/* Resolution Rate */}
        <div className="rounded-lg border border-green-200 bg-green-50 p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-green-700">
                Resolution Rate
              </p>
              <p className="mt-1 text-3xl font-bold text-green-900">
                {resolutionRate}%
              </p>
              <p className="mt-1 text-xs text-green-600">
                {stats.avgResolutionHours.toFixed(1)}h avg
              </p>
            </div>
            <div className="rounded-full bg-green-200 p-3">
              <svg
                className="h-6 w-6 text-green-700"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
            </div>
          </div>
        </div>
      </div>

      {/* Alert Status Breakdown */}
      <div className="rounded-lg border border-gray-200 bg-white p-6">
        <h3 className="mb-4 text-sm font-semibold text-gray-900">
          Alert Status Breakdown
        </h3>
        <div className="grid grid-cols-3 gap-4">
          <div className="text-center">
            <p className="text-2xl font-bold text-blue-600">{stats.active}</p>
            <p className="text-sm text-gray-600">Active</p>
          </div>
          <div className="text-center">
            <p className="text-2xl font-bold text-green-600">
              {stats.resolved}
            </p>
            <p className="text-sm text-gray-600">Resolved</p>
          </div>
          <div className="text-center">
            <p className="text-2xl font-bold text-gray-600">{stats.archived}</p>
            <p className="text-sm text-gray-600">Archived</p>
          </div>
        </div>
      </div>

      {/* Daily Trend */}
      {stats.dailyTrend && stats.dailyTrend.length > 0 && (
        <div className="rounded-lg border border-gray-200 bg-white p-6">
          <h3 className="mb-4 text-sm font-semibold text-gray-900">
            Daily Alert Trend (Last 7 Days)
          </h3>
          <div className="space-y-3">
            {stats.dailyTrend
              .slice(0, 7)
              .reverse()
              .map((day, index) => {
                const total = day.critical + day.warning;
                const criticalWidth =
                  total > 0 ? (day.critical / total) * 100 : 0;
                const warningWidth =
                  total > 0 ? (day.warning / total) * 100 : 0;

                return (
                  <div key={index} className="flex items-center gap-3">
                    <span className="w-20 text-xs text-gray-600">
                      {new Date(day.date).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                      })}
                    </span>
                    <div className="flex h-6 flex-1 overflow-hidden rounded-full bg-gray-100">
                      {criticalWidth > 0 && (
                        <div
                          className="bg-red-500"
                          style={{ width: `${criticalWidth}%` }}
                          title={`${day.critical} critical`}
                        />
                      )}
                      {warningWidth > 0 && (
                        <div
                          className="bg-yellow-500"
                          style={{ width: `${warningWidth}%` }}
                          title={`${day.warning} warning`}
                        />
                      )}
                    </div>
                    <span className="w-8 text-right text-xs text-gray-600">
                      {total}
                    </span>
                  </div>
                );
              })}
          </div>
          <div className="mt-4 flex items-center gap-4 text-xs">
            <div className="flex items-center gap-2">
              <div className="h-3 w-3 rounded bg-red-500"></div>
              <span className="text-gray-600">Critical</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="h-3 w-3 rounded bg-yellow-500"></div>
              <span className="text-gray-600">Warning</span>
            </div>
          </div>
        </div>
      )}

      {/* Top Alerting Organizations */}
      {stats.topAlertingOrgs && stats.topAlertingOrgs.length > 0 && (
        <div className="rounded-lg border border-gray-200 bg-white p-6">
          <h3 className="mb-4 text-sm font-semibold text-gray-900">
            Top Alerting Organizations
          </h3>
          <div className="space-y-3">
            {stats.topAlertingOrgs.map((org, index) => (
              <div key={index} className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-gray-200 text-xs font-medium text-gray-600">
                    {index + 1}
                  </div>
                  <span className="text-sm text-gray-900">{org.orgName}</span>
                </div>
                <div className="flex items-center gap-4">
                  <span className="text-xs text-red-600">
                    {org.criticalCount} critical
                  </span>
                  <span className="text-sm font-semibold text-gray-900">
                    {org.alertCount} total
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
