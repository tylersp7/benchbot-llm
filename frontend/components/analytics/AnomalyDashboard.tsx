"use client";

import React, { useState, useEffect } from "react";
import { track } from "@/lib/analytics";

interface Anomaly {
  metric: string;
  date: string;
  value: number;
  expectedValue: number;
  deviation: number;
  anomalyType: string;
  severity: "critical" | "warning" | "info";
  score: number;
  algorithm: string;
  context?: Record<string, unknown>;
}

interface AnomalySummary {
  critical: number;
  warning: number;
  info: number;
  total: number;
}

const SeverityBadge = ({ severity }: { severity: Anomaly["severity"] }) => {
  const config = {
    critical: {
      label: "Critical",
      color: "bg-red-100 text-red-700 border-red-200",
    },
    warning: {
      label: "Warning",
      color: "bg-amber-100 text-amber-700 border-amber-200",
    },
    info: { label: "Info", color: "bg-blue-100 text-blue-700 border-blue-200" },
  }[severity];

  return (
    <span
      className={`rounded border px-2 py-1 text-xs font-medium ${config.color}`}
    >
      {config.label}
    </span>
  );
};

const AnomalyTypeBadge = ({ type }: { type: string }) => {
  const icons: Record<string, string> = {
    spike: "^",
    drop: "v",
    trend_break: "~",
    outlier: "o",
    pattern_deviation: "*",
  };

  return (
    <span className="rounded bg-gray-100 px-2 py-1 text-xs text-gray-600">
      {icons[type] || "?"} {type.replace("_", " ")}
    </span>
  );
};

const AnomalyCard = ({ anomaly }: { anomaly: Anomaly }) => {
  const deviationColor =
    anomaly.deviation > 0 ? "text-green-600" : "text-red-600";
  const deviationPrefix = anomaly.deviation > 0 ? "+" : "";

  return (
    <div className="rounded-lg border bg-white p-4 transition-shadow hover:shadow-md">
      <div className="mb-3 flex items-start justify-between">
        <div>
          <h4 className="font-semibold capitalize text-gray-900">
            {anomaly.metric.replace("_", " ")}
          </h4>
          <p className="text-sm text-gray-500">{anomaly.date}</p>
        </div>
        <SeverityBadge severity={anomaly.severity} />
      </div>

      <div className="mb-3 grid grid-cols-3 gap-4">
        <div>
          <p className="text-xs text-gray-500">Actual</p>
          <p className="font-semibold text-gray-900">
            {anomaly.value.toLocaleString(undefined, {
              maximumFractionDigits: 2,
            })}
          </p>
        </div>
        <div>
          <p className="text-xs text-gray-500">Expected</p>
          <p className="font-medium text-gray-600">
            {anomaly.expectedValue.toLocaleString(undefined, {
              maximumFractionDigits: 2,
            })}
          </p>
        </div>
        <div>
          <p className="text-xs text-gray-500">Deviation</p>
          <p className={`font-semibold ${deviationColor}`}>
            {deviationPrefix}
            {anomaly.deviation.toFixed(1)}%
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between border-t pt-3">
        <AnomalyTypeBadge type={anomaly.anomalyType} />
        <div className="flex items-center gap-2">
          <span className="text-xs text-gray-500">Score: {anomaly.score}</span>
          <span className="text-xs text-gray-400">({anomaly.algorithm})</span>
        </div>
      </div>
    </div>
  );
};

const SummaryCards = ({ summary }: { summary: AnomalySummary }) => (
  <div className="mb-6 grid grid-cols-4 gap-4">
    <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-center">
      <p className="text-2xl font-bold text-red-700">{summary.critical}</p>
      <p className="text-sm text-red-600">Critical</p>
    </div>
    <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-center">
      <p className="text-2xl font-bold text-amber-700">{summary.warning}</p>
      <p className="text-sm text-amber-600">Warnings</p>
    </div>
    <div className="rounded-lg border border-blue-200 bg-blue-50 p-4 text-center">
      <p className="text-2xl font-bold text-blue-700">{summary.info}</p>
      <p className="text-sm text-blue-600">Info</p>
    </div>
    <div className="rounded-lg border border-gray-200 bg-gray-50 p-4 text-center">
      <p className="text-2xl font-bold text-gray-700">{summary.total}</p>
      <p className="text-sm text-gray-600">Total</p>
    </div>
  </div>
);

