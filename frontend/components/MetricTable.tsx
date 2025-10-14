import React from "react";
import type { MetricReliability, DataReadiness } from "../lib/report-dto";

interface MetricDelta {
  label: string;
  current: number;
  previous: number;
  pct_change?: number;
  definition?: string;
  confidence?: string;
  trend_direction?: string;
  confidence_score?: number;
  confidence_factors?: string[];
  methodology?: {
    formula: string;
    adjustments?: string;
    why_it_matters?: string;
  };
  sample_size?: number;
  adjusted_value?: number;
  stability_index?: number;
  recent_change?: number;
  anomaly_count?: number;
  reliability?: MetricReliability;
  // Spec #3: Zero-Lead Handling fields
  readiness?: DataReadiness;
  suppressed?: boolean;
  suppressedReason?: string;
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

const getConfidenceBadge = (
  confidence?: string,
  score?: number
): JSX.Element | null => {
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
      {`${labels[confidence as keyof typeof labels] || confidence}${
        score !== undefined ? ` (${score})` : ""
      }`}
    </span>
  );
};

const DERIVED_SUPPRESSION_METRICS = new Set(["CPL", "CVR", "CPA", "CPC", "CPM"]);

const reliabilityLevelStyles: Record<
  NonNullable<MetricReliability["reasons"][number]>["level"],
  string
> = {
  info: "border-blue-200 bg-blue-50 text-blue-800",
  caution: "border-amber-200 bg-amber-50 text-amber-800",
  critical: "border-red-200 bg-red-50 text-red-800",
};

const reliabilityLevelIcons: Record<
  NonNullable<MetricReliability["reasons"][number]>["level"],
  string
> = {
  info: "ℹ️",
  caution: "⚠️",
  critical: "⛔",
};

function renderReliability(reliability?: MetricReliability): JSX.Element | null {
  if (!reliability || reliability.reasons.length === 0) {
    return null;
  }

  return (
    <div className="mt-2 space-y-1 text-xs">
      {reliability.reasons.map((reason, index) => {
        const classes = reliabilityLevelStyles[reason.level] ?? "border-gray-200 bg-gray-50 text-gray-700";
        const icon = reliabilityLevelIcons[reason.level] ?? "ℹ️";
        return (
          <div
            key={`${reason.code}-${index}`}
            className={`rounded-md border px-2 py-1 leading-snug ${classes}`}
            role="status"
            aria-label={`${reason.level} reliability warning`}
          >
            <span className="mr-1">{icon}</span>
            <span className="font-medium">{reason.message}</span>
          </div>
        );
      })}
      {reliability.minSampleNote && (
        <div className="text-gray-600">{reliability.minSampleNote}</div>
      )}
    </div>
  );
}

export default function MetricTable({ metrics }: MetricTableProps) {
  return (
    <div
      className="w-full"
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
            // SPEC #3: Use backend suppression flags instead of deriving from reliability
            const suppressValues = metric.suppressed ?? false;
            const isGatheringData = metric.readiness === "gathering" && metric.current === 0;

            const currentDisplay = suppressValues
              ? "N/A"
              : isGatheringData
                ? "—"
                : formatValue(metric.label, metric.current);
            const previousDisplay = suppressValues
              ? "N/A"
              : formatValue(metric.label, metric.previous);
            const changeDisplay = suppressValues ? "N/A" : formatDelta(metric.pct_change);
            const changeColor = suppressValues ? "text-gray-400" : deltaColor;
            const trendSymbol = suppressValues ? "→" : trendIcon;

            return (
              <tr
                key={index}
                className="border-b transition-colors hover:bg-gray-50"
                role="row"
              >
                <td className="p-3 align-top" scope="row">
                  <div className="flex items-start gap-2">
                    <span className="font-medium text-gray-900">
                      {metric.label}
                    </span>
                    {(metric.definition || metric.methodology || metric.suppressedReason) && (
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
                          className="invisible absolute left-0 z-10 mt-1 max-w-sm rounded-lg bg-gray-900 p-3 text-xs text-white shadow-lg group-hover:visible"
                          role="tooltip"
                        >
                          {/* SPEC #3: Show suppression reason first if present */}
                          {metric.suppressedReason && (
                            <div className="mb-2 rounded bg-amber-900 p-2 font-semibold text-amber-100">
                              ⚠️ {metric.suppressedReason}
                            </div>
                          )}
                          {metric.definition && (
                            <div className="font-semibold">{metric.definition}</div>
                          )}
                          {metric.methodology && (
                            <div className="mt-2 space-y-1 text-gray-200">
                              <div>
                                <span className="font-semibold text-white">
                                  Formula:
                                </span>{" "}
                                {metric.methodology.formula}
                              </div>
                              {metric.methodology.adjustments && (
                                <div>
                                  <span className="font-semibold text-white">
                                    Adjustments:
                                  </span>{" "}
                                  {metric.methodology.adjustments}
                                </div>
                              )}
                              {metric.methodology.why_it_matters && (
                                <div>
                                  <span className="font-semibold text-white">
                                    Why it matters:
                                  </span>{" "}
                                  {metric.methodology.why_it_matters}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                  {/* SPEC #3: Show "Gathering data" sublabel for zero-value primary metrics */}
                  {isGatheringData && (
                    <div className="mt-1 text-xs text-amber-700">
                      Gathering data
                    </div>
                  )}
                  {metric.sample_size !== undefined && (
                    <div className="mt-1 text-xs text-gray-500">
                      Sample size: {metric.sample_size.toLocaleString()}
                    </div>
                  )}
                  {renderReliability(metric.reliability)}
                </td>
                <td className="p-3 text-right font-mono text-gray-900">
                  <div>{currentDisplay}</div>
                  {metric.adjusted_value !== undefined && (
                    <div className="mt-1 text-xs text-gray-500">
                      Smoothed: {formatValue(metric.label, metric.adjusted_value)}
                    </div>
                  )}
                </td>
                <td className="p-3 text-right font-mono text-gray-600">
                  {previousDisplay}
                </td>
                <td className={`p-3 text-right font-semibold ${changeColor}`}>
                  <span className="inline-flex items-center gap-1">
                    <span
                      role="img"
                      aria-label={`Trend: ${metric.trend_direction || "flat"}`}
                    >
                      {trendSymbol}
                    </span>
                    <span
                      aria-label={`Change: ${changeDisplay}`}
                    >
                      {changeDisplay}
                    </span>
                  </span>
                </td>
                <td className="p-3 text-center align-top">
                  <div className="flex flex-col items-center gap-1 text-xs text-gray-500">
                    {getConfidenceBadge(metric.confidence, metric.confidence_score)}
                    {metric.confidence_factors && metric.confidence_factors.length > 0 && (
                      <ul className="max-w-xs space-y-1 text-left leading-snug">
                        {metric.confidence_factors.slice(0, 3).map((factor, factorIndex) => (
                          <li key={factorIndex}>{factor}</li>
                        ))}
                      </ul>
                    )}
                    {metric.stability_index !== undefined && (
                      <div>
                        Stability: ±{Math.abs(metric.stability_index).toFixed(1)}%
                      </div>
                    )}
                    {metric.recent_change !== undefined && (
                      <div>
                        Recent Δ: {metric.recent_change >= 0 ? "+" : "-"}
                        {Math.abs(metric.recent_change).toFixed(1)}%
                      </div>
                    )}
                    {metric.anomaly_count !== undefined && metric.anomaly_count > 0 && (
                      <div>Anomalies: {metric.anomaly_count}</div>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
