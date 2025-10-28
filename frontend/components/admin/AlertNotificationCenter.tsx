/**
 * Alert Notification Center Component
 *
 * REASONING:
 * Central hub for viewing and managing forecast accuracy alerts.
 * Provides quick actions for alert resolution and model retraining.
 *
 * DESIGN DECISIONS:
 * - Real-time alert fetching with SWR
 * - Quick action buttons for common workflows
 * - Visual severity indicators (warning/critical)
 * - Org-scoped data access
 * - Inline alert resolution and notes
 *
 * USAGE:
 * ```tsx
 * <AlertNotificationCenter orgId="org_123" />
 * ```
 */

"use client";

import React, { useState } from "react";
import useSWR from "swr";

// ============================================================================
// Types
// ============================================================================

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

interface AlertNotificationCenterProps {
  orgId?: string;
  alertThreshold?: number;
  className?: string;
}

const fetcher = (url: string) => fetch(url).then((res) => res.json());

// ============================================================================
// Component
// ============================================================================

export default function AlertNotificationCenter({
  orgId,
  alertThreshold = 20,
  className = "",
}: AlertNotificationCenterProps) {
  const [resolvingAlerts, setResolvingAlerts] = useState<Set<string>>(new Set());
  const [resolvedAlerts, setResolvedAlerts] = useState<Set<string>>(new Set());

  // Build API URL
  const params = new URLSearchParams({
    daysBack: "30",
    includeFoundationModels: "false",
    includeModelTrends: "false",
    includeAlerts: "true",
    alertThreshold: alertThreshold.toString(),
    ...(orgId && { orgId }),
  });
  const apiUrl = `/api/telemetry/forecast?${params}`;

  // Fetch alerts with SWR
  const { data, error, isLoading, mutate } = useSWR(apiUrl, fetcher, {
    refreshInterval: 30000, // Refresh every 30 seconds
    revalidateOnFocus: true,
  });

  // Handle alert resolution
  const handleResolveAlert = async (alertId: string) => {
    setResolvingAlerts((prev) => new Set(prev).add(alertId));

    try {
      const response = await fetch(`/api/alerts/${alertId}/resolve`, {
        method: "POST",
      });

      if (response.ok) {
        setResolvedAlerts((prev) => new Set(prev).add(alertId));
        // Refresh alert list
        mutate();
      } else {
        console.error("Failed to resolve alert");
      }
    } catch (error) {
      console.error("Error resolving alert:", error);
    } finally {
      setResolvingAlerts((prev) => {
        const next = new Set(prev);
        next.delete(alertId);
        return next;
      });
    }
  };

  // Handle model retraining trigger
  const handleRetrain = async (alertId: string, metric: string) => {
    if (!confirm(`Trigger retraining for ${metric}? This may take several minutes.`)) {
      return;
    }

    try {
      const response = await fetch(`/api/admin/models/retrain`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ metric }),
      });

      if (response.ok) {
        alert(`Retraining job queued for ${metric}`);
        handleResolveAlert(alertId);
      } else {
        alert("Failed to trigger retraining");
      }
    } catch (error) {
      console.error("Error triggering retraining:", error);
      alert("Error triggering retraining");
    }
  };

  // Loading state
  if (isLoading) {
    return (
      <div className={`rounded-lg border border-gray-200 bg-white p-6 ${className}`}>
        <div className="flex items-center gap-3">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-gray-300 border-t-blue-600"></div>
          <span className="text-sm text-gray-600">Loading alerts...</span>
        </div>
      </div>
    );
  }

  // Error state
  if (error || !data || !data.ok) {
    return (
      <div className={`rounded-lg border border-red-200 bg-red-50 p-6 ${className}`}>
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
            Failed to load alerts
          </p>
        </div>
      </div>
    );
  }

  const alerts: AccuracyAlert[] = data.alerts || [];
  const activeAlerts = alerts.filter((alert) => !resolvedAlerts.has(alert.id));

  // Empty state
  if (activeAlerts.length === 0) {
    return (
      <div className={`rounded-lg border border-green-200 bg-green-50 p-6 ${className}`}>
        <div className="flex items-center gap-3">
          <svg
            className="h-6 w-6 text-green-600"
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
          <div>
            <h3 className="font-medium text-green-900">All clear!</h3>
            <p className="text-sm text-green-700">
              No accuracy alerts at this time.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // Active alerts display
  return (
    <div className={`space-y-4 ${className}`}>
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">
            Active Alerts ({activeAlerts.length})
          </h2>
          <p className="text-sm text-gray-600">
            Forecast accuracy degradation detected
          </p>
        </div>
        <button
          onClick={() => mutate()}
          className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-50"
        >
          <svg
            className="inline-block h-4 w-4 mr-1"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
            />
          </svg>
          Refresh
        </button>
      </div>

      {/* Alert Cards */}
      <div className="space-y-3">
        {activeAlerts.map((alert) => {
          const isResolving = resolvingAlerts.has(alert.id);

          return (
            <div
              key={alert.id}
              className={`rounded-lg border p-4 transition ${
                alert.severity === "critical"
                  ? "border-red-300 bg-red-50"
                  : "border-yellow-300 bg-yellow-50"
              }`}
            >
              {/* Alert Header */}
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded px-2 py-0.5 text-xs font-medium ${
                        alert.severity === "critical"
                          ? "bg-red-100 text-red-800"
                          : "bg-yellow-100 text-yellow-800"
                      }`}
                    >
                      {alert.severity.toUpperCase()}
                    </span>
                    <span className="font-semibold text-gray-900">
                      {alert.metric}
                    </span>
                    <span className="text-sm text-gray-500">
                      {new Date(alert.detectedAt).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-gray-700">{alert.message}</p>
                  <div className="mt-2 flex gap-4 text-xs text-gray-600">
                    <div>
                      <span className="font-medium">Current MAE:</span>{" "}
                      {alert.currentMae.toFixed(2)}
                    </div>
                    <div>
                      <span className="font-medium">Baseline MAE:</span>{" "}
                      {alert.baselineMae.toFixed(2)}
                    </div>
                    <div>
                      <span className="font-medium">Degradation:</span>{" "}
                      +{alert.degradationPercent.toFixed(1)}%
                    </div>
                  </div>
                </div>
              </div>

              {/* Quick Actions */}
              <div className="mt-4 flex gap-2">
                <button
                  onClick={() => handleRetrain(alert.id, alert.metric)}
                  disabled={isResolving}
                  className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-blue-700 disabled:opacity-50"
                >
                  <svg
                    className="mr-1 inline-block h-4 w-4"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                    />
                  </svg>
                  Retrain Model
                </button>
                <button
                  onClick={() => handleResolveAlert(alert.id)}
                  disabled={isResolving}
                  className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-50 disabled:opacity-50"
                >
                  {isResolving ? (
                    <>
                      <div className="mr-1 inline-block h-4 w-4 animate-spin rounded-full border-2 border-gray-300 border-t-gray-700"></div>
                      Resolving...
                    </>
                  ) : (
                    <>
                      <svg
                        className="mr-1 inline-block h-4 w-4"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M5 13l4 4L19 7"
                        />
                      </svg>
                      Mark Resolved
                    </>
                  )}
                </button>
                <button
                  className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-50"
                  onClick={() =>
                    window.open(
                      `/admin/alerts/${alert.id}`,
                      "_blank"
                    )
                  }
                >
                  <svg
                    className="mr-1 inline-block h-4 w-4"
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
                  View Details
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
