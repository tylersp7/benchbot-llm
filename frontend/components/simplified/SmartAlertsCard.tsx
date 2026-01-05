/**
 * Smart Alerts Card
 *
 * Displays proactive alerts based on forecasts, goal progress, and external signals.
 * Shows a summary header with expandable alert list.
 *
 * @see docs/ENHANCEMENT_ROADMAP.md - Enhancement #7
 */

import React, { useState, useCallback, useMemo, memo } from "react";
import useSWR from "swr";
import {
  type SmartAlert,
  getAlertIcon,
  getAlertColors,
  getCategoryLabel,
} from "@/lib/server/smart-alerts";

interface SmartAlertsData {
  alerts: SmartAlert[];
  summary: {
    total: number;
    critical: number;
    warnings: number;
    opportunities: number;
    overallStatus: "healthy" | "attention" | "critical";
    headline: string;
  };
}

const fetcher = (url: string) => fetch(url).then(r => r.json());

/**
 * Status indicator colors for the summary header
 */
const STATUS_CONFIG = {
  healthy: {
    bg: "bg-green-50",
    border: "border-green-200",
    text: "text-green-800",
    icon: "✅",
  },
  attention: {
    bg: "bg-yellow-50",
    border: "border-yellow-200",
    text: "text-yellow-800",
    icon: "⚡",
  },
  critical: {
    bg: "bg-red-50",
    border: "border-red-200",
    text: "text-red-800",
    icon: "🚨",
  },
};

/**
 * Single alert item component - memoized to prevent unnecessary re-renders
 */
