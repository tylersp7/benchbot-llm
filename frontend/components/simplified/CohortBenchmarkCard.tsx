/**
 * Cohort Benchmark Card
 *
 * Displays anonymized peer comparison data showing how the user
 * compares to similar businesses in their industry.
 *
 * @see docs/ENHANCEMENT_ROADMAP.md - Enhancement #8
 */

import React, { useState } from "react";
import useSWR from "swr";
import {
  type CohortBenchmark,
  type BenchmarkDataPoint,
  formatBenchmarkValue,
  getPercentileBadge,
  getMetricConfig,
} from "@/lib/server/cohort-benchmarking";

const fetcher = (url: string) => fetch(url).then(r => r.json());

/**
 * Performance score colors
 */
const SCORE_COLORS = {
  "Top Performer": "from-green-500 to-emerald-500",
  "Above Average": "from-blue-500 to-cyan-500",
  Average: "from-gray-400 to-gray-500",
  "Below Average": "from-yellow-500 to-orange-500",
  "Needs Improvement": "from-red-500 to-pink-500",
};

/**
 * Visual progress bar for percentile
 */
const PercentileBar: React.FC<{
  percentile: number;
  metric: BenchmarkDataPoint;
}> = ({ percentile, metric }) => {
  const config = getMetricConfig(metric.metric);
  const badge = getPercentileBadge(percentile);

  return (
    <div className="relative">
      <div className="mb-1 flex items-center justify-between">
        <span className="text-sm font-medium text-gray-700">
          {config.label}
        </span>
        <span
          className={`rounded-full border px-2 py-0.5 text-xs ${badge.color}`}
        >
          {badge.icon} {badge.label}
        </span>
      </div>
      <div className="flex items-center gap-3">
        <div className="h-2 flex-grow rounded-full bg-gray-200">
          <div
            className={`h-2 rounded-full transition-all duration-500 ${
              percentile >= 60
                ? "bg-green-500"
                : percentile >= 40
                  ? "bg-blue-500"
                  : percentile >= 20
                    ? "bg-yellow-500"
                    : "bg-red-500"
            }`}
            style={{ width: `${Math.min(percentile, 100)}%` }}
          />
        </div>
        <span className="w-20 text-right text-sm font-bold text-gray-900">
          {formatBenchmarkValue(metric.userValue, metric.metric)}
        </span>
      </div>
      <div className="mt-1 flex justify-between text-xs text-gray-400">
        <span>
          Industry median:{" "}
          {formatBenchmarkValue(metric.industryMedian, metric.metric)}
        </span>
        <span>
          {metric.deltaPercent >= 0 ? "+" : ""}
          {metric.deltaPercent.toFixed(0)}% vs median
        </span>
      </div>
    </div>
  );
};

/**
 * Single metric comparison card
 */
const MetricCard: React.FC<{ metric: BenchmarkDataPoint }> = ({ metric }) => {
  const config = getMetricConfig(metric.metric);
  const badge = getPercentileBadge(metric.percentile);
  const isGood = metric.trend === "above";
  const isBad = metric.trend === "below";

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4">
      <div className="mb-2 flex items-start justify-between">
        <div>
          <p className="text-xs uppercase tracking-wide text-gray-500">
            {config.label}
          </p>
          <p className="mt-1 text-2xl font-bold text-gray-900">
            {formatBenchmarkValue(metric.userValue, metric.metric)}
          </p>
        </div>
        <span className={`text-2xl`}>{badge.icon}</span>
      </div>

      <div className="mt-3 flex items-center gap-2">
        <span
          className={`rounded px-2 py-1 text-xs font-medium ${
            isGood
              ? "bg-green-100 text-green-700"
              : isBad
                ? "bg-red-100 text-red-700"
                : "bg-gray-100 text-gray-600"
          }`}
        >
          {isGood ? "↑ Above" : isBad ? "↓ Below" : "→ At"} avg
        </span>
        <span className="text-xs text-gray-500">
          Median: {formatBenchmarkValue(metric.industryMedian, metric.metric)}
        </span>
      </div>
    </div>
  );
};

/**
 * Main Cohort Benchmark Card component
 */
