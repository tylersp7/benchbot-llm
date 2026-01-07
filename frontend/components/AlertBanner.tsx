import React, { useState, useEffect } from "react";
import { logErrorIfUnexpected } from "@/lib/errors";

/**
 * AlertBanner
 * In-app notification banner for performance alerts, anomalies, and forecast warnings
 * Displays at top of dashboard with dismiss functionality
 */

export interface Alert {
  id: string;
  type: "anomaly" | "forecast" | "threshold" | "info";
  severity: "critical" | "warning" | "info";
  title: string;
  message: string;
  metric?: string;
  value?: number;
  threshold?: number;
  timestamp: string;
  dismissed: boolean;
  actionUrl?: string;
  actionLabel?: string;
}

interface AlertBannerProps {
  orgId?: string;
  maxVisible?: number;
  autoRefresh?: boolean;
  refreshInterval?: number;
}

export const AlertBanner: React.FC<AlertBannerProps> = ({
  orgId,
  maxVisible = 3,
  autoRefresh = true,
  refreshInterval = 60000, // 1 minute
}) => {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [expandedAlerts, setExpandedAlerts] = useState<Set<string>>(new Set());

  useEffect(() => {
    fetchAlerts();

    if (autoRefresh) {
      const interval = setInterval(fetchAlerts, refreshInterval);
      return () => clearInterval(interval);
    }
    return undefined;
  }, [orgId, autoRefresh, refreshInterval]);

  const fetchAlerts = async () => {
    try {
      const response = await fetch("/api/alerts?status=active");
      if (!response.ok) throw new Error("Failed to fetch alerts");

      const data = await response.json();
      setAlerts(data.alerts || []);
    } catch (error) {
      // Suppress expected errors during new user sign-in (no org yet)
      logErrorIfUnexpected("[AlertBanner] Error fetching alerts:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const dismissAlert = async (alertId: string) => {
    try {
      const response = await fetch(`/api/alerts/${alertId}/dismiss`, {
        method: "POST",
      });

      if (!response.ok) throw new Error("Failed to dismiss alert");

      // Remove from local state
      setAlerts(prev => prev.filter(a => a.id !== alertId));
    } catch (error) {
      console.error("[AlertBanner] Error dismissing alert:", error);
    }
  };

  const toggleExpand = (alertId: string) => {
    setExpandedAlerts(prev => {
      const next = new Set(prev);
      if (next.has(alertId)) {
        next.delete(alertId);
      } else {
        next.add(alertId);
      }
      return next;
    });
  };

  const getAlertIcon = (type: Alert["type"]): string => {
    switch (type) {
      case "anomaly":
        return "⚠️";
      case "forecast":
        return "🔮";
      case "threshold":
        return "🎯";
      case "info":
        return "ℹ️";
    }
  };

  const getAlertStyles = (severity: Alert["severity"]): string => {
    switch (severity) {
      case "critical":
        return "bg-red-50 border-red-300 text-red-900";
      case "warning":
        return "bg-yellow-50 border-yellow-300 text-yellow-900";
      case "info":
        return "bg-blue-50 border-blue-300 text-blue-900";
    }
  };

  const getButtonStyles = (severity: Alert["severity"]): string => {
    switch (severity) {
      case "critical":
        return "text-red-700 hover:text-red-900 hover:bg-red-100";
      case "warning":
        return "text-yellow-700 hover:text-yellow-900 hover:bg-yellow-100";
      case "info":
        return "text-blue-700 hover:text-blue-900 hover:bg-blue-100";
    }
  };

  if (isLoading) {
    return null; // Silent loading, don't show skeleton for alerts
  }

  const visibleAlerts = alerts.filter(a => !a.dismissed).slice(0, maxVisible);

  if (visibleAlerts.length === 0) {
    return null; // Don't show banner if no alerts
  }

  return (
    <div className="mb-4 space-y-2" data-pdf-exclude>
      {visibleAlerts.map(alert => {
        const isExpanded = expandedAlerts.has(alert.id);
        const hasDetails = alert.metric || alert.value || alert.threshold;

        return (
          <div
            key={alert.id}
            className={`rounded-r-lg border-l-4 p-4 shadow-sm ${getAlertStyles(alert.severity)}`}
          >
            <div className="flex items-start justify-between">
              <div className="flex flex-1 items-start gap-3">
                <span className="flex-shrink-0 text-2xl">
                  {getAlertIcon(alert.type)}
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="mb-1 text-sm font-semibold">{alert.title}</h3>
                  <p className="text-sm opacity-90">{alert.message}</p>

                  {/* Expandable Details */}
                  {hasDetails && isExpanded && (
                    <div className="mt-3 space-y-1 border-t border-current pt-3 text-xs opacity-75">
                      {alert.metric && (
                        <div>
                          <span className="font-medium">Metric:</span>{" "}
                          {alert.metric}
                        </div>
                      )}
                      {alert.value !== undefined && (
                        <div>
                          <span className="font-medium">Current Value:</span>{" "}
                          {alert.value}
                        </div>
                      )}
                      {alert.threshold !== undefined && (
                        <div>
                          <span className="font-medium">Threshold:</span>{" "}
                          {alert.threshold}
                        </div>
                      )}
                      <div>
                        <span className="font-medium">Time:</span>{" "}
                        {new Date(alert.timestamp).toLocaleString()}
                      </div>
                    </div>
                  )}

                  {/* Action Button */}
                  {alert.actionUrl && (
                    <a
                      href={alert.actionUrl}
                      className={`mt-2 inline-block text-xs font-medium underline ${getButtonStyles(alert.severity)}`}
                    >
                      {alert.actionLabel || "View Details"} →
                    </a>
                  )}
                </div>
              </div>

              {/* Controls */}
              <div className="ml-2 flex flex-shrink-0 items-center gap-1">
                {hasDetails && (
                  <button
                    onClick={() => toggleExpand(alert.id)}
                    className={`rounded p-1 transition-colors ${getButtonStyles(alert.severity)}`}
                    title={isExpanded ? "Collapse" : "Expand"}
                  >
                    <svg
                      className={`h-4 w-4 transition-transform ${isExpanded ? "rotate-180" : ""}`}
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M19 9l-7 7-7-7"
                      />
                    </svg>
                  </button>
                )}
                <button
                  onClick={() => dismissAlert(alert.id)}
                  className={`rounded p-1 transition-colors ${getButtonStyles(alert.severity)}`}
                  title="Dismiss"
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
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default AlertBanner;
