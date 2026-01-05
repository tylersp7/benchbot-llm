/**
 * Alerts View (Mobile)
 *
 * Tab view for Smart Alerts with swipeable cards.
 * Shows all active alerts with expandable details.
 */

import React, { useState, useEffect } from "react";
import { MobileWidgetCard } from "../MobileWidgetCard";

interface Alert {
  id: string;
  type: "warning" | "success" | "info" | "critical";
  title: string;
  message: string;
  timestamp: string;
  actionLabel?: string;
  actionUrl?: string;
  isRead: boolean;
}

interface AlertsViewProps {
  onAlertCountChange?: (count: number) => void;
}

/**
 * Alert type icons
 */
const AlertIcon: React.FC<{ type: Alert["type"] }> = ({ type }) => {
  const iconMap = {
    critical: (
      <svg
        className="h-5 w-5 text-red-500"
        fill="currentColor"
        viewBox="0 0 20 20"
      >
        <path
          fillRule="evenodd"
          d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.28 7.22a.75.75 0 00-1.06 1.06L8.94 10l-1.72 1.72a.75.75 0 101.06 1.06L10 11.06l1.72 1.72a.75.75 0 101.06-1.06L11.06 10l1.72-1.72a.75.75 0 00-1.06-1.06L10 8.94 8.28 7.22z"
          clipRule="evenodd"
        />
      </svg>
    ),
    warning: (
      <svg
        className="h-5 w-5 text-amber-500"
        fill="currentColor"
        viewBox="0 0 20 20"
      >
        <path
          fillRule="evenodd"
          d="M8.485 2.495c.673-1.167 2.357-1.167 3.03 0l6.28 10.875c.673 1.167-.17 2.625-1.516 2.625H3.72c-1.347 0-2.189-1.458-1.515-2.625L8.485 2.495zM10 5a.75.75 0 01.75.75v3.5a.75.75 0 01-1.5 0v-3.5A.75.75 0 0110 5zm0 9a1 1 0 100-2 1 1 0 000 2z"
          clipRule="evenodd"
        />
      </svg>
    ),
    success: (
      <svg
        className="h-5 w-5 text-green-500"
        fill="currentColor"
        viewBox="0 0 20 20"
      >
        <path
          fillRule="evenodd"
          d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.857-9.809a.75.75 0 00-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 10-1.06 1.061l2.5 2.5a.75.75 0 001.137-.089l4-5.5z"
          clipRule="evenodd"
        />
      </svg>
    ),
    info: (
      <svg
        className="h-5 w-5 text-blue-500"
        fill="currentColor"
        viewBox="0 0 20 20"
      >
        <path
          fillRule="evenodd"
          d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a.75.75 0 000 1.5h.253a.25.25 0 01.244.304l-.459 2.066A1.75 1.75 0 0010.747 15H11a.75.75 0 000-1.5h-.253a.25.25 0 01-.244-.304l.459-2.066A1.75 1.75 0 009.253 9H9z"
          clipRule="evenodd"
        />
      </svg>
    ),
  };

  return iconMap[type];
};

/**
 * Individual alert card
 */