const AlertItem = memo(function AlertItem({
  alert,
  onDismiss,
}: {
  alert: SmartAlert;
  onDismiss?: (id: string) => void;
}) {
  const colors = getAlertColors(alert.severity);
  const icon = getAlertIcon(alert.severity);

  return (
    <div
      className={`rounded-lg border p-4 ${colors.bg} ${colors.border} transition-all hover:shadow-sm`}
    >
      <div className="flex items-start gap-3">
        <span className={`text-lg ${colors.icon}`}>{icon}</span>
        <div className="min-w-0 flex-grow">
          <div className="mb-1 flex items-center gap-2">
            <h4 className={`font-medium ${colors.text}`}>{alert.title}</h4>
            <span
              className={`rounded-full px-2 py-0.5 text-xs ${colors.bg} ${colors.text} border ${colors.border}`}
            >
              {getCategoryLabel(alert.category)}
            </span>
          </div>
          <p className="mb-2 text-sm text-gray-600">{alert.message}</p>

          {/* Context metrics if available */}
          {alert.context && (
            <div className="mb-2 flex flex-wrap gap-3 text-xs text-gray-500">
              {alert.context.currentValue !== undefined && (
                <span>
                  Current:{" "}
                  <strong className="text-gray-700">
                    {typeof alert.context.currentValue === "number"
                      ? alert.context.currentValue.toLocaleString()
                      : alert.context.currentValue}
                  </strong>
                </span>
              )}
              {alert.context.changePercent !== undefined && (
                <span>
                  Change:{" "}
                  <strong
                    className={
                      alert.context.changePercent >= 0
                        ? "text-green-600"
                        : "text-red-600"
                    }
                  >
                    {alert.context.changePercent >= 0 ? "+" : ""}
                    {alert.context.changePercent.toFixed(1)}%
                  </strong>
                </span>
              )}
              {alert.context.threshold !== undefined && (
                <span>
                  Target:{" "}
                  <strong className="text-gray-700">
                    {alert.context.threshold.toLocaleString()}
                  </strong>
                </span>
              )}
            </div>
          )}

          {/* Action button */}
          <div className="flex items-center gap-2">
            {alert.action && (
              <>
                {alert.action.type === "link" && alert.action.href ? (
                  <a
                    href={alert.action.href}
                    className={`text-sm font-medium ${colors.text} hover:underline`}
                  >
                    {alert.action.label} →
                  </a>
                ) : (
                  <button
                    className={`text-sm font-medium ${colors.text} hover:underline`}
                  >
                    {alert.action.label}
                  </button>
                )}
              </>
            )}
            {onDismiss && (
              <button
                onClick={() => onDismiss(alert.id)}
                className="ml-auto text-xs text-gray-400 hover:text-gray-600"
              >
                Dismiss
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
});

/**
 * Main Smart Alerts Card component
 */
export const SmartAlertsCard: React.FC<{
  className?: string;
  maxDisplay?: number;
}> = ({ className = "", maxDisplay = 5 }) => {
  const [expanded, setExpanded] = useState(false);
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(new Set());

  const { data, error, isLoading } = useSWR<{
    ok: boolean;
    data: SmartAlertsData;
  }>(
    "/api/dashboard/smart-alerts",
    fetcher,
    { refreshInterval: 120000 } // Refresh every 2 minutes
  );

  // Memoize dismiss handler to prevent AlertItem re-renders
  const handleDismiss = useCallback((id: string) => {
    setDismissedIds(prev => new Set([...prev, id]));
  }, []);

  // Extract alerts data with fallback - must be before early returns
  const alerts = data?.data?.alerts ?? [];
  const summary = data?.data?.summary;
  const statusConfig = summary
    ? STATUS_CONFIG[summary.overallStatus]
    : STATUS_CONFIG.healthy;

  // Memoize filtered alerts - must be before early returns per React hooks rules
  const visibleAlerts = useMemo(
    () => alerts.filter(a => !dismissedIds.has(a.id)),
    [alerts, dismissedIds]
  );

  const displayAlerts = useMemo(
    () => (expanded ? visibleAlerts : visibleAlerts.slice(0, maxDisplay)),
    [expanded, visibleAlerts, maxDisplay]
  );

  const hasMore = visibleAlerts.length > maxDisplay;

  if (isLoading) {
    return (
      <div
        className={`rounded-xl border border-gray-200 bg-white p-6 ${className}`}
      >
        <div className="animate-pulse">
          <div className="mb-4 h-6 w-1/3 rounded bg-gray-200"></div>
          <div className="space-y-3">
            <div className="h-16 rounded bg-gray-100"></div>
            <div className="h-16 rounded bg-gray-100"></div>
          </div>
        </div>
      </div>
    );
  }

  if (error || !data?.ok || !data?.data) {
    return (
      <div
        className={`rounded-xl border border-gray-200 bg-white p-6 ${className}`}
      >
        <div className="text-center text-gray-500">
          <p>Unable to load alerts</p>
        </div>
      </div>
    );
  }

  // If no alerts, show a positive message
  if (visibleAlerts.length === 0) {
    return (
      <div
        className={`rounded-xl border border-gray-200 bg-white shadow-sm ${className}`}
      >
        <div className={`rounded-xl px-6 py-4 ${STATUS_CONFIG.healthy.bg}`}>
          <div className="flex items-center gap-3">
            <span className="text-2xl">{STATUS_CONFIG.healthy.icon}</span>
            <div>
              <h3 className="font-semibold text-gray-900">All Clear</h3>
              <p className="text-sm text-gray-600">
                No alerts at this time. Your campaigns are performing within
                expected ranges.
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`rounded-xl border border-gray-200 bg-white shadow-sm ${className}`}
    >
      {/* Summary Header */}
      <div
        className={`rounded-t-xl border-b border-gray-100 px-6 py-4 ${statusConfig.bg}`}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-2xl">{statusConfig.icon}</span>
            <div>
              <h3 className="font-semibold text-gray-900">Smart Alerts</h3>
              <p className={`text-sm ${statusConfig.text}`}>
                {summary?.headline}
              </p>
            </div>
          </div>

          {/* Quick stats */}
          <div className="hidden items-center gap-4 text-sm sm:flex">
            {(summary?.critical ?? 0) > 0 && (
              <span className="font-medium text-red-600">
                {summary?.critical} critical
              </span>
            )}
            {(summary?.warnings ?? 0) > 0 && (
              <span className="font-medium text-yellow-600">
                {summary?.warnings} warning
                {(summary?.warnings ?? 0) > 1 ? "s" : ""}
              </span>
            )}
            {(summary?.opportunities ?? 0) > 0 && (
              <span className="font-medium text-green-600">
                {summary?.opportunities} opportunit
                {(summary?.opportunities ?? 0) > 1 ? "ies" : "y"}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Alert List */}
      <div className="space-y-3 p-4">
        {displayAlerts.map(alert => (
          <AlertItem key={alert.id} alert={alert} onDismiss={handleDismiss} />
        ))}
      </div>

      {/* Show More / Less */}
      {hasMore && (
        <div className="rounded-b-xl border-t border-gray-100 bg-gray-50 px-6 py-3">
          <button
            onClick={() => setExpanded(!expanded)}
            className="text-sm font-medium text-blue-600 hover:text-blue-700"
          >
            {expanded
              ? "Show fewer alerts"
              : `Show ${visibleAlerts.length - maxDisplay} more alert${
                  visibleAlerts.length - maxDisplay > 1 ? "s" : ""
                }`}
          </button>
        </div>
      )}
    </div>
  );
};

export default SmartAlertsCard;
