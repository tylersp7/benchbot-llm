import React from "react";

interface MetricDelta {
  label: string;
  current: number;
  previous: number;
  pct_change?: number;
  definition?: string;
  confidence?: string;
  trend_direction?: string;
}

interface MetricTableProps {
  metrics: MetricDelta[];
}

// Metric formatting helpers
const formatValue = (label: string, value: number): string => {
  const currencyMetrics = ["Spend", "CPL", "CPA", "CPC", "CPM"];
  const percentMetrics = ["CTR", "CVR"];

  if (currencyMetrics.includes(label)) {
    return `$${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  if (percentMetrics.includes(label)) {
    return `${(value * 100).toFixed(2)}%`;
  }

  return value.toLocaleString();
};

const formatDelta = (pct_change?: number): string => {
  if (!pct_change && pct_change !== 0) return "N/A";
  const sign = pct_change >= 0 ? "+" : "";
  return `${sign}${pct_change.toFixed(1)}%`;
};

const getDeltaColor = (label: string, trend_direction?: string): string => {
  const costMetrics = ["CPL", "CPA", "CPC", "CPM"];

  if (trend_direction === "up") {
    // For cost metrics, up is bad (red), for volume metrics, up is good (green)
    return costMetrics.includes(label) ? "text-red-600" : "text-green-600";
  } else if (trend_direction === "down") {
    // For cost metrics, down is good (green), for volume metrics, down is bad (red)
    return costMetrics.includes(label) ? "text-green-600" : "text-red-600";
  }

  return "text-gray-600";
};

const getTrendIcon = (label: string, trend_direction?: string): string => {
  if (trend_direction === "up") return "↑";
  if (trend_direction === "down") return "↓";
  return "→";
};

const getConfidenceBadge = (confidence?: string): JSX.Element | null => {
  if (!confidence) return null;

  const colors = {
    high: "bg-green-100 text-green-800",
    medium: "bg-yellow-100 text-yellow-800",
    low: "bg-red-100 text-red-800",
  };

  const labels = {
    high: "High confidence",
    medium: "Medium confidence",
    low: "⚠️ Low confidence",
  };

  const ariaLabels = {
    high: "High confidence level",
    medium: "Medium confidence level",
    low: "Low confidence level, sample size warning",
  };

  return (
    <span
      className={`rounded px-2 py-1 text-xs ${colors[confidence as keyof typeof colors] || ""}`}
      role="status"
      aria-label={
        ariaLabels[confidence as keyof typeof ariaLabels] || confidence
      }
    >
      {labels[confidence as keyof typeof labels] || confidence}
    </span>
  );
};

export default function MetricTable({ metrics }: MetricTableProps) {
  return (
    <div
      className="overflow-x-auto"
      role="region"
      aria-label="Key Performance Indicators Table"
    >
      <table
        className="w-full table-auto border-collapse"
        role="table"
        aria-label="Performance metrics comparison table"
      >
        <caption className="sr-only">
          Performance metrics comparing current period to previous period with
          percentage changes and confidence levels
        </caption>
        <thead>
          <tr className="border-b bg-gray-50" role="row">
            <th
              className="p-3 text-left font-semibold text-gray-700"
              scope="col"
            >
              Metric
            </th>
            <th
              className="p-3 text-right font-semibold text-gray-700"
              scope="col"
            >
              Current
            </th>
            <th
              className="p-3 text-right font-semibold text-gray-700"
              scope="col"
            >
              Previous
            </th>
            <th
              className="p-3 text-right font-semibold text-gray-700"
              scope="col"
            >
              Change
            </th>
            <th
              className="p-3 text-center font-semibold text-gray-700"
              scope="col"
            >
              Confidence
            </th>
          </tr>
        </thead>
        <tbody>
          {metrics.map((metric, index) => {
            const deltaColor = getDeltaColor(
              metric.label,
              metric.trend_direction
            );
            const trendIcon = getTrendIcon(
              metric.label,
              metric.trend_direction
            );

            return (
              <tr
                key={index}
                className="border-b transition-colors hover:bg-gray-50"
                role="row"
              >
                <td className="p-3" scope="row">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-gray-900">
                      {metric.label}
                    </span>
                    {metric.definition && (
                      <div className="group relative">
                        <span
                          className="cursor-help text-sm text-gray-400"
                          tabIndex={0}
                          role="button"
                          aria-label={`Information about ${metric.label}`}
                          aria-describedby={`def-${index}`}
                        >
                          ⓘ
                        </span>
                        <div
                          id={`def-${index}`}
                          className="invisible absolute left-0 z-10 mt-1 max-w-xs rounded-lg bg-gray-900 p-2 text-xs text-white shadow-lg group-hover:visible"
                          role="tooltip"
                        >
                          {metric.definition}
                        </div>
                      </div>
                    )}
                  </div>
                </td>
                <td className="p-3 text-right font-mono text-gray-900">
                  {formatValue(metric.label, metric.current)}
                </td>
                <td className="p-3 text-right font-mono text-gray-600">
                  {formatValue(metric.label, metric.previous)}
                </td>
                <td className={`p-3 text-right font-semibold ${deltaColor}`}>
                  <span className="inline-flex items-center gap-1">
                    <span
                      role="img"
                      aria-label={`Trend: ${metric.trend_direction || "flat"}`}
                    >
                      {trendIcon}
                    </span>
                    <span
                      aria-label={`Change: ${formatDelta(metric.pct_change)}`}
                    >
                      {formatDelta(metric.pct_change)}
                    </span>
                  </span>
                </td>
                <td className="p-3 text-center">
                  {getConfidenceBadge(metric.confidence)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
