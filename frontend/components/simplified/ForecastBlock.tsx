import React from "react";
import type {
  SimplifiedForecastBlock,
  ContextSignal,
} from "../../types/simplified-dashboard";
import { ContextChips } from "./ContextChips";

interface ForecastBlockProps {
  data: SimplifiedForecastBlock;
  /** Display color-coded forecast (green=growth, yellow=stable, red=risk) */
  colorCoded?: boolean;
  /** External context signals to display as chips */
  contextSignals?: ContextSignal[];
}

/**
 * Confidence badge component
 * Per spec: Show confidence as simple indicator (low/medium/high)
 */
const ConfidenceBadge = ({ confidence }: { confidence?: number }) => {
  if (confidence === undefined) return null;

  const getLevel = (
    score: number
  ): { label: string; color: string; bgColor: string } => {
    if (score >= 75)
      return {
        label: "High confidence",
        color: "text-green-700",
        bgColor: "bg-green-100",
      };
    if (score >= 50)
      return {
        label: "Medium confidence",
        color: "text-yellow-700",
        bgColor: "bg-yellow-100",
      };
    return {
      label: "Low confidence",
      color: "text-orange-700",
      bgColor: "bg-orange-100",
    };
  };

  const level = getLevel(confidence);

  return (
    <span
      className={`rounded px-2 py-0.5 text-xs font-medium ${level.bgColor} ${level.color}`}
    >
      {level.label}
    </span>
  );
};

/**
 * Data readiness warning component
 * Per spec: Show warning when <7 days of data available
 */
