import React from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";

interface ChartData {
  date: string;
  spend: number;
  clicks: number;
  impressions: number;
  ctr: number;
}

interface RawMetricRow {
  Date?: string;
  Spend?: string | number | null;
  Clicks?: string | number | null;
  Impressions?: string | number | null;
}

interface ClientChartsProps {
  rawData: RawMetricRow[];
}

export default function ClientCharts({ rawData }: ClientChartsProps) {
  if (!rawData || rawData.length === 0) {
    return (
      <div
        className="py-8 text-center text-gray-500"
        role="status"
        aria-live="polite"
      >
        No data available for charts
      </div>
    );
  }

  // Process data for charts
  const chartData: ChartData[] = rawData
    .filter((row): row is Required<Pick<RawMetricRow, "Date">> & RawMetricRow =>
      Boolean(row.Date)
    )
    .sort(
      (a, b) =>
        new Date(a.Date ?? "").getTime() - new Date(b.Date ?? "").getTime()
    )
    .map(row => ({
      date: new Date(row.Date ?? "").toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      }),
      spend: Number(row.Spend) || 0,
      clicks: Number(row.Clicks) || 0,
      impressions: Number(row.Impressions) || 0,
      ctr:
        Number(row.Impressions) > 0
          ? ((Number(row.Clicks) || 0) / (Number(row.Impressions) || 1)) * 100
          : 0,
    }));

  return (
    <div
      className="space-y-8"
      role="region"
      aria-label="Performance Charts Section"
    >
      <h3 className="text-lg font-semibold text-gray-900" id="charts-heading">
        📊 Performance Charts
      </h3>

      {/* Spend Chart */}
      <div
        className="rounded-lg border border-gray-200 bg-white p-6"
        role="img"
        aria-label="Line chart showing advertising spend over time"
      >
        <h4
          className="text-md mb-4 font-medium text-gray-900"
          id="spend-chart-title"
        >
          Spend Over Time
        </h4>
        <div className="sr-only">
          Chart data:{" "}
          {chartData
            .map(d => `${d.date}: $${d.spend.toLocaleString()}`)
            .join(", ")}
        </div>
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis
              dataKey="date"
              tick={{ fontSize: 12 }}
              angle={-45}
              textAnchor="end"
              height={80}
            />
            <YAxis
              tick={{ fontSize: 12 }}
              tickFormatter={value => `$${value.toLocaleString()}`}
            />
            <Tooltip
              formatter={(value: number | string) => {
                const numeric = Number(value) || 0;
                return [`$${numeric.toLocaleString()}`, "Spend"];
              }}
              labelStyle={{ color: "#374151" }}
            />
            <Line
              type="monotone"
              dataKey="spend"
              stroke="#3B82F6"
              strokeWidth={3}
              dot={{ fill: "#3B82F6", strokeWidth: 2, r: 4 }}
              activeDot={{ r: 6, stroke: "#3B82F6", strokeWidth: 2 }}
              name="Spend"
              role="graphics-dataline"
              aria-labelledby="spend-chart-title"
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* CTR Chart */}
      <div
        className="rounded-lg border border-gray-200 bg-white p-6"
        role="img"
        aria-label="Line chart showing click-through rate percentage over time"
      >
        <h4
          className="text-md mb-4 font-medium text-gray-900"
          id="ctr-chart-title"
        >
          Click-Through Rate (CTR) Over Time
        </h4>
        <div className="sr-only">
          Chart data:{" "}
          {chartData.map(d => `${d.date}: ${d.ctr.toFixed(2)}%`).join(", ")}
        </div>
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis
              dataKey="date"
              tick={{ fontSize: 12 }}
              angle={-45}
              textAnchor="end"
              height={80}
            />
            <YAxis
              tick={{ fontSize: 12 }}
              tickFormatter={value => `${value.toFixed(2)}%`}
            />
            <Tooltip
              formatter={(value: number | string) => {
                const numeric = Number(value) || 0;
                return [`${numeric.toFixed(2)}%`, "CTR"];
              }}
              labelStyle={{ color: "#374151" }}
            />
            <Line
              type="monotone"
              dataKey="ctr"
              stroke="#10B981"
              strokeWidth={3}
              dot={{ fill: "#10B981", strokeWidth: 2, r: 4 }}
              activeDot={{ r: 6, stroke: "#10B981", strokeWidth: 2 }}
              name="CTR %"
              role="graphics-dataline"
              aria-labelledby="ctr-chart-title"
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* Combined Performance Chart */}
      <div
        className="rounded-lg border border-gray-200 bg-white p-6"
        role="img"
        aria-label="Line chart comparing clicks and impressions over time"
      >
        <h4
          className="text-md mb-4 font-medium text-gray-900"
          id="combined-chart-title"
        >
          Clicks vs Impressions
        </h4>
        <div className="sr-only">
          Chart data:{" "}
          {chartData
            .map(
              d =>
                `${d.date}: ${d.clicks} clicks, ${d.impressions.toLocaleString()} impressions`
            )
            .join(", ")}
        </div>
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis
              dataKey="date"
              tick={{ fontSize: 12 }}
              angle={-45}
              textAnchor="end"
              height={80}
            />
            <YAxis
              tick={{ fontSize: 12 }}
              tickFormatter={value => value.toLocaleString()}
            />
            <Tooltip
              formatter={(value: number | string, name: string) => {
                const numeric = Number(value) || 0;
                return [
                  numeric.toLocaleString(),
                  name === "clicks" ? "Clicks" : "Impressions",
                ];
              }}
              labelStyle={{ color: "#374151" }}
            />
            <Legend
              wrapperStyle={{ paddingTop: "20px" }}
              aria-label="Chart legend"
            />
            <Line
              type="monotone"
              dataKey="clicks"
              stroke="#F59E0B"
              strokeWidth={2}
              dot={{ fill: "#F59E0B", strokeWidth: 2, r: 3 }}
              name="Clicks"
              role="graphics-dataline"
              aria-labelledby="combined-chart-title"
            />
            <Line
              type="monotone"
              dataKey="impressions"
              stroke="#8B5CF6"
              strokeWidth={2}
              dot={{ fill: "#8B5CF6", strokeWidth: 2, r: 3 }}
              name="Impressions"
              role="graphics-dataline"
              aria-labelledby="combined-chart-title"
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
