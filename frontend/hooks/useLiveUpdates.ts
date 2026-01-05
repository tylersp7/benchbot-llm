/**
 * useLiveUpdates Hook
 *
 * React hook for consuming Server-Sent Events (SSE) from the dashboard stream.
 * Provides real-time metric updates, alerts, and connection status.
 */

import { useState, useEffect, useCallback, useRef } from "react";

export interface LiveMetrics {
  spend: number;
  leads: number;
  costPerLead: number;
  roas: number;
  deltaFromLastHour: {
    spend: number;
    leads: number;
  };
}

export interface LiveAlert {
  id: string;
  severity: "info" | "warning" | "critical";
  message: string;
  metric?: string;
  value?: number;
  threshold?: number;
  timestamp: string;
}

export interface RefreshEvent {
  source: string;
  recordsUpdated: number;
  timestamp: string;
}

export interface LiveUpdateState {
  connected: boolean;
  connecting: boolean;
  metrics: LiveMetrics | null;
  alerts: LiveAlert[];
  lastRefresh: RefreshEvent | null;
  lastUpdated: Date | null;
  error: string | null;
}

export interface UseLiveUpdatesOptions {
  enabled?: boolean;
  onMetricsUpdate?: (metrics: LiveMetrics) => void;
  onAlert?: (alert: LiveAlert) => void;
  onRefresh?: (event: RefreshEvent) => void;
  onError?: (error: string) => void;
  maxAlerts?: number;
}

export function useLiveUpdates(
  options: UseLiveUpdatesOptions = {}
): LiveUpdateState & {
  reconnect: () => void;
  disconnect: () => void;
  dismissAlert: (alertId: string) => void;
} {
  const {
    enabled = true,
    onMetricsUpdate,
    onAlert,
    onRefresh,
    onError,
    maxAlerts = 10,
  } = options;

  const [state, setState] = useState<LiveUpdateState>({
    connected: false,
    connecting: false,
    metrics: null,
    alerts: [],
    lastRefresh: null,
    lastUpdated: null,
    error: null,
  });

  const eventSourceRef = useRef<EventSource | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const reconnectAttempts = useRef(0);
  const maxReconnectAttempts = 5;

  const connect = useCallback(() => {
    if (typeof window === "undefined") return;
    if (eventSourceRef.current?.readyState === EventSource.OPEN) return;

    setState(prev => ({ ...prev, connecting: true, error: null }));

    const es = new EventSource("/api/stream/dashboard-updates");
    eventSourceRef.current = es;

    es.onopen = () => {
      setState(prev => ({ ...prev, connected: true, connecting: false }));
      reconnectAttempts.current = 0;
    };

    es.onerror = () => {
      setState(prev => ({
        ...prev,
        connected: false,
        connecting: false,
        error: "Connection lost",
      }));

      es.close();

      // Attempt reconnection with exponential backoff
      if (reconnectAttempts.current < maxReconnectAttempts) {
        const delay = Math.min(
          1000 * Math.pow(2, reconnectAttempts.current),
          30000
        );
        reconnectAttempts.current++;

        reconnectTimeoutRef.current = setTimeout(() => {
          if (enabled) connect();
        }, delay);
      } else {
        onError?.("Unable to connect after multiple attempts");
      }
    };

    // Handle connected event
    es.addEventListener("connected", (event: MessageEvent) => {
      try {
        const data = JSON.parse(event.data);
        console.log("[SSE] Connected:", data);
      } catch (e) {
        // Ignore parse errors
      }
    });

    // Handle metrics updates
    es.addEventListener("metrics", (event: MessageEvent) => {
      try {
        const { data } = JSON.parse(event.data);
        setState(prev => ({
          ...prev,
          metrics: data,
          lastUpdated: new Date(),
        }));
        onMetricsUpdate?.(data);
      } catch (e) {
        console.error("[SSE] Failed to parse metrics:", e);
      }
    });

    // Handle alerts
    es.addEventListener("alert", (event: MessageEvent) => {
      try {
        const { data, timestamp } = JSON.parse(event.data);
        const alert: LiveAlert = { ...data, timestamp };

        setState(prev => ({
          ...prev,
          alerts: [alert, ...prev.alerts].slice(0, maxAlerts),
        }));
        onAlert?.(alert);
      } catch (e) {
        console.error("[SSE] Failed to parse alert:", e);
      }
    });

    // Handle refresh events
    es.addEventListener("refresh", (event: MessageEvent) => {
      try {
        const { data, timestamp } = JSON.parse(event.data);
        const refreshEvent: RefreshEvent = { ...data, timestamp };

        setState(prev => ({
          ...prev,
          lastRefresh: refreshEvent,
        }));
        onRefresh?.(refreshEvent);
      } catch (e) {
        console.error("[SSE] Failed to parse refresh:", e);
      }
    });

    // Handle error events
    es.addEventListener("error", (event: MessageEvent) => {
      try {
        const { message } = JSON.parse(event.data);
        setState(prev => ({ ...prev, error: message }));
        onError?.(message);
      } catch (e) {
        // Standard error, handled by onerror
      }
    });
  }, [enabled, onMetricsUpdate, onAlert, onRefresh, onError, maxAlerts]);

  const disconnect = useCallback(() => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
    }
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
    setState(prev => ({ ...prev, connected: false, connecting: false }));
  }, []);

  const reconnect = useCallback(() => {
    reconnectAttempts.current = 0;
    disconnect();
    connect();
  }, [connect, disconnect]);

  const dismissAlert = useCallback((alertId: string) => {
    setState(prev => ({
      ...prev,
      alerts: prev.alerts.filter(a => a.id !== alertId),
    }));
  }, []);

  // Connect on mount if enabled
  useEffect(() => {
    if (enabled) {
      connect();
    }

    return () => {
      disconnect();
    };
  }, [enabled, connect, disconnect]);

  return {
    ...state,
    reconnect,
    disconnect,
    dismissAlert,
  };
}

export default useLiveUpdates;