const ReadinessWarning = ({
  isReady,
  message,
  dataPoints,
  minRequired,
}: {
  isReady: boolean;
  message?: string;
  dataPoints?: number;
  minRequired?: number;
}) => {
  if (isReady) return null;

  const progress =
    dataPoints && minRequired
      ? Math.round((dataPoints / minRequired) * 100)
      : 0;

  return (
    <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-4">
      <div className="flex items-start gap-3">
        <span className="text-xl text-amber-500">&#9888;</span>
        <div className="flex-1">
          <h4 className="text-sm font-semibold text-amber-900">
            Gathering Data
          </h4>
          <p className="mt-1 text-sm text-amber-800">{message}</p>
          {dataPoints !== undefined && minRequired !== undefined && (
            <div className="mt-2">
              <div className="mb-1 flex justify-between text-xs text-amber-700">
                <span>
                  {dataPoints} of {minRequired} days
                </span>
                <span>{progress}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-amber-200">
                <div
                  className="h-full rounded-full bg-amber-500 transition-all duration-500"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const ForecastBlock = ({
  data,
  colorCoded = true,
  contextSignals,
}: ForecastBlockProps) => {
  /**
   * Get color coding based on trend
   * Green: expected growth (up)
   * Yellow: stable (neutral)
   * Red: risk/decline (down)
   * Per spec: Essentials block with "Simple color-coding"
   */
  const getColorClass = (trend: "up" | "down" | "neutral") => {
    if (!colorCoded) {
      return "bg-white border-gray-200";
    }

    switch (trend) {
      case "up":
        return "bg-green-50 border-green-200";
      case "down":
        return "bg-red-50 border-red-200";
      default:
        return "bg-yellow-50 border-yellow-200";
    }
  };

  const getTrendIcon = (trend: "up" | "down" | "neutral") => {
    switch (trend) {
      case "up":
        return <span className="text-xl text-green-600">↑</span>;
      case "down":
        return <span className="text-xl text-red-600">↓</span>;
      default:
        return <span className="text-xl text-yellow-600">→</span>;
    }
  };

  const getTextColor = (trend: "up" | "down" | "neutral") => {
    if (!colorCoded) {
      return "text-gray-900";
    }

    switch (trend) {
      case "up":
        return "text-green-900";
      case "down":
        return "text-red-900";
      default:
        return "text-yellow-900";
    }
  };

  const getStatusBadge = (trend: "up" | "down" | "neutral") => {
    const badgeColors = {
      up: "bg-green-100 text-green-800",
      down: "bg-red-100 text-red-800",
      neutral: "bg-yellow-100 text-yellow-800",
    };

    const statusText = {
      up: "Expected growth",
      down: "Risk/Decline",
      neutral: "Stable",
    };

    return (
      <span
        className={`rounded-full px-2 py-1 text-xs font-semibold ${badgeColors[trend]}`}
      >
        {statusText[trend]}
      </span>
    );
  };

  return (
    <div className="rounded-lg bg-white p-4 shadow sm:p-6">
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-lg font-semibold text-gray-800 sm:text-xl">
          What&apos;s Coming
        </h2>
        {data.isReady && <ConfidenceBadge confidence={data.confidence} />}
      </div>
      <p className="mb-4 text-sm text-gray-600">
        {data.isReady
          ? "AI forecast based on your recent performance"
          : "Forecasts will be available once we have enough data"}
      </p>

      {/* Data readiness warning */}
      <ReadinessWarning
        isReady={data.isReady}
        message={data.readinessMessage}
        dataPoints={data.dataPointsAvailable}
        minRequired={data.minDataPointsRequired}
      />

      {/* Context signals chips */}
      {contextSignals && contextSignals.length > 0 && (
        <div className="mb-4">
          <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-gray-500">
            Market Context
          </h3>
          <ContextChips signals={contextSignals} maxVisible={4} />
        </div>
      )}

      <div
        className={`mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 ${!data.isReady ? "opacity-50" : ""}`}
      >
        {/* 7-Day Forecast */}
        <div
          className={`border-2 ${getColorClass(data.sevenDay.trend)} rounded-lg p-4`}
        >
          <div className="mb-3 flex items-start justify-between">
            <h3 className="text-sm font-semibold text-gray-700">Next 7 Days</h3>
            {colorCoded && getStatusBadge(data.sevenDay.trend)}
          </div>

          <div className="mb-2 flex items-baseline gap-2">
            <p
              className={`text-3xl font-bold ${getTextColor(data.sevenDay.trend)}`}
            >
              {data.sevenDay.projection}
            </p>
            <div className="flex items-center gap-1">
              {getTrendIcon(data.sevenDay.trend)}
              <span
                className={`text-sm font-medium ${getTextColor(data.sevenDay.trend)}`}
              >
                {data.sevenDay.metric}
              </span>
            </div>
          </div>

          <p className="text-xs text-gray-600">
            {data.sevenDay.trend === "up" && "📈 Things are looking good"}
            {data.sevenDay.trend === "down" && "⚠️ Watch this metric"}
            {data.sevenDay.trend === "neutral" && "➡️ Staying the same"}
          </p>
        </div>

        {/* 30-Day Forecast */}
        <div
          className={`border-2 ${getColorClass(data.thirtyDay.trend)} rounded-lg p-4`}
        >
          <div className="mb-3 flex items-start justify-between">
            <h3 className="text-sm font-semibold text-gray-700">
              Next 30 Days
            </h3>
            {colorCoded && getStatusBadge(data.thirtyDay.trend)}
          </div>

          <div className="mb-2 flex items-baseline gap-2">
            <p
              className={`text-3xl font-bold ${getTextColor(data.thirtyDay.trend)}`}
            >
              {data.thirtyDay.projection}
            </p>
            <div className="flex items-center gap-1">
              {getTrendIcon(data.thirtyDay.trend)}
              <span
                className={`text-sm font-medium ${getTextColor(data.thirtyDay.trend)}`}
              >
                {data.thirtyDay.metric}
              </span>
            </div>
          </div>

          <p className="text-xs text-gray-600">
            {data.thirtyDay.trend === "up" && "📈 Positive trajectory"}
            {data.thirtyDay.trend === "down" && "⚠️ Consider adjustments"}
            {data.thirtyDay.trend === "neutral" &&
              "➡️ No major change expected"}
          </p>
        </div>
      </div>

      {/* Explanation */}
      {data.isReady && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 p-4">
          <h3 className="mb-2 text-sm font-semibold text-blue-900">
            What this means
          </h3>
          <p className="text-sm leading-relaxed text-blue-900">
            {data.explanation}
          </p>
          {data.readinessMessage && (
            <p className="mt-2 flex items-center gap-1 text-xs text-blue-700">
              <span>&#10003;</span> {data.readinessMessage}
            </p>
          )}
        </div>
      )}
    </div>
  );
};
