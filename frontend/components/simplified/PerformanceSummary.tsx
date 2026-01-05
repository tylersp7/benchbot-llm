import React from "react";
import { TrendArrow } from "./TrendArrow";
import type { SimplifiedPerformanceSummary } from "../../types/simplified-dashboard";

interface PerformanceSummaryProps {
  data: SimplifiedPerformanceSummary;
  /** Show compact version for mobile */
  compact?: boolean;
}

export const PerformanceSummary = ({
  data,
  compact = false,
}: PerformanceSummaryProps) => {
  /**
   * Get efficiency badge color based on status
   * Implements spec requirement: "Cost efficiency: simple badge (Good / OK / Needs Attention)"
   */
  const getEfficiencyColor = (status: string) => {
    const lowerStatus = status.toLowerCase();
    if (lowerStatus.includes("good") || lowerStatus.includes("excellent")) {
      return {
        bg: "bg-green-50",
        border: "border-green-200",
        text: "text-green-700",
        emoji: "✅",
      };
    }
    if (lowerStatus.includes("ok") || lowerStatus.includes("okay")) {
      return {
        bg: "bg-yellow-50",
        border: "border-yellow-200",
        text: "text-yellow-700",
        emoji: "⚡",
      };
    }
    return {
      bg: "bg-red-50",
      border: "border-red-200",
      text: "text-red-700",
      emoji: "⚠️",
    };
  };

  const changeColor = (changeType: "increase" | "decrease" | "neutral") => {
    switch (changeType) {
      case "increase":
        return "text-green-600 font-semibold";
      case "decrease":
        return "text-red-600 font-semibold";
      default:
        return "text-gray-600";
    }
  };

  const efficiencyColors = getEfficiencyColor(data.costEfficiency.status);

  if (compact) {
    // Mobile-optimized compact view
    return (
      <div className="rounded-lg border border-blue-200 bg-gradient-to-br from-blue-50 to-indigo-50 p-4 shadow-sm">
        <h2 className="mb-3 text-lg font-bold text-gray-900">
          How you're doing
        </h2>

        <div className="space-y-3">
          {/* Traffic */}
          <div className="flex items-center justify-between rounded bg-white p-3">
            <span className="text-sm font-medium text-gray-600">Traffic</span>
            <div className="text-right">
              <p className="text-lg font-bold text-gray-900">
                {data.traffic.value}
              </p>
              <div className={changeColor(data.traffic.changeType)}>
                <TrendArrow
                  direction={
                    data.traffic.changeType === "increase"
                      ? "up"
                      : data.traffic.changeType === "decrease"
                        ? "down"
                        : "neutral"
                  }
                  percentage={parseInt(data.traffic.change)}
                  inline
                />
              </div>
            </div>
          </div>

          {/* Cost Efficiency */}
          <div
            className={`${efficiencyColors.bg} border ${efficiencyColors.border} rounded p-3`}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-gray-600">
                Cost Efficiency
              </span>
              <span className="text-xl">{efficiencyColors.emoji}</span>
            </div>
            <p
              className={`mt-1 text-sm font-semibold ${efficiencyColors.text}`}
            >
              {data.costEfficiency.status}
            </p>
          </div>

          {/* ROI Forecast */}
          <div className="rounded bg-white p-3">
            <span className="text-sm font-medium text-gray-600">
              ROI Forecast
            </span>
            <p className="mt-1 text-lg font-bold text-gray-900">
              {data.roiForecast.value}
            </p>
            <p className="text-xs text-gray-500">{data.roiForecast.period}</p>
          </div>
        </div>

        {/* Focus Today */}
        <div className="mt-3 rounded border border-blue-300 bg-blue-100 p-3">
          <p className="text-xs font-semibold text-blue-900">💡 Focus today:</p>
          <p className="mt-1 text-sm text-blue-900">{data.focusToday}</p>
        </div>
      </div>
    );
  }

  // Desktop version - Hero section
  return (
    <div className="mb-6 rounded-lg bg-gradient-to-r from-blue-600 to-indigo-600 p-8 text-white shadow-lg">
      <h2 className="mb-6 text-2xl font-bold">📊 How your ads are doing</h2>

      <div className="mb-8 grid grid-cols-1 gap-6 md:grid-cols-3">
        {/* Traffic Card */}
        <div className="rounded-lg border border-white border-opacity-20 bg-white bg-opacity-10 p-6 backdrop-blur-sm">
          <p className="mb-1 text-sm font-medium text-blue-100">Traffic</p>
          <p className="mb-2 text-4xl font-bold text-white">
            {data.traffic.value}
          </p>
          <div className="flex items-center gap-2">
            <TrendArrow
              direction={
                data.traffic.changeType === "increase"
                  ? "up"
                  : data.traffic.changeType === "decrease"
                    ? "down"
                    : "neutral"
              }
              percentage={parseInt(data.traffic.change)}
              inline
            />
            <span className="text-sm text-blue-100">vs last period</span>
          </div>
        </div>

        {/* Cost Efficiency Card */}
        <div
          className={`${efficiencyColors.bg} rounded-lg border-2 p-6 ${efficiencyColors.border}`}
        >
          <p className="mb-1 text-sm font-medium text-gray-600">
            Cost Efficiency
          </p>
          <p className={`text-3xl font-bold ${efficiencyColors.text} mb-2`}>
            {efficiencyColors.emoji} {data.costEfficiency.status}
          </p>
          <p className="text-sm text-gray-700">{data.costEfficiency.details}</p>
        </div>

        {/* ROI Forecast Card */}
        <div className="rounded-lg border border-white border-opacity-20 bg-white bg-opacity-10 p-6 backdrop-blur-sm">
          <p className="mb-1 text-sm font-medium text-blue-100">ROI Forecast</p>
          <p className="mb-2 text-4xl font-bold text-white">
            {data.roiForecast.value}
          </p>
          <p className="text-sm text-blue-100">{data.roiForecast.period}</p>
        </div>
      </div>

      {/* Focus Today Box */}
      <div className="rounded-lg border-2 border-yellow-400 bg-yellow-500 bg-opacity-20 p-4">
        <p className="mb-1 text-sm font-semibold text-yellow-100">
          💡 What you should focus on today
        </p>
        <p className="font-medium leading-relaxed text-white">
          {data.focusToday}
        </p>
      </div>
    </div>
  );
};
