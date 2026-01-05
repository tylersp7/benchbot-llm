/**
 * AccuracyTrendChart
 *
 * Displays forecast accuracy (sMAPE) over time with a benchmark reference line.
 * Uses Recharts for visualization.
 */

import React from "react";
import {
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
  Area,
  ComposedChart,
} from "recharts";
import type { AccuracyMetricPoint } from "@/types/accuracy-report";

interface AccuracyTrendChartProps {
  dataPoints: AccuracyMetricPoint[];
  targetSmape: number;
  className?: string;
}

/**
 * Format date for chart display
 */
function formatDate(dateStr: string): string {
  const date = new Date(dateStr);
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/**
 * Custom tooltip for the chart
 */
function CustomTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ value: number; dataKey: string }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;

  const smape = payload.find(p => p.dataKey === "smape")?.value;
  const coverage = payload.find(p => p.dataKey === "intervalCoverage")?.value;

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-3 shadow-lg">
      <p className="text-sm font-medium text-gray-900">{label}</p>
      <div className="mt-1 space-y-1">
        {smape !== undefined && (
          <p className="text-sm text-gray-600">
            sMAPE: <span className="font-medium">{smape.toFixed(1)}%</span>
          </p>
        )}
        {coverage !== undefined && (
          <p className="text-sm text-gray-600">
            Coverage:{" "}
            <span className="font-medium">{coverage.toFixed(1)}%</span>
          </p>
        )}
      </div>
    </div>
  );
}

export function AccuracyTrendChart({
  dataPoints,
  targetSmape,
  className = "",
}: AccuracyTrendChartProps) {
  if (!dataPoints || dataPoints.length === 0) {
    return (
      <div
        className={`rounded-lg bg-gray-50 py-12 text-center text-gray-500 ${className}`}
        role="status"
        aria-live="polite"
      >
        No accuracy data available for this period
      </div>
    );
  }

  // Transform data for chart
  const chartData = dataPoints.map(point => ({
    ...point,
    date: formatDate(point.date),
    fullDate: point.date,
  }));

  // Calculate Y-axis domain (with some padding)
  const maxSmape = Math.max(...dataPoints.map(p => p.smape), targetSmape + 5);
  const yDomain = [0, Math.ceil(maxSmape / 10) * 10];

  return (
    <div
      className={`rounded-lg border border-gray-200 bg-white p-6 ${className}`}
      role="img"
      aria-label="Line chart showing forecast accuracy (sMAPE) over time"
    >
      <div className="mb-4 flex items-center justify-between">
        <h4
          className="text-md font-medium text-gray-900"
          id="accuracy-chart-title"
        >
          Accuracy Trend (sMAPE)
        </h4>
        <span className="text-xs text-gray-500">Lower is better</span>
      </div>

      {/* Screen reader description */}
      <div className="sr-only">
        Chart data:{" "}
        {chartData
          .map(d => `${d.date}: ${d.smape.toFixed(1)}% sMAPE`)
          .join(", ")}
      </div>

      <ResponsiveContainer width="100%" height={300}>
        <ComposedChart data={chartData}>
          <defs>
            <linearGradient id="smapeGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.1} />
              <stop offset="95%" stopColor="#3B82F6" stopOpacity={0} />
            </linearGradient>
          </defs>

          <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />

          <XAxis
            dataKey="date"
            tick={{ fontSize: 12, fill: "#6B7280" }}
            tickLine={{ stroke: "#E5E7EB" }}
            axisLine={{ stroke: "#E5E7EB" }}
          />

          <YAxis
            domain={yDomain}
            tick={{ fontSize: 12, fill: "#6B7280" }}
            tickLine={{ stroke: "#E5E7EB" }}
            axisLine={{ stroke: "#E5E7EB" }}
            tickFormatter={value => `${value}%`}
            label={{
              value: "sMAPE %",
              angle: -90,
              position: "insideLeft",
              style: { textAnchor: "middle", fill: "#6B7280", fontSize: 12 },
            }}
          />

          <Tooltip content={<CustomTooltip />} />

          {/* Target reference line */}
          <ReferenceLine
            y={targetSmape}
            stroke="#10B981"
            strokeDasharray="5 5"
            strokeWidth={2}
            label={{
              value: `Target: ${targetSmape}%`,
              position: "right",
              fill: "#10B981",
              fontSize: 11,
            }}
          />

          {/* Area under the line for visual effect */}
          <Area
            type="monotone"
            dataKey="smape"
            stroke="transparent"
            fill="url(#smapeGradient)"
          />

          {/* Main sMAPE line */}
          <Line
            type="monotone"
            dataKey="smape"
            stroke="#3B82F6"
            strokeWidth={2}
            dot={{ fill: "#3B82F6", strokeWidth: 2, r: 4 }}
            activeDot={{ r: 6, stroke: "#3B82F6", strokeWidth: 2 }}
            name="sMAPE"
            aria-labelledby="accuracy-chart-title"
          />
        </ComposedChart>
      </ResponsiveContainer>

      {/* Legend */}
      <div className="mt-4 flex items-center justify-center gap-6 text-sm">
        <div className="flex items-center gap-2">
          <div className="h-3 w-3 rounded-full bg-blue-500" />
          <span className="text-gray-600">sMAPE</span>
        </div>
        <div className="flex items-center gap-2">
          <div
            className="h-0.5 w-4 bg-emerald-500"
            style={{ borderStyle: "dashed" }}
          />
          <span className="text-gray-600">Target ({targetSmape}%)</span>
        </div>
      </div>
    </div>
  );
}

export default AccuracyTrendChart;