export const AnomalyDashboard = () => {
  const [anomalies, setAnomalies] = useState<Anomaly[]>([]);
  const [summary, setSummary] = useState<AnomalySummary>({
    critical: 0,
    warning: 0,
    info: 0,
    total: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<{
    severity?: Anomaly["severity"];
    metric?: string;
  }>({});
  const [isRunning, setIsRunning] = useState(false);

  useEffect(() => {
    fetchAnomalies();
  }, [filter]);

  const fetchAnomalies = async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams();
      if (filter.severity) params.set("severity", filter.severity);
      if (filter.metric) params.set("metric", filter.metric);

      const response = await fetch(`/api/analytics/anomalies?${params}`);
      if (!response.ok) throw new Error("Failed to load anomalies");

      const data = await response.json();
      setAnomalies(data.data.anomalies);
      setSummary(data.data.summary);
      track("anomaly_dashboard_viewed", { count: data.data.summary.total });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "An unexpected error occurred"
      );
    } finally {
      setIsLoading(false);
    }
  };

  const runDetection = async () => {
    setIsRunning(true);
    try {
      const response = await fetch("/api/analytics/anomalies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sensitivity: "medium" }),
      });

      if (!response.ok) throw new Error("Detection failed");

      await fetchAnomalies();
      track("anomaly_detection_triggered");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "An unexpected error occurred"
      );
    } finally {
      setIsRunning(false);
    }
  };

  const uniqueMetrics = [...new Set(anomalies.map(a => a.metric))];

  if (isLoading && anomalies.length === 0) {
    return (
      <div className="p-6">
        <div className="animate-pulse space-y-4">
          <div className="h-8 w-1/4 rounded bg-gray-200"></div>
          <div className="grid grid-cols-4 gap-4">
            {[1, 2, 3, 4].map(i => (
              <div key={i} className="h-24 rounded bg-gray-200"></div>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-4">
            {[1, 2, 3, 4].map(i => (
              <div key={i} className="h-40 rounded bg-gray-200"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">
            Anomaly Detection
          </h2>
          <p className="text-sm text-gray-500">
            ML-powered detection of unusual patterns in your metrics
          </p>
        </div>
        <button
          onClick={runDetection}
          disabled={isRunning}
          className="rounded-lg bg-blue-600 px-4 py-2 text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {isRunning ? "Analyzing..." : "Run Detection"}
        </button>
      </div>

      {error && (
        <div className="rounded border border-red-200 bg-red-50 p-4 text-red-700">
          {error}
          <button
            onClick={() => setError(null)}
            className="ml-2 text-red-500 hover:text-red-700"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Summary */}
      <SummaryCards summary={summary} />

      {/* Filters */}
      <div className="flex items-center gap-4">
        <select
          value={filter.severity || ""}
          onChange={e =>
            setFilter({
              ...filter,
              severity: (e.target.value as Anomaly["severity"]) || undefined,
            })
          }
          className="rounded border px-3 py-2 text-sm"
        >
          <option value="">All Severities</option>
          <option value="critical">Critical</option>
          <option value="warning">Warning</option>
          <option value="info">Info</option>
        </select>

        <select
          value={filter.metric || ""}
          onChange={e =>
            setFilter({ ...filter, metric: e.target.value || undefined })
          }
          className="rounded border px-3 py-2 text-sm"
        >
          <option value="">All Metrics</option>
          {uniqueMetrics.map(m => (
            <option key={m} value={m}>
              {m.replace("_", " ")}
            </option>
          ))}
        </select>

        {(filter.severity || filter.metric) && (
          <button
            onClick={() => setFilter({})}
            className="text-sm text-blue-600 hover:text-blue-800"
          >
            Clear filters
          </button>
        )}
      </div>

      {/* Anomaly List */}
      {anomalies.length === 0 ? (
        <div className="rounded-lg border border-green-200 bg-green-50 p-8 text-center">
          <div className="mb-2 text-4xl">All good!</div>
          <p className="text-green-700">
            No anomalies detected in your recent data.
          </p>
          <p className="mt-2 text-sm text-green-600">
            Run detection to analyze the latest metrics.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {anomalies.map((anomaly, idx) => (
            <AnomalyCard
              key={`${anomaly.metric}-${anomaly.date}-${idx}`}
              anomaly={anomaly}
            />
          ))}
        </div>
      )}

      {/* Algorithm Info */}
      <div className="mt-6 rounded-lg bg-gray-50 p-4">
        <h3 className="mb-2 font-medium text-gray-900">Detection Algorithms</h3>
        <div className="grid grid-cols-2 gap-4 text-sm md:grid-cols-4">
          <div>
            <p className="font-medium text-gray-700">Z-Score</p>
            <p className="text-gray-500">Statistical outlier detection</p>
          </div>
          <div>
            <p className="font-medium text-gray-700">IQR</p>
            <p className="text-gray-500">Interquartile range method</p>
          </div>
          <div>
            <p className="font-medium text-gray-700">Moving Average</p>
            <p className="text-gray-500">Trend deviation analysis</p>
          </div>
          <div>
            <p className="font-medium text-gray-700">Isolation Forest</p>
            <p className="text-gray-500">ML pattern isolation</p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AnomalyDashboard;
