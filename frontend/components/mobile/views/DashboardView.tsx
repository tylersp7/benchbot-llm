/**
 * Dashboard View (Mobile)
 *
 * Main tab view showing performance overview, forecasts, and goals.
 * Optimized for mobile with collapsible sections.
 */

import React from "react";
import { MobileWidgetCard } from "../MobileWidgetCard";
import type { SimplifiedDashboardData } from "../../../types/simplified-dashboard";

interface DashboardViewProps {
  data: SimplifiedDashboardData | null;
  isLoading: boolean;
  onRefresh?: () => void;
}

/**
 * Performance metrics icon
 */
const PerformanceIcon = () => (
  <svg
    className="h-5 w-5"
    fill="none"
    viewBox="0 0 24 24"
    stroke="currentColor"
    strokeWidth={1.5}
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z"
    />
  </svg>
);

/**
 * Forecast icon
 */
const ForecastIcon = () => (
  <svg
    className="h-5 w-5"
    fill="none"
    viewBox="0 0 24 24"
    stroke="currentColor"
    strokeWidth={1.5}
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M2.25 18L9 11.25l4.306 4.307a11.95 11.95 0 015.814-5.519l2.74-1.22m0 0l-5.94-2.28m5.94 2.28l-2.28 5.941"
    />
  </svg>
);

/**
 * Goal icon
 */
const GoalIcon = () => (
  <svg
    className="h-5 w-5"
    fill="none"
    viewBox="0 0 24 24"
    stroke="currentColor"
    strokeWidth={1.5}
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M3 3v1.5M3 21v-6m0 0l2.77-.693a9 9 0 016.208.682l.108.054a9 9 0 006.086.71l3.114-.732a48.524 48.524 0 01-.005-10.499l-3.11.732a9 9 0 01-6.085-.711l-.108-.054a9 9 0 00-6.208-.682L3 4.5M3 15V4.5"
    />
  </svg>
);

/**
 * Trend indicator
 */
const TrendBadge: React.FC<{
  direction: "up" | "down" | "neutral";
  value?: string;
}> = ({ direction, value }) => {
  const colors = {
    up: "bg-green-100 text-green-700",
    down: "bg-red-100 text-red-700",
    neutral: "bg-gray-100 text-gray-600",
  };

  const arrows = {
    up: "↑",
    down: "↓",
    neutral: "→",
  };

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${colors[direction]}`}
    >
      {arrows[direction]} {value}
    </span>
  );
};

/**
 * Dashboard View Component
 */
export const DashboardView: React.FC<DashboardViewProps> = ({
  data,
  isLoading,
}) => {
  if (isLoading || !data) {
    return (
      <div className="space-y-4">
        {[1, 2, 3].map(i => (
          <MobileWidgetCard key={i} title="" isLoading>
            <div />
          </MobileWidgetCard>
        ))}
      </div>
    );
  }

  const { performanceSummary, forecastBlock } = data;

  return (
    <div className="space-y-4">
      {/* Performance Overview */}
      {performanceSummary && (
        <MobileWidgetCard
          title="Performance Overview"
          subtitle="Last 30 days"
          icon={<PerformanceIcon />}
        >
          {/* Focus Today */}
          <div className="mb-4 rounded-lg border border-blue-100 bg-blue-50 p-3">
            <p className="flex items-start gap-2 text-sm text-blue-800">
              <span>🧭</span>
              <span>{performanceSummary.focusToday}</span>
            </p>
          </div>

          {/* Key Metrics Grid */}
          <div className="grid grid-cols-2 gap-3">
            {/* Traffic */}
            <div className="rounded-lg bg-gray-50 p-3">
              <p className="mb-1 text-xs text-gray-500">Traffic</p>
              <p className="text-lg font-bold text-gray-900">
                {performanceSummary.traffic.value}
              </p>
              <TrendBadge
                direction={
                  performanceSummary.traffic.changeType === "increase"
                    ? "up"
                    : performanceSummary.traffic.changeType === "decrease"
                      ? "down"
                      : "neutral"
                }
                value={performanceSummary.traffic.change}
              />
            </div>

            {/* ROI Forecast */}
            <div className="rounded-lg bg-gray-50 p-3">
              <p className="mb-1 text-xs text-gray-500">ROI Forecast</p>
              <p className="text-lg font-bold text-gray-900">
                {performanceSummary.roiForecast.value}
              </p>
              <p className="text-xs text-gray-500">
                {performanceSummary.roiForecast.period}
              </p>
            </div>

            {/* Cost Efficiency */}
            <div className="col-span-2 rounded-lg bg-gray-50 p-3">
              <p className="mb-1 text-xs text-gray-500">Cost Efficiency</p>
              <p className="text-base font-semibold text-gray-900">
                {performanceSummary.costEfficiency.status}
              </p>
              <p className="mt-1 text-xs text-gray-600">
                {performanceSummary.costEfficiency.details}
              </p>
            </div>
          </div>
        </MobileWidgetCard>
      )}

      {/* Forecast */}
      {forecastBlock && (
        <MobileWidgetCard
          title="Forecast"
          subtitle="Projected performance"
          icon={<ForecastIcon />}
        >
          <div className="space-y-3">
            {/* 7-Day Outlook */}
            <div className="flex items-center justify-between rounded-lg bg-gray-50 p-3">
              <div>
                <p className="text-xs text-gray-500">7-Day Outlook</p>
                <p className="text-lg font-bold text-gray-900">
                  {forecastBlock.sevenDay.projection}
                </p>
              </div>
              <TrendBadge
                direction={forecastBlock.sevenDay.trend}
                value={forecastBlock.sevenDay.metric}
              />
            </div>

            {/* 30-Day Outlook */}
            <div className="flex items-center justify-between rounded-lg bg-gray-50 p-3">
              <div>
                <p className="text-xs text-gray-500">30-Day Outlook</p>
                <p className="text-lg font-bold text-gray-900">
                  {forecastBlock.thirtyDay.projection}
                </p>
              </div>
              <TrendBadge
                direction={forecastBlock.thirtyDay.trend}
                value={forecastBlock.thirtyDay.metric}
              />
            </div>

            {/* Explanation */}
            <p className="px-1 text-xs text-gray-600">
              {forecastBlock.explanation}
            </p>
          </div>
        </MobileWidgetCard>
      )}

      {/* Turbo Recommendation */}
      {data.turboRecommendation && (
        <MobileWidgetCard
          title="Top Priority"
          subtitle="Most impactful action"
          icon={<GoalIcon />}
        >
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
            <p className="mb-2 font-medium text-gray-900">
              {data.turboRecommendation.title}
            </p>
            <p className="mb-3 text-sm text-gray-700">
              {data.turboRecommendation.reason}
            </p>
            {data.turboRecommendation.estimatedImpact && (
              <p className="text-xs font-medium text-amber-700">
                Expected impact: {data.turboRecommendation.estimatedImpact}
              </p>
            )}
          </div>
        </MobileWidgetCard>
      )}
    </div>
  );
};

export default DashboardView;
