/**
 * AccuracyReportHeader
 *
 * Header component for the accuracy report page with controls for
 * date range, metric selection, and export actions.
 */

import React from "react";
import type { AccuracyMetric, AccuracySummary } from "@/types/accuracy-report";

interface AccuracyReportHeaderProps {
  orgName: string;
  selectedMetric: AccuracyMetric;
  selectedWindow: number;
  summary: AccuracySummary | null;
  onMetricChange: (metric: AccuracyMetric) => void;
  onWindowChange: (days: number) => void;
  onExportPdf: () => void;
  onSendEmail: () => void;
  isExporting?: boolean;
  isSending?: boolean;
}

const METRICS: { value: AccuracyMetric; label: string }[] = [
  { value: "leads", label: "Leads" },
  { value: "conversions", label: "Conversions" },
  { value: "revenue", label: "Revenue" },
];

const WINDOWS = [
  { value: 30, label: "30 days" },
  { value: 60, label: "60 days" },
  { value: 90, label: "90 days" },
];

/**
 * Get trend icon and color
 */
function getTrendDisplay(trend: string): {
  icon: string;
  color: string;
  label: string;
} {
  switch (trend) {
    case "improving":
      return { icon: "↑", color: "text-green-600", label: "Improving" };
    case "declining":
      return { icon: "↓", color: "text-red-600", label: "Declining" };
    default:
      return { icon: "→", color: "text-gray-600", label: "Stable" };
  }
}

/**
 * Get badge styles
 */
function getBadgeStyles(badge: string): string {
  switch (badge) {
    case "good":
      return "bg-green-100 text-green-800 border-green-200";
    case "fair":
      return "bg-yellow-100 text-yellow-800 border-yellow-200";
    case "poor":
      return "bg-red-100 text-red-800 border-red-200";
    default:
      return "bg-gray-100 text-gray-800 border-gray-200";
  }
}

export function AccuracyReportHeader({
  orgName,
  selectedMetric,
  selectedWindow,
  summary,
  onMetricChange,
  onWindowChange,
  onExportPdf,
  onSendEmail,
  isExporting = false,
  isSending = false,
}: AccuracyReportHeaderProps) {
  const trend = summary ? getTrendDisplay(summary.trend) : null;

  return (
    <div className="space-y-4">
      {/* Title Row */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            Forecast Accuracy Report
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            {orgName} &bull; Last {selectedWindow} days
          </p>
        </div>

        {/* Export Buttons */}
        <div className="flex gap-2">
          <button
            onClick={onExportPdf}
            disabled={isExporting || !summary}
            className="inline-flex items-center rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isExporting ? (
              <>
                <svg
                  className="-ml-1 mr-2 h-4 w-4 animate-spin text-gray-500"
                  fill="none"
                  viewBox="0 0 24 24"
                >
                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                  />
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                  />
                </svg>
                Exporting...
              </>
            ) : (
              <>
                <svg
                  className="-ml-1 mr-2 h-4 w-4"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                  />
                </svg>
                Export PDF
              </>
            )}
          </button>

          <button
            onClick={onSendEmail}
            disabled={isSending || !summary}
            className="inline-flex items-center rounded-md border border-transparent bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSending ? (
              <>
                <svg
                  className="-ml-1 mr-2 h-4 w-4 animate-spin text-white"
                  fill="none"
                  viewBox="0 0 24 24"
                >
                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                  />
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                  />
                </svg>
                Sending...
              </>
            ) : (
              <>
                <svg
                  className="-ml-1 mr-2 h-4 w-4"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
                  />
                </svg>
                Send Email
              </>
            )}
          </button>
        </div>
      </div>

      {/* Controls Row */}
      <div className="flex flex-col gap-4 rounded-lg border border-gray-200 bg-white p-4 sm:flex-row sm:items-center">
        {/* Window Selector */}
        <div className="flex items-center gap-2">
          <span className="text-sm text-gray-500">Period:</span>
          <div className="flex rounded-md shadow-sm">
            {WINDOWS.map(window => (
              <button
                key={window.value}
                onClick={() => onWindowChange(window.value)}
                className={`border px-3 py-1.5 text-sm font-medium ${
                  selectedWindow === window.value
                    ? "z-10 border-blue-500 bg-blue-50 text-blue-700"
                    : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
                } ${window.value === 30 ? "rounded-l-md" : ""} ${
                  window.value === 90 ? "rounded-r-md" : ""
                } ${window.value !== 30 ? "-ml-px" : ""}`}
              >
                {window.label}
              </button>
            ))}
          </div>
        </div>

        {/* Metric Tabs */}
        <div className="flex items-center gap-2 sm:ml-auto">
          <span className="text-sm text-gray-500">Metric:</span>
          <div className="flex gap-1">
            {METRICS.map(metric => (
              <button
                key={metric.value}
                onClick={() => onMetricChange(metric.value)}
                className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                  selectedMetric === metric.value
                    ? "bg-gray-900 text-white"
                    : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                }`}
              >
                {metric.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Summary Card */}
      {summary && (
        <div className="rounded-lg border border-gray-200 bg-white p-4">
          <div className="flex flex-wrap items-center gap-4 sm:gap-8">
            {/* Current Accuracy */}
            <div>
              <p className="text-sm text-gray-500">Current Accuracy (sMAPE)</p>
              <div className="mt-1 flex items-center gap-2">
                <span className="text-2xl font-bold text-gray-900">
                  {(100 - summary.currentSmape).toFixed(1)}%
                </span>
                <span
                  className={`inline-flex items-center rounded border px-2 py-0.5 text-xs font-medium ${getBadgeStyles(
                    summary.badge
                  )}`}
                >
                  {summary.badge.charAt(0).toUpperCase() +
                    summary.badge.slice(1)}
                </span>
              </div>
            </div>

            {/* Trend */}
            {trend && (
              <div>
                <p className="text-sm text-gray-500">Trend</p>
                <div className="mt-1 flex items-center gap-1">
                  <span className={`text-xl font-bold ${trend.color}`}>
                    {trend.icon}
                  </span>
                  <span className={`text-lg font-medium ${trend.color}`}>
                    {trend.label}
                  </span>
                </div>
              </div>
            )}

            {/* Coverage */}
            <div>
              <p className="text-sm text-gray-500">Interval Coverage</p>
              <p className="mt-1 text-lg font-semibold text-gray-900">
                {summary.avgIntervalCoverage.toFixed(1)}%
              </p>
            </div>

            {/* Sample Count */}
            <div>
              <p className="text-sm text-gray-500">Total Samples</p>
              <p className="mt-1 text-lg font-semibold text-gray-900">
                {summary.sampleCount.toLocaleString()}
              </p>
            </div>

            {/* Change */}
            {summary.smapeChange !== undefined && (
              <div>
                <p className="text-sm text-gray-500">Change</p>
                <p
                  className={`mt-1 text-lg font-semibold ${
                    summary.smapeChange < 0
                      ? "text-green-600"
                      : summary.smapeChange > 0
                        ? "text-red-600"
                        : "text-gray-600"
                  }`}
                >
                  {summary.smapeChange > 0 ? "+" : ""}
                  {summary.smapeChange.toFixed(1)}%
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default AccuracyReportHeader;
