/**
 * ForecastingInsights Component - Displays forecasting data and strategic recommendations
 *
 * REASONING:
 * Provides comprehensive visualization of forecasting results including trend projections,
 * industry benchmarks, and strategic insights. Transforms forecasting data into actionable
 * business intelligence for marketing decision makers.
 *
 * DESIGN DECISIONS:
 * - Tabbed interface for organized information display
 * - Color-coded performance indicators for quick assessment
 * - Interactive charts for trend visualization
 * - Strategic recommendations with time-based action plans
 */

import React, { useState } from "react";
import {
  ForecastingResult,
  TrendProjection,
  IndustryBenchmark,
  ForecastInsight,
} from "../lib/forecasting";
import { AccuracyChip } from "./AccuracyChip";
import { ConfidenceBadge } from "./ConfidenceBadge";
import {
  ForecastAccuracySummary,
  ConfidenceCalibration,
} from "../lib/forecast-accuracy-types";
import type { DataReadiness } from "../lib/report-dto";
import DisclaimerCallout from "./DisclaimerCallout";
import { DISCLAIMERS } from "../lib/copy";

interface ForecastingInsightsProps {
  forecastingData: ForecastingResult;
  globalReadiness?: DataReadiness;
  className?: string;
}

export const ForecastingInsights: React.FC<ForecastingInsightsProps> = ({
  forecastingData,
  globalReadiness,
  className = "",
}) => {
  const [activeTab, setActiveTab] = useState<
    "trends" | "benchmarks" | "insights" | "opportunities"
  >("trends");

  // SPEC #3: Check if forecasts should show readiness warning
  const showReadinessWarning =
    globalReadiness === "gathering" || globalReadiness === "limited";

  const getConfidenceColor = (confidence: number): string => {
    if (confidence >= 0.8) return "text-green-600 bg-green-50 border-green-200";
    if (confidence >= 0.6)
      return "text-yellow-600 bg-yellow-50 border-yellow-200";
    return "text-red-600 bg-red-50 border-red-200";
  };

  const getConfidenceLabel = (confidence: number): string => {
    if (confidence >= 0.8) return "High";
    if (confidence >= 0.6) return "Medium";
    return "Low";
  };

  const getTrendIcon = (direction: string): string => {
    switch (direction) {
      case "increasing":
        return "📈";
      case "decreasing":
        return "📉";
      default:
        return "➡️";
    }
  };

  const getPerformanceColor = (assessment: string): string => {
    switch (assessment) {
      case "excellent":
        return "text-green-600 bg-green-50 border-green-200";
      case "good":
        return "text-blue-600 bg-blue-50 border-blue-200";
      case "average":
        return "text-yellow-600 bg-yellow-50 border-yellow-200";
      default:
        return "text-red-600 bg-red-50 border-red-200";
    }
  };

  const getInsightIcon = (type: string): string => {
    switch (type) {
      case "opportunity":
        return "🚀";
      case "warning":
        return "⚠️";
      default:
        return "📊";
    }
  };

  const renderTrendProjections = () => {
    // Get accuracy summaries from forecasting data (if available)
    const accuracySummaries: Record<string, ForecastAccuracySummary> =
      (forecastingData as any).accuracy_summaries || {};

    return (
      <div className="space-y-6">
        {/* SPEC #3: Readiness warning callout */}
        {showReadinessWarning && (
          <div
            className={`rounded-lg border-l-4 p-4 ${
              globalReadiness === "gathering"
                ? "border-amber-400 bg-amber-50"
                : "border-yellow-400 bg-yellow-50"
            }`}
            role="status"
            aria-live="polite"
          >
            <div className="flex">
              <div className="flex-shrink-0">
                <span className="text-2xl" role="img" aria-label="info">
                  ℹ️
                </span>
              </div>
              <div className="ml-3">
                <h3
                  className={`text-sm font-medium ${
                    globalReadiness === "gathering"
                      ? "text-amber-900"
                      : "text-yellow-900"
                  }`}
                >
                  {globalReadiness === "gathering"
                    ? "Early Projection"
                    : "Limited Sample Data"}
                </h3>
                <div
                  className={`mt-1 text-sm ${
                    globalReadiness === "gathering"
                      ? "text-amber-800"
                      : "text-yellow-800"
                  }`}
                >
                  {globalReadiness === "gathering"
                    ? "Insufficient current-period samples; forecasts shown for planning only. Confidence capped at 60% until more data is collected."
                    : "Small sample sizes detected; forecasts may change as more data accumulates. Interpret projections with caution."}
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-semibold text-gray-900">
            Trend Projections
          </h3>
          <div
            className={`rounded-full border px-3 py-1 text-sm font-medium ${
              forecastingData.overall_trend === "positive"
                ? "border-green-200 bg-green-50 text-green-600"
                : forecastingData.overall_trend === "negative"
                  ? "border-red-200 bg-red-50 text-red-600"
                  : "border-gray-200 bg-gray-50 text-gray-600"
            }`}
          >
            Overall Trend: {forecastingData.overall_trend}
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {forecastingData.trend_projections.map((projection, index) => {
            // Extract accuracy data for this projection
            const metricName = projection.metric_name.toLowerCase();
            const horizonMatch = projection.period.match(/(\d+)_day/);
            const horizonDays = horizonMatch ? parseInt(horizonMatch[1], 10) : null;
            const accuracyKey = horizonDays
              ? `${metricName}_${horizonDays}`
              : null;
            const accuracySummary = accuracyKey
              ? accuracySummaries[accuracyKey]
              : null;
            const confidenceCal = (projection as any)
              .confidenceCal as ConfidenceCalibration | undefined;

            return (
              <div
                key={index}
                className="rounded-lg border border-gray-200 bg-white p-4 transition-shadow hover:shadow-md"
              >
                <div className="mb-3 flex items-center justify-between">
                  <h4 className="font-medium text-gray-900">
                    {projection.metric_name}
                  </h4>
                  <span className="text-2xl">
                    {getTrendIcon(projection.trend_direction)}
                  </span>
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-500">Period:</span>
                    <span className="font-medium">
                      {projection.period.replace("_", "-")}
                    </span>
                  </div>

                  <div className="flex justify-between text-sm">
                    <span className="text-gray-500">Growth Rate:</span>
                    <span
                      className={`font-medium ${
                        projection.growth_rate > 0
                          ? "text-green-600"
                          : projection.growth_rate < 0
                            ? "text-red-600"
                            : "text-gray-600"
                      }`}
                    >
                      {projection.growth_rate > 0 ? "+" : ""}
                      {projection.growth_rate.toFixed(1)}%
                    </span>
                  </div>

                  <div className="flex justify-between text-sm">
                    <span className="text-gray-500">Confidence:</span>
                    <ConfidenceBadge
                      confidence={projection.confidence}
                      confidenceCal={confidenceCal}
                    />
                  </div>

                  {/* Show accuracy chip if available */}
                  {accuracySummary && (
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-500">Accuracy:</span>
                      <AccuracyChip accuracySummary={accuracySummary} />
                    </div>
                  )}

                  <div className="text-sm text-gray-500">
                    <span>Method: {projection.method.replace("_", " ")}</span>
                  </div>

                  {projection.projected_values.length > 0 && (
                    <div className="mt-3 border-t border-gray-100 pt-3">
                      <div className="mb-1 text-xs text-gray-500">
                        Projected Values:
                      </div>
                      <div className="flex space-x-2">
                        {projection.projected_values.slice(0, 3).map((value, i) => (
                          <span
                            key={i}
                            className="text-sm font-medium text-gray-700"
                          >
                            {typeof value === "number" ? value.toFixed(2) : value}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const renderBenchmarks = () => (
    <div className="space-y-6">
      <h3 className="mb-4 text-lg font-semibold text-gray-900">
        Industry Benchmarks
      </h3>

      <div className="space-y-4">
        {forecastingData.industry_benchmarks.map((benchmark, index) => (
          <div
            key={index}
            className="rounded-lg border border-gray-200 bg-white p-4"
          >
            <div className="mb-3 flex items-center justify-between">
              <h4 className="font-medium text-gray-900">
                {benchmark.metric_name}
              </h4>
              <span
                className={`rounded-full border px-3 py-1 text-sm font-medium ${getPerformanceColor(benchmark.performance_assessment)}`}
              >
                {benchmark.performance_assessment.replace("_", " ")}
              </span>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">Your Value:</span>
                  <span className="font-medium">
                    {benchmark.current_value.toFixed(3)}
                  </span>
                </div>

                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">Percentile:</span>
                  <span className="font-medium">
                    {benchmark.percentile.toFixed(0)}th
                  </span>
                </div>

                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">Industry:</span>
                  <span className="font-medium capitalize">
                    {benchmark.industry.replace("_", " ")}
                  </span>
                </div>
              </div>

              <div className="space-y-1">
                <div className="mb-2 text-xs text-gray-500">
                  Industry Benchmarks:
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-gray-500">25th %:</span>
                    <span>{benchmark.benchmark_data.p25.toFixed(3)}</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-gray-500">50th %:</span>
                    <span>{benchmark.benchmark_data.p50.toFixed(3)}</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-gray-500">75th %:</span>
                    <span>{benchmark.benchmark_data.p75.toFixed(3)}</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-gray-500">90th %:</span>
                    <span>{benchmark.benchmark_data.p90.toFixed(3)}</span>
                  </div>
                </div>
              </div>
            </div>

            {benchmark.recommendations.length > 0 && (
              <div className="mt-4 border-t border-gray-100 pt-4">
                <h5 className="mb-2 text-sm font-medium text-gray-900">
                  Recommendations:
                </h5>
                <ul className="space-y-1">
                  {benchmark.recommendations.map((rec, i) => (
                    <li
                      key={i}
                      className="flex items-start text-sm text-gray-600"
                    >
                      <span className="mr-2 text-blue-500">•</span>
                      {rec}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );

  const renderInsights = () => (
    <div className="space-y-6">
      <h3 className="mb-4 text-lg font-semibold text-gray-900">
        Strategic Insights
      </h3>

      <div className="space-y-4">
        {forecastingData.forecast_insights.map((insight, index) => (
          <div
            key={index}
            className="rounded-lg border border-gray-200 bg-white p-4"
          >
            <div className="flex items-start space-x-3">
              <span className="mt-1 text-2xl">
                {getInsightIcon(insight.type)}
              </span>
              <div className="flex-1">
                <div className="mb-2 flex items-center justify-between">
                  <h4 className="font-medium text-gray-900">{insight.title}</h4>
                  <div className="flex items-center space-x-2">
                    <ConfidenceBadge confidence={insight.confidence} />
                    <span className="rounded border border-gray-200 bg-gray-100 px-2 py-1 text-xs font-medium text-gray-700">
                      {insight.time_horizon.replace("_", " ")}
                    </span>
                  </div>
                </div>

                <p className="mb-3 text-sm text-gray-600">
                  {insight.description}
                </p>

                {insight.metrics_involved.length > 0 && (
                  <div className="mb-3">
                    <span className="text-xs text-gray-500">Metrics: </span>
                    <span className="text-xs text-gray-700">
                      {insight.metrics_involved.join(", ")}
                    </span>
                  </div>
                )}

                {insight.recommended_actions.length > 0 && (
                  <div>
                    <h5 className="mb-2 text-sm font-medium text-gray-900">
                      Recommended Actions:
                    </h5>
                    <ul className="space-y-1">
                      {insight.recommended_actions.map((action, i) => (
                        <li
                          key={i}
                          className="flex items-start text-sm text-gray-600"
                        >
                          <span className="mr-2 text-blue-500">•</span>
                          {action}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  const renderOpportunities = () => (
    <div className="space-y-6">
      <h3 className="mb-4 text-lg font-semibold text-gray-900">
        Growth Opportunities & Risk Alerts
      </h3>

      {forecastingData.growth_opportunities.length > 0 && (
        <div className="mb-6">
          <h4 className="text-md mb-3 flex items-center font-medium text-green-700">
            <span className="mr-2">🚀</span>
            Growth Opportunities
          </h4>
          <div className="space-y-2">
            {forecastingData.growth_opportunities.map((opportunity, index) => (
              <div
                key={index}
                className="rounded-lg border border-green-200 bg-green-50 p-3"
              >
                <p className="text-sm text-green-800">{opportunity}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {forecastingData.danger_zones.length > 0 && (
        <div>
          <h4 className="text-md mb-3 flex items-center font-medium text-red-700">
            <span className="mr-2">⚠️</span>
            Risk Alerts
          </h4>
          <div className="space-y-2">
            {forecastingData.danger_zones.map((danger, index) => (
              <div
                key={index}
                className="rounded-lg border border-red-200 bg-red-50 p-3"
              >
                <p className="text-sm text-red-800">{danger}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {forecastingData.growth_opportunities.length === 0 &&
        forecastingData.danger_zones.length === 0 && (
          <div className="rounded-lg border border-gray-200 bg-gray-50 p-6 text-center">
            <div className="mb-2 text-gray-500">📊</div>
            <p className="text-sm text-gray-600">
              No significant opportunities or risks detected at this time.
            </p>
          </div>
        )}
    </div>
  );

  return (
    <div className={`rounded-lg border border-gray-200 bg-white p-6 shadow-sm ${className}`}>
      <div className="mb-6">
        <h2 className="mb-2 flex items-center text-xl font-bold text-gray-900">
          <span className="mr-2">🔮</span>
          Forecasting Insights
        </h2>
        <p className="text-sm text-gray-600">
          Strategic analysis and predictions based on your marketing data trends
          and industry benchmarks.
        </p>
      </div>

      {/* SPEC #4: Forecast projection disclaimer */}
      <DisclaimerCallout
        disclaimer={{
          id: 'forecasts_are_projections',
          title: DISCLAIMERS.forecasts_are_projections.title,
          body: DISCLAIMERS.forecasts_are_projections.body,
          style: DISCLAIMERS.forecasts_are_projections.style,
          show: true,
        }}
      />

      {/* Tab Navigation */}
      <div className="mb-6 border-b border-gray-200">
        <nav className="-mb-px flex space-x-8">
          <button
            onClick={() => setActiveTab("trends")}
            className={`flex items-center whitespace-nowrap border-b-2 px-1 py-2 text-sm font-medium ${
              activeTab === "trends"
                ? "border-blue-500 text-blue-600"
                : "border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700"
            }`}
          >
            Trend Projections
            {forecastingData.trend_projections.length > 0 && (
              <span className="ml-2 rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
                {forecastingData.trend_projections.length}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab("benchmarks")}
            className={`flex items-center whitespace-nowrap border-b-2 px-1 py-2 text-sm font-medium ${
              activeTab === "benchmarks"
                ? "border-blue-500 text-blue-600"
                : "border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700"
            }`}
          >
            Benchmarks
            {forecastingData.industry_benchmarks.length > 0 && (
              <span className="ml-2 rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
                {forecastingData.industry_benchmarks.length}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab("insights")}
            className={`flex items-center whitespace-nowrap border-b-2 px-1 py-2 text-sm font-medium ${
              activeTab === "insights"
                ? "border-blue-500 text-blue-600"
                : "border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700"
            }`}
          >
            Strategic Insights
            {forecastingData.forecast_insights.length > 0 && (
              <span className="ml-2 rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
                {forecastingData.forecast_insights.length}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab("opportunities")}
            className={`flex items-center whitespace-nowrap border-b-2 px-1 py-2 text-sm font-medium ${
              activeTab === "opportunities"
                ? "border-blue-500 text-blue-600"
                : "border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700"
            }`}
          >
            Opportunities
            {forecastingData.growth_opportunities.length +
              forecastingData.danger_zones.length >
              0 && (
              <span className="ml-2 rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
                {forecastingData.growth_opportunities.length +
                  forecastingData.danger_zones.length}
              </span>
            )}
          </button>
        </nav>
      </div>

      {/* Tab Content */}
      <div className="min-h-96">
        {activeTab === "trends" && renderTrendProjections()}
        {activeTab === "benchmarks" && renderBenchmarks()}
        {activeTab === "insights" && renderInsights()}
        {activeTab === "opportunities" && renderOpportunities()}
      </div>
    </div>
  );
};
