/**
 * Live Updates Indicator
 *
 * Shows real-time connection status and live metric updates.
 * Can be added to any dashboard header.
 */

import React, { useState } from 'react';
import { useLiveUpdates, type LiveAlert, type LiveMetrics } from '@/hooks/useLiveUpdates';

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
  className = '',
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
    if (!date) return 'Never';
    return date.toLocaleTimeString();
  };

  const formatCurrency = (value: number) =>
    `$${value.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;

  const _formatDelta = (value: number) => {
    const sign = value > 0 ? '+' : '';
    return `${sign}${value.toFixed(1)}%`;
  };

  return (
    <div className={`relative ${className}`}>
      {/* Status Indicator Button */}
      <button
        onClick={() => setShowPanel(!showPanel)}
        className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${
          connected
            ? 'bg-green-100 text-green-700 hover:bg-green-200'
            : connecting
            ? 'bg-yellow-100 text-yellow-700 hover:bg-yellow-200'
            : 'bg-red-100 text-red-700 hover:bg-red-200'
        }`}
        aria-label={`Live updates ${connected ? 'connected' : 'disconnected'}`}
      >
        {/* Pulsing dot */}
        <span className="relative flex h-2 w-2">
          {connected && (
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75" />
          )}
          <span
            className={`relative inline-flex rounded-full h-2 w-2 ${
              connected ? 'bg-green-500' : connecting ? 'bg-yellow-500' : 'bg-red-500'
            }`}
          />
        </span>

        {connecting ? 'Connecting...' : connected ? 'Live' : 'Offline'}

        {/* Unread alerts badge */}
        {alerts.length > 0 && (
          <span className="bg-red-500 text-white text-xs rounded-full px-1.5 py-0.5 min-w-[20px] text-center">
            {alerts.length}
          </span>
        )}
      </button>

      {/* Dropdown Panel */}
      {showPanel && (
        <div className="absolute right-0 mt-2 w-80 bg-white rounded-lg shadow-lg border border-gray-200 z-50">
          {/* Header */}
          <div className="px-4 py-3 border-b border-gray-200 flex items-center justify-between">
            <h3 className="text-sm font-medium text-gray-900">Live Dashboard</h3>
            {!connected && (
              <button
                onClick={reconnect}
                className="text-xs text-indigo-600 hover:text-indigo-700 font-medium"
              >
                Reconnect
              </button>
            )}
          </div>

          {/* Error Message */}
          {error && (
            <div className="px-4 py-2 bg-red-50 text-sm text-red-600 border-b border-red-100">
              {error}
            </div>
          )}

          {/* Live Metrics */}
          {showMetrics && metrics && (
            <div className="px-4 py-3 border-b border-gray-200">
              <h4 className="text-xs font-medium text-gray-500 uppercase mb-2">Live Metrics</h4>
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
                <MetricCard label="Cost/Lead" value={formatCurrency(metrics.costPerLead)} />
                <MetricCard label="ROAS" value={`${metrics.roas.toFixed(2)}x`} />
              </div>
              <p className="text-xs text-gray-400 mt-2">
                Updated: {formatTime(lastUpdated)}
              </p>
            </div>
          )}

          {/* Alerts */}
          {showAlerts && (
            <div className="px-4 py-3">
              <h4 className="text-xs font-medium text-gray-500 uppercase mb-2">Recent Alerts</h4>
              {alerts.length === 0 ? (
                <p className="text-sm text-gray-400">No recent alerts</p>
              ) : (
                <div className="space-y-2 max-h-40 overflow-y-auto">
                  {alerts.map((alert) => (
                    <AlertItem key={alert.id} alert={alert} onDismiss={dismissAlert} />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Footer */}
          <div className="px-4 py-2 bg-gray-50 border-t border-gray-200 rounded-b-lg">
            <p className="text-xs text-gray-500">
              {connected
                ? 'Receiving real-time updates'
                : 'Updates paused - reconnect to resume'}
            </p>
          </div>
        </div>
      )}

      {/* Click outside to close */}
      {showPanel && (
        <div className="fixed inset-0 z-40" onClick={() => setShowPanel(false)} />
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
  <div className="bg-gray-50 rounded p-2">
    <p className="text-xs text-gray-500">{label}</p>
    <p className="text-sm font-semibold text-gray-900">{value}</p>
    {delta !== undefined && (
      <p
        className={`text-xs ${
          delta > 0 ? 'text-green-600' : delta < 0 ? 'text-red-600' : 'text-gray-400'
        }`}
      >
        {delta > 0 ? '+' : ''}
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
    info: 'bg-blue-50 border-blue-200 text-blue-700',
    warning: 'bg-yellow-50 border-yellow-200 text-yellow-700',
    critical: 'bg-red-50 border-red-200 text-red-700',
  };

  return (
    <div
      className={`relative p-2 rounded border text-sm ${severityColors[alert.severity]}`}
    >
      <button
        onClick={() => onDismiss(alert.id)}
        className="absolute top-1 right-1 text-gray-400 hover:text-gray-600"
        aria-label="Dismiss alert"
      >
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
      <p className="pr-6">{alert.message}</p>
      <p className="text-xs opacity-75 mt-1">
        {new Date(alert.timestamp).toLocaleTimeString()}
      </p>
    </div>
  );
};

export default LiveUpdatesIndicator;