const AlertCard: React.FC<{
  alert: Alert;
  onDismiss: (id: string) => void;
  onAction?: (alert: Alert) => void;
}> = ({ alert, onDismiss, onAction }) => {
  const bgColors = {
    critical: "bg-red-50 border-red-200",
    warning: "bg-amber-50 border-amber-200",
    success: "bg-green-50 border-green-200",
    info: "bg-blue-50 border-blue-200",
  };

  return (
    <div
      className={`rounded-xl border p-4 ${bgColors[alert.type]} ${alert.isRead ? "opacity-75" : ""}`}
    >
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex-shrink-0">
          <AlertIcon type={alert.type} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-sm font-medium text-gray-900">{alert.title}</h3>
            <button
              onClick={() => onDismiss(alert.id)}
              className="-m-1 flex-shrink-0 p-1 text-gray-400 hover:text-gray-600"
              aria-label="Dismiss alert"
            >
              <svg
                className="h-4 w-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </button>
          </div>
          <p className="mt-1 text-sm text-gray-600">{alert.message}</p>
          <div className="mt-3 flex items-center justify-between">
            <span className="text-xs text-gray-500">{alert.timestamp}</span>
            {alert.actionLabel && (
              <button
                onClick={() => onAction?.(alert)}
                className="flex min-h-touch items-center text-xs font-medium text-primary-brand active:text-primary-brand-dark"
              >
                {alert.actionLabel} →
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * Empty state
 */
const EmptyState: React.FC = () => (
  <div className="px-4 py-12 text-center">
    <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-gray-100">
      <svg
        className="h-8 w-8 text-gray-400"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={1.5}
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0"
        />
      </svg>
    </div>
    <h3 className="mb-1 font-semibold text-gray-900">All caught up!</h3>
    <p className="text-sm text-gray-500">No active alerts at the moment.</p>
  </div>
);

/**
 * Alerts View Component
 */
export const AlertsView: React.FC<AlertsViewProps> = ({
  onAlertCountChange,
}) => {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchAlerts = async () => {
      try {
        const response = await fetch("/api/dashboard/smart-alerts");
        if (!response.ok) throw new Error("Failed to fetch alerts");
        const data = await response.json();

        // Transform API response to Alert format
        const transformedAlerts: Alert[] = (data.alerts || []).map(
          (alert: any, idx: number) => ({
            id: alert.id || `alert-${idx}`,
            type:
              alert.severity === "high"
                ? "critical"
                : alert.severity === "low"
                  ? "info"
                  : "warning",
            title: alert.title,
            message: alert.message,
            timestamp: alert.timestamp || "Just now",
            actionLabel: alert.actionLabel,
            actionUrl: alert.actionUrl,
            isRead: false,
          })
        );

        setAlerts(transformedAlerts);
        onAlertCountChange?.(transformedAlerts.filter(a => !a.isRead).length);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "An unexpected error occurred"
        );
      } finally {
        setIsLoading(false);
      }
    };

    fetchAlerts();
  }, [onAlertCountChange]);

  const handleDismiss = (id: string) => {
    setAlerts(prev => prev.filter(a => a.id !== id));
    onAlertCountChange?.(alerts.filter(a => a.id !== id && !a.isRead).length);
  };

  const handleAction = (alert: Alert) => {
    // Mark as read
    setAlerts(prev =>
      prev.map(a => (a.id === alert.id ? { ...a, isRead: true } : a))
    );

    if (alert.actionUrl) {
      window.location.href = alert.actionUrl;
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-3">
        {[1, 2, 3].map(i => (
          <div key={i} className="animate-pulse rounded-xl bg-white p-4">
            <div className="flex gap-3">
              <div className="h-5 w-5 rounded-full bg-gray-200" />
              <div className="flex-1">
                <div className="mb-2 h-4 w-3/4 rounded bg-gray-200" />
                <div className="h-3 w-full rounded bg-gray-200" />
              </div>
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <MobileWidgetCard title="Alerts" subtitle="Something went wrong">
        <div className="py-6 text-center">
          <p className="mb-3 text-sm text-red-600">{error}</p>
          <button
            onClick={() => window.location.reload()}
            className="text-sm font-medium text-primary-brand"
          >
            Retry
          </button>
        </div>
      </MobileWidgetCard>
    );
  }

  if (alerts.length === 0) {
    return <EmptyState />;
  }

  const unreadCount = alerts.filter(a => !a.isRead).length;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-gray-500">
            Active Alerts
          </h2>
          {unreadCount > 0 && (
            <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-red-500 px-1.5 text-xs font-medium text-white">
              {unreadCount}
            </span>
          )}
        </div>
        {alerts.length > 0 && (
          <button
            onClick={() => setAlerts([])}
            className="flex min-h-touch items-center text-xs text-gray-500"
          >
            Clear all
          </button>
        )}
      </div>

      {/* Alerts list */}
      <div className="space-y-3">
        {alerts.map(alert => (
          <AlertCard
            key={alert.id}
            alert={alert}
            onDismiss={handleDismiss}
            onAction={handleAction}
          />
        ))}
      </div>
    </div>
  );
};

export default AlertsView;
