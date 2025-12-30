"use client";

import React, { useState, useEffect } from "react";
import { track } from "@/lib/analytics";

interface EconomicIndicator {
  name: string;
  value: number;
  unit: string;
  trend: "up" | "down" | "flat";
  category: string;
  description: string;
}

interface SeasonalEvent {
  event: string;
  impact: "very_high" | "high" | "moderate" | "low";
  factor: number;
  category: string;
}

interface TrendSignal {
  term: string;
  interestScore: number;
  change: number;
  trend: "rising" | "falling" | "stable";
}

interface ExternalSignalsData {
  lastUpdated: string;
  economicIndicators: EconomicIndicator[];
  seasonalEvents: SeasonalEvent[];
  trendSignals: TrendSignal[];
  marketSummary: string;
}

const LoadingState = () => (
  <div className="space-y-4">
    <div className="animate-pulse space-y-4">
      <div className="h-6 bg-gray-200 rounded w-1/3"></div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-32 bg-gray-200 rounded"></div>
        ))}
      </div>
    </div>
  </div>
);

const IndicatorCard = ({ indicator }: { indicator: EconomicIndicator }) => {
  const trendIcon = {
    up: "↑",
    down: "↓",
    flat: "→",
  }[indicator.trend];

  const trendColor = {
    up: indicator.category === "unemployment" ? "text-red-500" : "text-green-500",
    down: indicator.category === "unemployment" ? "text-green-500" : "text-red-500",
    flat: "text-gray-500",
  }[indicator.trend];

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-4 hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between mb-2">
        <h4 className="font-medium text-gray-900">{indicator.name}</h4>
        <span className={`font-semibold ${trendColor}`}>{trendIcon}</span>
      </div>
      <div className="flex items-baseline gap-1">
        <span className="text-2xl font-bold text-gray-900">
          {indicator.unit === "percent" || indicator.unit === "percent_change_yoy"
            ? `${indicator.value}%`
            : indicator.value.toLocaleString()}
        </span>
        {indicator.unit === "index" && (
          <span className="text-sm text-gray-500">pts</span>
        )}
      </div>
      <p className="text-xs text-gray-500 mt-2">{indicator.description}</p>
    </div>
  );
};

const SeasonalEventCard = ({ event }: { event: SeasonalEvent }) => {
  const impactColors = {
    very_high: "bg-purple-100 text-purple-700 border-purple-200",
    high: "bg-blue-100 text-blue-700 border-blue-200",
    moderate: "bg-amber-100 text-amber-700 border-amber-200",
    low: "bg-gray-100 text-gray-700 border-gray-200",
  }[event.impact];

  const factorLabel = event.factor > 1
    ? `+${((event.factor - 1) * 100).toFixed(0)}% expected lift`
    : event.factor < 1
      ? `${((1 - event.factor) * 100).toFixed(0)}% expected drop`
      : "No significant change";

  return (
    <div className={`rounded-lg border p-4 ${impactColors}`}>
      <div className="flex items-center justify-between mb-2">
        <h4 className="font-semibold">{event.event}</h4>
        <span className="text-xs font-medium uppercase px-2 py-1 rounded-full bg-white/50">
          {event.impact.replace("_", " ")}
        </span>
      </div>
      <p className="text-sm">{factorLabel}</p>
      <p className="text-xs opacity-75 mt-1">Category: {event.category.replace("_", " ")}</p>
    </div>
  );
};

const TrendSignalRow = ({ signal }: { signal: TrendSignal }) => {
  const trendColor = {
    rising: "text-green-600",
    falling: "text-red-600",
    stable: "text-gray-600",
  }[signal.trend];

  const trendIcon = {
    rising: "📈",
    falling: "📉",
    stable: "➡️",
  }[signal.trend];

  return (
    <div className="flex items-center justify-between py-2 border-b border-gray-100 last:border-0">
      <div className="flex items-center gap-2">
        <span>{trendIcon}</span>
        <span className="font-medium text-gray-900">{signal.term}</span>
      </div>
      <div className="flex items-center gap-4">
        <div className="text-right">
          <div className="text-sm font-semibold text-gray-900">{signal.interestScore}</div>
          <div className="text-xs text-gray-500">Interest Score</div>
        </div>
        <span className={`text-sm font-medium ${trendColor}`}>
          {signal.change > 0 ? "+" : ""}{signal.change}%
        </span>
      </div>
    </div>
  );
};

export const ExternalSignalsDashboard = () => {
  const [data, setData] = useState<ExternalSignalsData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchData = async () => {
      setIsLoading(true);
      try {
        const response = await fetch("/api/dashboard/external-signals");
        if (!response.ok) {
          throw new Error("Failed to load external signals");
        }
        const result = await response.json();
        setData(result.data);
        track("dashboard_viewed", { view: "external_signals" });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'An unexpected error occurred');
      } finally {
        setIsLoading(false);
      }
    };

    fetchData();
  }, []);

  if (isLoading) return <LoadingState />;

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-6 text-center">
        <p className="text-red-700">{error}</p>
        <button
          onClick={() => window.location.reload()}
          className="mt-4 px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="bg-gray-50 border border-gray-200 rounded-lg p-6 text-center">
        <p className="text-gray-600">No external signals data available yet.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Market Context & Signals</h2>
          <p className="text-sm text-gray-500">
            Last updated: {new Date(data.lastUpdated).toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })}
          </p>
        </div>
        <button
          onClick={() => window.location.reload()}
          className="px-3 py-1.5 text-sm bg-gray-100 text-gray-700 rounded hover:bg-gray-200"
        >
          Refresh
        </button>
      </div>

      {/* Market Summary */}
      {data.marketSummary && (
        <div className="bg-gradient-to-r from-blue-50 to-indigo-50 rounded-lg border border-blue-100 p-4">
          <div className="flex gap-3">
            <span className="text-2xl">💡</span>
            <div>
              <h3 className="font-semibold text-gray-900 mb-1">Market Summary</h3>
              <p className="text-sm text-gray-700">{data.marketSummary}</p>
            </div>
          </div>
        </div>
      )}

      {/* Economic Indicators */}
      {data.economicIndicators.length > 0 && (
        <div>
          <h3 className="text-lg font-semibold text-gray-900 mb-3">Economic Indicators</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {data.economicIndicators.map((indicator, idx) => (
              <IndicatorCard key={idx} indicator={indicator} />
            ))}
          </div>
        </div>
      )}

      {/* Seasonal Events */}
      {data.seasonalEvents.length > 0 && (
        <div>
          <h3 className="text-lg font-semibold text-gray-900 mb-3">Active Seasonal Factors</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {data.seasonalEvents.map((event, idx) => (
              <SeasonalEventCard key={idx} event={event} />
            ))}
          </div>
        </div>
      )}

      {/* Trend Signals */}
      {data.trendSignals.length > 0 && (
        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <h3 className="text-lg font-semibold text-gray-900 mb-3">Industry Trend Signals</h3>
          <div className="space-y-1">
            {data.trendSignals.map((signal, idx) => (
              <TrendSignalRow key={idx} signal={signal} />
            ))}
          </div>
        </div>
      )}

      {/* No Active Signals */}
      {data.economicIndicators.length === 0 &&
       data.seasonalEvents.length === 0 &&
       data.trendSignals.length === 0 && (
        <div className="bg-gray-50 rounded-lg p-6 text-center">
          <p className="text-gray-600">No significant market signals detected for the current period.</p>
        </div>
      )}
    </div>
  );
};
