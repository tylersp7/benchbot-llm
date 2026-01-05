import React, { useState, useEffect } from "react";
import type { Alert } from "./AlertBanner";

/**
 * AlertCenter
 * Full alert management interface with history, filtering, and preferences
 */

interface AlertCenterProps {
  orgId?: string;
}

type AlertFilter = "all" | "active" | "dismissed";
type AlertTypeFilter = "all" | Alert["type"];

export const AlertCenter: React.FC<AlertCenterProps> = ({ orgId }) => {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [filter, setFilter] = useState<AlertFilter>("active");
  const [typeFilter, setTypeFilter] = useState<AlertTypeFilter>("all");
  const [preferences, setPreferences] = useState({
    anomalyAlerts: true,
    forecastAlerts: true,
    thresholdAlerts: true,
    emailNotifications: true,
  });

  useEffect(() => {
    fetchAlerts();
    fetchPreferences();
  }, [filter, typeFilter, orgId]);

  const fetchAlerts = async () => {
    try {
      setIsLoading(true);
      const params = new URLSearchParams();
      if (filter !== "all") params.append("status", filter);
      if (typeFilter !== "all") params.append("type", typeFilter);

      const response = await fetch(`/api/alerts?${params.toString()}`);
      if (!response.ok) throw new Error("Failed to fetch alerts");

      const data = await response.json();
      setAlerts(data.alerts || []);
    } catch (error) {
      console.error("[AlertCenter] Error fetching alerts:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchPreferences = async () => {
    try {
      const response = await fetch("/api/alerts/preferences");
      if (!response.ok) throw new Error("Failed to fetch preferences");

      const data = await response.json();
      setPreferences(data.preferences || preferences);
    } catch (error) {
      console.error("[AlertCenter] Error fetching preferences:", error);
    }
  };

  const savePreferences = async () => {
    try {
      const response = await fetch("/api/alerts/preferences", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(preferences),
      });

      if (!response.ok) throw new Error("Failed to save preferences");
    } catch (error) {
      console.error("[AlertCenter] Error saving preferences:", error);
      alert("Failed to save preferences");
    }
  };

  const dismissAlert = async (alertId: string) => {
    try {
      const response = await fetch(`/api/alerts/${alertId}/dismiss`, {
        method: "POST",
      });

      if (!response.ok) throw new Error("Failed to dismiss alert");

      // Update local state
      setAlerts(prev =>
        prev.map(a => (a.id === alertId ? { ...a, dismissed: true } : a))
      );
    } catch (error) {
      console.error("[AlertCenter] Error dismissing alert:", error);
    }
  };

  const dismissAll = async () => {
    try {
      const response = await fetch("/api/alerts/dismiss-all", {
        method: "POST",
      });

      if (!response.ok) throw new Error("Failed to dismiss all alerts");

      // Update local state
      setAlerts(prev => prev.map(a => ({ ...a, dismissed: true })));
    } catch (error) {
      console.error("[AlertCenter] Error dismissing all alerts:", error);
    }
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

  const getSeverityBadge = (severity: Alert["severity"]): JSX.Element => {
    const styles = {
      critical: "bg-red-100 text-red-800 border-red-300",
      warning: "bg-yellow-100 text-yellow-800 border-yellow-300",
      info: "bg-blue-100 text-blue-800 border-blue-300",
    };

    return (
      <span
        className={`rounded-full border px-2 py-0.5 text-xs font-medium ${styles[severity]}`}
      >
        {severity}
      </span>
    );
  };

  const filteredAlerts = alerts.filter(alert => {
    if (filter === "active" && alert.dismissed) return false;
    if (filter === "dismissed" && !alert.dismissed) return false;
    if (typeFilter !== "all" && alert.type !== typeFilter) return false;
    return true;
  });

  return (
    <div className="mx-auto max-w-4xl rounded-lg bg-white p-6 shadow-lg">
      {/* Header */}
      <div className="mb-6">
        <h1 className="mb-2 text-2xl font-bold text-gray-900">
          🔔 Alert Center
        </h1>
        <p className="text-sm text-gray-600">
          Manage your performance alerts and notification preferences
        </p>
      </div>

      {/* Filters */}
      <div className="mb-6 flex flex-wrap gap-4">
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-700">
            Status
          </label>
          <div className="flex gap-2">
            {(["all", "active", "dismissed"] as AlertFilter[]).map(f => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`rounded px-3 py-1.5 text-sm font-medium transition-colors ${
                  filter === f
                    ? "bg-blue-600 text-white"
                    : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                }`}
              >
                {f.charAt(0).toUpperCase() + f.slice(1)}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-gray-700">
            Type
          </label>
          <select
            value={typeFilter}
            onChange={e => setTypeFilter(e.target.value as AlertTypeFilter)}
            className="rounded border border-gray-300 px-3 py-1.5 text-sm"
          >
            <option value="all">All Types</option>
            <option value="anomaly">Anomalies</option>
            <option value="forecast">Forecasts</option>
            <option value="threshold">Thresholds</option>
            <option value="info">Info</option>
          </select>
        </div>

        {filter === "active" && filteredAlerts.length > 0 && (
          <div className="ml-auto">
            <label className="mb-1 block text-xs font-medium text-gray-700">
              &nbsp;
            </label>
            <button
              onClick={dismissAll}
              className="rounded bg-gray-100 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-200"
            >
              Dismiss All
            </button>
          </div>
        )}
      </div>

      {/* Alert List */}
      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map(i => (
            <div
              key={i}
              className="h-24 animate-pulse rounded bg-gray-100"
            ></div>
          ))}
        </div>
      ) : filteredAlerts.length === 0 ? (
        <div className="py-12 text-center">
          <p className="text-sm text-gray-500">No alerts found</p>
        </div>
      ) : (
        <div className="mb-8 space-y-3">
          {filteredAlerts.map(alert => (
            <div
              key={alert.id}
              className={`rounded-lg border p-4 ${
                alert.dismissed ? "bg-gray-50 opacity-60" : "bg-white"
              }`}
            >
              <div className="flex items-start justify-between">
                <div className="flex flex-1 items-start gap-3">
                  <span className="text-2xl">{getAlertIcon(alert.type)}</span>
                  <div className="flex-1">
                    <div className="mb-1 flex items-center gap-2">
                      <h3 className="text-sm font-semibold">{alert.title}</h3>
                      {getSeverityBadge(alert.severity)}
                    </div>
                    <p className="mb-2 text-sm text-gray-700">
                      {alert.message}
                    </p>
                    <div className="flex items-center gap-4 text-xs text-gray-500">
                      <span>{new Date(alert.timestamp).toLocaleString()}</span>
                      {alert.metric && <span>Metric: {alert.metric}</span>}
                    </div>
                  </div>
                </div>
                {!alert.dismissed && (
                  <button
                    onClick={() => dismissAlert(alert.id)}
                    className="p-1 text-gray-400 hover:text-gray-600"
                  >
                    <svg
                      className="h-5 w-5"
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
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Preferences Section */}
      <div className="border-t pt-6">
        <h2 className="mb-4 text-lg font-semibold text-gray-900">
          ⚙️ Notification Preferences
        </h2>
        <div className="space-y-3">
          <label className="flex cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              checked={preferences.anomalyAlerts}
              onChange={e =>
                setPreferences({
                  ...preferences,
                  anomalyAlerts: e.target.checked,
                })
              }
              className="h-4 w-4 text-blue-600"
            />
            <div>
              <p className="text-sm font-medium">Anomaly Alerts</p>
              <p className="text-xs text-gray-600">
                Get notified of unusual metric changes
              </p>
            </div>
          </label>

          <label className="flex cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              checked={preferences.forecastAlerts}
              onChange={e =>
                setPreferences({
                  ...preferences,
                  forecastAlerts: e.target.checked,
                })
              }
              className="h-4 w-4 text-blue-600"
            />
            <div>
              <p className="text-sm font-medium">Forecast Warnings</p>
              <p className="text-xs text-gray-600">
                Alerts for predicted performance issues
              </p>
            </div>
          </label>

          <label className="flex cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              checked={preferences.thresholdAlerts}
              onChange={e =>
                setPreferences({
                  ...preferences,
                  thresholdAlerts: e.target.checked,
                })
              }
              className="h-4 w-4 text-blue-600"
            />
            <div>
              <p className="text-sm font-medium">Threshold Alerts</p>
              <p className="text-xs text-gray-600">
                Notify when metrics exceed custom thresholds
              </p>
            </div>
          </label>

          <label className="flex cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              checked={preferences.emailNotifications}
              onChange={e =>
                setPreferences({
                  ...preferences,
                  emailNotifications: e.target.checked,
                })
              }
              className="h-4 w-4 text-blue-600"
            />
            <div>
              <p className="text-sm font-medium">Email Notifications</p>
              <p className="text-xs text-gray-600">Receive alerts via email</p>
            </div>
          </label>
        </div>

        <button
          onClick={savePreferences}
          className="mt-4 rounded bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700"
        >
          Save Preferences
        </button>
      </div>
    </div>
  );
};

export default AlertCenter;
