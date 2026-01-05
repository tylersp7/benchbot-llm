import React, { useState, useEffect } from "react";

/**
 * BenchmarkComparisonWidget
 * Displays industry benchmarks and peer comparisons for key metrics
 * Shows where the organization stands relative to industry averages
 */

interface BenchmarkData {
  metric: string;
  yourValue: number;
  industryAverage: number;
  topPerformer: number;
  percentile: number; // Where you rank (0-100)
  trend: "above" | "below" | "on-par";
  unit: string; // '$', '%', 'x', etc.
}

interface BenchmarkComparisonWidgetProps {
  orgId?: string;
  industry?: string;
  compact?: boolean;
}

export const BenchmarkComparisonWidget: React.FC<
  BenchmarkComparisonWidgetProps
> = ({ orgId, industry = "General", compact = false }) => {
  const [benchmarks, setBenchmarks] = useState<BenchmarkData[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchBenchmarks = async () => {
      try {
        setIsLoading(true);
        const response = await fetch(
          `/api/benchmarks/comparison?industry=${encodeURIComponent(industry)}`
        );

        if (!response.ok) {
          throw new Error("Failed to fetch benchmark data");
        }

        const data = await response.json();
        setBenchmarks(data.benchmarks || []);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unknown error");
      } finally {
        setIsLoading(false);
      }
    };

    fetchBenchmarks();
  }, [industry, orgId]);

  const getPercentileColor = (percentile: number): string => {
    if (percentile >= 75) return "bg-green-100 text-green-800 border-green-200";
    if (percentile >= 50) return "bg-blue-100 text-blue-800 border-blue-200";
    if (percentile >= 25)
      return "bg-yellow-100 text-yellow-800 border-yellow-200";
    return "bg-red-100 text-red-800 border-red-200";
  };

  const getPercentileLabel = (percentile: number): string => {
    if (percentile >= 75) return "Top Quartile";
    if (percentile >= 50) return "Above Average";
    if (percentile >= 25) return "Below Average";
    return "Bottom Quartile";
  };

  const getTrendIcon = (trend: BenchmarkData["trend"]): string => {
    switch (trend) {
      case "above":
        return "📈";
      case "below":
        return "📉";
      case "on-par":
        return "➡️";
    }
  };

  const formatValue = (value: number, unit: string): string => {
    if (unit === "%") {
      return `${value.toFixed(1)}%`;
    }
    if (unit === "$") {
      return `$${value.toLocaleString()}`;
    }
    if (unit === "x") {
      return `${value.toFixed(2)}x`;
    }
    return value.toLocaleString();
  };

  if (isLoading) {
    return (
      <div className="rounded-lg bg-white p-6 shadow">
        <div className="animate-pulse space-y-4">
          <div className="h-6 w-48 rounded bg-gray-200"></div>
          <div className="h-20 rounded bg-gray-200"></div>
          <div className="h-20 rounded bg-gray-200"></div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-6">
        <p className="text-sm text-red-800">
          <span className="font-semibold">Error:</span> {error}
        </p>
      </div>
    );
  }

  if (compact) {
    return (
      <div className="rounded-lg bg-white p-4 shadow">
        <h3 className="mb-3 text-base font-semibold text-gray-900">
          📊 Industry Benchmarks
        </h3>
        <div className="space-y-2">
          {benchmarks.slice(0, 3).map((benchmark, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between text-sm"
            >
              <span className="text-gray-700">{benchmark.metric}</span>
              <div className="flex items-center gap-2">
                <span className="font-medium">
                  {formatValue(benchmark.yourValue, benchmark.unit)}
                </span>
                <span
                  className={`rounded px-2 py-0.5 text-xs ${getPercentileColor(benchmark.percentile)}`}
                >
                  {getPercentileLabel(benchmark.percentile)}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-lg bg-white p-6 shadow">
      <div className="mb-6">
        <h2 className="mb-2 text-xl font-bold text-gray-900">
          📊 Industry Benchmark Comparison
        </h2>
        <p className="text-sm text-gray-600">
          See how you stack up against {industry} industry standards
        </p>
      </div>

      <div className="space-y-6">
        {benchmarks.map((benchmark, idx) => (
          <div
            key={idx}
            className="rounded-lg border border-gray-200 p-4 transition-shadow hover:shadow-md"
          >
            {/* Metric Header */}
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h3 className="font-semibold text-gray-900">
                  {benchmark.metric}
                </h3>
                <span className="text-lg">{getTrendIcon(benchmark.trend)}</span>
              </div>
              <span
                className={`rounded-full border px-3 py-1 text-xs font-medium ${getPercentileColor(benchmark.percentile)}`}
              >
                {getPercentileLabel(benchmark.percentile)} (
                {benchmark.percentile}th percentile)
              </span>
            </div>

            {/* Comparison Bars */}
            <div className="space-y-3">
              {/* Your Performance */}
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-sm font-medium text-gray-700">
                    Your Performance
                  </span>
                  <span className="text-sm font-bold text-gray-900">
                    {formatValue(benchmark.yourValue, benchmark.unit)}
                  </span>
                </div>
                <div className="h-3 w-full rounded-full bg-gray-200">
                  <div
                    className="h-3 rounded-full bg-blue-600 transition-all"
                    style={{
                      width: `${Math.min((benchmark.yourValue / benchmark.topPerformer) * 100, 100)}%`,
                    }}
                  ></div>
                </div>
              </div>

              {/* Industry Average */}
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-sm text-gray-600">
                    Industry Average
                  </span>
                  <span className="text-sm text-gray-700">
                    {formatValue(benchmark.industryAverage, benchmark.unit)}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-gray-200">
                  <div
                    className="h-2 rounded-full bg-gray-400"
                    style={{
                      width: `${Math.min((benchmark.industryAverage / benchmark.topPerformer) * 100, 100)}%`,
                    }}
                  ></div>
                </div>
              </div>

              {/* Top Performer */}
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-sm text-gray-600">Top Performer</span>
                  <span className="text-sm text-gray-700">
                    {formatValue(benchmark.topPerformer, benchmark.unit)}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-gray-200">
                  <div className="h-2 w-full rounded-full bg-green-500"></div>
                </div>
              </div>
            </div>

            {/* Gap Analysis */}
            <div className="mt-3 border-t border-gray-100 pt-3">
              <p className="text-xs text-gray-600">
                {benchmark.trend === "above" ? (
                  <span className="text-green-700">
                    ✓ You're{" "}
                    {(
                      (benchmark.yourValue / benchmark.industryAverage - 1) *
                      100
                    ).toFixed(1)}
                    % above industry average
                  </span>
                ) : benchmark.trend === "below" ? (
                  <span className="text-red-700">
                    ⚠ You're{" "}
                    {(
                      (1 - benchmark.yourValue / benchmark.industryAverage) *
                      100
                    ).toFixed(1)}
                    % below industry average
                  </span>
                ) : (
                  <span className="text-blue-700">
                    ➡ You're on par with industry average
                  </span>
                )}
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* Summary Card */}
      <div className="mt-6 rounded-lg border border-blue-200 bg-blue-50 p-4">
        <h4 className="mb-2 font-semibold text-blue-900">
          📈 Overall Performance
        </h4>
        <p className="text-sm text-blue-800">
          You're performing{" "}
          <span className="font-bold">
            {benchmarks.filter(b => b.trend === "above").length} out of{" "}
            {benchmarks.length}
          </span>{" "}
          metrics above industry average. Focus on underperforming areas for
          maximum impact.
        </p>
      </div>
    </div>
  );
};

export default BenchmarkComparisonWidget;
