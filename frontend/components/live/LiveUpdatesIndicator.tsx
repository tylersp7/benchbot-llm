/**
 * Live Updates Indicator
 *
 * Shows real-time connection status and live metric updates.
 * Can be added to any dashboard header.
 */

import React, { useState } from "react";
import {
  useLiveUpdates,
  type LiveAlert,
  type LiveMetrics,
} from "@/hooks/useLiveUpdates";

export interface LiveUpdatesIndicatorProps {
  enabled?: boolean;
  showMetrics?: boolean;
  showAlerts?: boolean;
  onMetricsUpdate?: (metrics: LiveMetrics) => void;
  className?: string;
}

export const LiveUpdatesIndicator: React.FC<LiveUpdatesIndicatorProps> = ({
  enabled = true,
  showMetrics = true,
  showAlerts = true,
  onMetricsUpdate,
  className = "",
}) => {
  const [showPanel, setShowPanel] = useState(false);

  const {
    connected,
    connecting,
    metrics,
    alerts,
    lastUpdated,
    error,
    reconnect,
    dismissAlert,
  } = useLiveUpdates({
    enabled,
    onMetricsUpdate,
    maxAlerts: 5,
  });

  const formatTime = (date: Date | null) => {
    if (!date) return "Never";
    return date.toLocaleTimeString();
  };

  const formatCurrency = (value: number) =>
    `$${value.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;

  const _formatDelta = (value: number) => {
    const sign = value > 0 ? "+" : "";
    return `${sign}${value.toFixed(1)}%`;
  };

  return (
    <div className={`relative ${className}`}>
      {/* Status Indicator Button */}
      <button
        onClick={() => setShowPanel(!showPanel)}
        className={`flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
          connected
            ? "bg-green-100 text-green-700 hover:bg-green-200"
            : connecting
              ? "bg-yellow-100 text-yellow-700 hover:bg-yellow-200"
              : "bg-red-100 text-red-700 hover:bg-red-200"
        }`}
        aria-label={`Live updates ${connected ? "connected" : "disconnected"}`}
      >
        {/* Pulsing dot */}
        <span className="relative flex h-2 w-2">
          {connected && (
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75" />
          )}
          <span
            className={`relative inline-flex h-2 w-2 rounded-full ${
              connected
                ? "bg-green-500"
                : connecting
                  ? "bg-yellow-500"
                  : "bg-red-500"
            }`}
          />
        </span>

        {connecting ? "Connecting..." : connected ? "Live" : "Offline"}

        {/* Unread alerts badge */}
        {alerts.length > 0 && (
          <span className="min-w-[20px] rounded-full bg-red-500 px-1.5 py-0.5 text-center text-xs text-white">
            {alerts.length}
          </span>
        )}
      </button>

      {/* Dropdown Panel */}
      {showPanel && (
        <div className="absolute right-0 z-50 mt-2 w-80 rounded-lg border border-gray-200 bg-white shadow-lg">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
            <h3 className="text-sm font-medium text-gray-900">
              Live Dashboard
            </h3>
            {!connected && (
              <button
                onClick={reconnect}
                className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
              >
                Reconnect
              </button>
            )}
          </div>

          {/* Error Message */}
          {error && (
            <div className="border-b border-red-100 bg-red-50 px-4 py-2 text-sm text-red-600">
              {error}
            </div>
          )}

          {/* Live Metrics */}
          {showMetrics && metrics && (
            <div className="border-b border-gray-200 px-4 py-3">
              <h4 className="mb-2 text-xs font-medium uppercase text-gray-500">
                Live Metrics
              </h4>
              <div className="grid grid-cols-2 gap-3">
                <MetricCard
                  label="Ad Spend"
                  value={formatCurrency(metrics.spend)}
                  delta={metrics.deltaFromLastHour.spend}
                />
                <MetricCard
                  label="Leads"
                  value={metrics.leads.toLocaleString()}
                  delta={metrics.deltaFromLastHour.leads}
                />
                <MetricCard
                  label="Cost/Lead"
                  value={formatCurrency(metrics.costPerLead)}
                />
                <MetricCard
                  label="ROAS"
                  value={`${metrics.roas.toFixed(2)}x`}
                />
              </div>
              <p className="mt-2 text-xs text-gray-400">
                Updated: {formatTime(lastUpdated)}
              </p>
            </div>
          )}

          {/* Alerts */}
          {showAlerts && (
            <div className="px-4 py-3">
              <h4 className="mb-2 text-xs font-medium uppercase text-gray-500">
                Recent Alerts
              </h4>
              {alerts.length === 0 ? (
                <p className="text-sm text-gray-400">No recent alerts</p>
              ) : (
                <div className="max-h-40 space-y-2 overflow-y-auto">
                  {alerts.map(alert => (
                    <AlertItem
                      key={alert.id}
                      alert={alert}
                      onDismiss={dismissAlert}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Footer */}
          <div className="rounded-b-lg border-t border-gray-200 bg-gray-50 px-4 py-2">
            <p className="text-xs text-gray-500">
              {connected
                ? "Receiving real-time updates"
                : "Updates paused - reconnect to resume"}
            </p>
          </div>
        </div>
      )}

      {/* Click outside to close */}
      {showPanel && (
        <div
          className="fixed inset-0 z-40"
          onClick={() => setShowPanel(false)}
        />
      )}
    </div>
  );
};

// Sub-components
const MetricCard: React.FC<{
  label: string;
  value: string;
  delta?: number;
}> = ({ label, value, delta }) => (
  <div className="rounded bg-gray-50 p-2">
    <p className="text-xs text-gray-500">{label}</p>
    <p className="text-sm font-semibold text-gray-900">{value}</p>
    {delta !== undefined && (
      <p
        className={`text-xs ${
          delta > 0
            ? "text-green-600"
            : delta < 0
              ? "text-red-600"
              : "text-gray-400"
        }`}
      >
        {delta > 0 ? "+" : ""}
        {delta.toFixed(1)}% vs last hr
      </p>
    )}
  </div>
);

const AlertItem: React.FC<{
  alert: LiveAlert;
  onDismiss: (id: string) => void;
}> = ({ alert, onDismiss }) => {
  const severityColors = {
    info: "bg-blue-50 border-blue-200 text-blue-700",
    warning: "bg-yellow-50 border-yellow-200 text-yellow-700",
    critical: "bg-red-50 border-red-200 text-red-700",
  };

  return (
    <div
      className={`relative rounded border p-2 text-sm ${severityColors[alert.severity]}`}
    >
      <button
        onClick={() => onDismiss(alert.id)}
        className="absolute right-1 top-1 text-gray-400 hover:text-gray-600"
        aria-label="Dismiss alert"
      >
        <svg
          className="h-4 w-4"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M6 18L18 6M6 6l12 12"
          />
        </svg>
      </button>
      <p className="pr-6">{alert.message}</p>
      <p className="mt-1 text-xs opacity-75">
        {new Date(alert.timestamp).toLocaleTimeString()}
      </p>
    </div>
  );
};

export default LiveUpdatesIndicator;