export const CohortBenchmarkCard: React.FC<{
  className?: string;
  displayMode?: "compact" | "detailed";
}> = ({ className = "", displayMode = "compact" }) => {
  const [showAll, setShowAll] = useState(false);

  const { data, error, isLoading } = useSWR<{
    ok: boolean;
    data: CohortBenchmark;
  }>(
    "/api/dashboard/cohort-benchmarks",
    fetcher,
    { refreshInterval: 300000 } // Refresh every 5 minutes
  );

  if (isLoading) {
    return (
      <div
        className={`rounded-xl border border-gray-200 bg-white p-6 ${className}`}
      >
        <div className="animate-pulse">
          <div className="mb-4 h-6 w-1/3 rounded bg-gray-200"></div>
          <div className="mb-4 h-32 rounded bg-gray-100"></div>
          <div className="space-y-3">
            <div className="h-16 rounded bg-gray-100"></div>
            <div className="h-16 rounded bg-gray-100"></div>
          </div>
        </div>
      </div>
    );
  }

  if (error || !data?.ok || !data?.data) {
    return (
      <div
        className={`rounded-xl border border-gray-200 bg-white p-6 ${className}`}
      >
        <div className="text-center text-gray-500">
          <p>Unable to load benchmark data</p>
        </div>
      </div>
    );
  }

  const benchmark = data.data;
  const displayMetrics = showAll
    ? benchmark.metrics
    : benchmark.metrics.slice(0, 4);
  const hasMore = benchmark.metrics.length > 4;

  return (
    <div
      className={`overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm ${className}`}
    >
      {/* Header with overall score */}
      <div
        className={`bg-gradient-to-r px-6 py-5 ${
          SCORE_COLORS[benchmark.overallPerformance.label]
        } text-white`}
      >
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-semibold">Industry Benchmark</h3>
            <p className="text-sm opacity-90">
              Compared to {benchmark.sampleSize.toLocaleString()}{" "}
              {benchmark.industryLabel} businesses
            </p>
          </div>
          <div className="text-right">
            <div className="text-4xl font-bold">
              {benchmark.overallPerformance.score}
            </div>
            <div className="text-sm opacity-90">
              {benchmark.overallPerformance.label}
            </div>
          </div>
        </div>
        <p className="mt-3 text-sm opacity-90">
          {benchmark.overallPerformance.summary}
        </p>
      </div>

      {/* Metrics section */}
      <div className="p-6">
        {displayMode === "compact" ? (
          // Compact: Progress bars
          <div className="space-y-5">
            {displayMetrics.map(metric => (
              <PercentileBar
                key={metric.metric}
                percentile={metric.percentile}
                metric={metric}
              />
            ))}
          </div>
        ) : (
          // Detailed: Cards grid
          <div className="grid grid-cols-2 gap-3">
            {displayMetrics.map(metric => (
              <MetricCard key={metric.metric} metric={metric} />
            ))}
          </div>
        )}

        {hasMore && (
          <button
            onClick={() => setShowAll(!showAll)}
            className="mt-4 text-sm font-medium text-blue-600 hover:text-blue-700"
          >
            {showAll
              ? "Show fewer metrics"
              : `Show ${benchmark.metrics.length - 4} more metrics`}
          </button>
        )}
      </div>

      {/* Strengths and opportunities */}
      {(benchmark.strengths.length > 0 ||
        benchmark.opportunities.length > 0) && (
        <div className="border-t border-gray-100 bg-gray-50 px-6 py-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {benchmark.strengths.length > 0 && (
              <div>
                <h4 className="mb-2 flex items-center gap-1 text-sm font-semibold text-gray-700">
                  <span className="text-green-500">💪</span> Strengths
                </h4>
                <ul className="space-y-1">
                  {benchmark.strengths.map((strength, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2 text-sm text-gray-600"
                    >
                      <span className="mt-0.5 text-green-500">✓</span>
                      <span>{strength}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {benchmark.opportunities.length > 0 && (
              <div>
                <h4 className="mb-2 flex items-center gap-1 text-sm font-semibold text-gray-700">
                  <span className="text-blue-500">🎯</span> Opportunities
                </h4>
                <ul className="space-y-1">
                  {benchmark.opportunities.map((opp, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2 text-sm text-gray-600"
                    >
                      <span className="mt-0.5 text-blue-500">→</span>
                      <span>{opp}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Footer */}
      <div className="border-t border-gray-100 bg-gray-50 px-6 py-3 text-center text-xs text-gray-400">
        Last updated: {benchmark.lastUpdated} • Based on anonymized industry
        data
      </div>
    </div>
  );
};

export default CohortBenchmarkCard;
