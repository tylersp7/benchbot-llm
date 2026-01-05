"use client";

import React, { useState, useEffect } from "react";
import { track } from "@/lib/analytics";
import { CostDeltaBadge } from "@/components/shared/IndustryDeltaBadge";
import AccuracySparkline from "@/components/analytics/AccuracySparkline";
import type { Platform, PlatformFlag } from "@/types/platform-forecast";

interface ExecutiveMetric {
  label: string;
  value: string;
  delta: number;
  trend: "up" | "down" | "flat";
  target?: string;
  onTrack?: boolean;
}

interface ExecutiveInsight {
  type: "positive" | "warning" | "action";
  title: string;
  description: string;
}

interface PlatformRecommendation {
  name: Platform;
  score: number;
  forecast: { conversions: number; roas: number; spend: number };
  confidence: number;
  industry_delta: string;
  reason: string;
  flags: PlatformFlag[];
}

interface ExecutiveOverviewData {
  period: string;
  metrics: ExecutiveMetric[];
  insights: ExecutiveInsight[];
  healthScore: number;
  forecastSummary: {
    metric: string;
    direction: "up" | "down" | "flat";
    confidence: number;
    nextWeekEstimate: string;
  };
}

const LoadingState = () => (
  <div className="rounded-lg bg-white p-8 shadow">
    <div className="animate-pulse space-y-4">
      <div className="h-6 w-1/3 rounded bg-gray-200"></div>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {[1, 2, 3, 4].map(i => (
          <div key={i} className="h-24 rounded bg-gray-200"></div>
        ))}
      </div>
      <div className="h-32 rounded bg-gray-200"></div>
    </div>
  </div>
);

const MetricCard = ({ metric }: { metric: ExecutiveMetric }) => {
  const trendColor = {
    up: "text-green-600",
    down: "text-red-600",
    flat: "text-gray-500",
  }[metric.trend];

  const trendIcon = {
    up: "↑",
    down: "↓",
    flat: "→",
  }[metric.trend];

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4 transition-shadow hover:shadow-md">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm font-medium text-gray-500">{metric.label}</p>
          <p className="mt-1 text-2xl font-bold text-gray-900">
            {metric.value}
          </p>
        </div>
        {metric.onTrack !== undefined && (
          <div
            className={`rounded px-2 py-1 text-xs font-medium ${
              metric.onTrack
                ? "bg-green-100 text-green-700"
                : "bg-amber-100 text-amber-700"
            }`}
          >
            {metric.onTrack ? "On Track" : "Watch"}
          </div>
        )}
      </div>
      <div className="mt-2 flex items-center justify-between">
        <span className={`text-sm font-medium ${trendColor}`}>
          {trendIcon} {Math.abs(metric.delta).toFixed(1)}%
        </span>
        {metric.target && (
          <span className="text-xs text-gray-400">Target: {metric.target}</span>
        )}
      </div>
    </div>
  );
};

const InsightCard = ({ insight }: { insight: ExecutiveInsight }) => {
  const styles = {
    positive: {
      border: "border-green-200",
      bg: "bg-green-50",
      icon: "✓",
      iconBg: "bg-green-100 text-green-600",
    },
    warning: {
      border: "border-amber-200",
      bg: "bg-amber-50",
      icon: "!",
      iconBg: "bg-amber-100 text-amber-600",
    },
    action: {
      border: "border-blue-200",
      bg: "bg-blue-50",
      icon: "→",
      iconBg: "bg-blue-100 text-blue-600",
    },
  }[insight.type];

  return (
    <div className={`rounded-lg border ${styles.border} ${styles.bg} p-4`}>
      <div className="flex gap-3">
        <div
          className={`h-8 w-8 rounded-full ${styles.iconBg} flex flex-shrink-0 items-center justify-center text-sm font-bold`}
        >
          {styles.icon}
        </div>
        <div>
          <p className="font-semibold text-gray-900">{insight.title}</p>
          <p className="mt-1 text-sm text-gray-600">{insight.description}</p>
        </div>
      </div>
    </div>
  );
};

const HealthScoreGauge = ({ score }: { score: number }) => {
  const getScoreColor = (s: number) => {
    if (s >= 80) return "text-green-600";
    if (s >= 60) return "text-amber-600";
    return "text-red-600";
  };

  const getScoreLabel = (s: number) => {
    if (s >= 80) return "Excellent";
    if (s >= 60) return "Good";
    if (s >= 40) return "Fair";
    return "Needs Attention";
  };

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 text-center">
      <p className="mb-2 text-sm font-medium text-gray-500">
        Campaign Health Score
      </p>
      <div className={`text-5xl font-bold ${getScoreColor(score)}`}>
        {score}
      </div>
      <p className={`mt-1 text-sm font-medium ${getScoreColor(score)}`}>
        {getScoreLabel(score)}
      </p>
      <div className="mt-4 h-2 overflow-hidden rounded-full bg-gray-200">
        <div
          className={`h-full rounded-full transition-all ${
            score >= 80
              ? "bg-green-500"
              : score >= 60
                ? "bg-amber-500"
                : "bg-red-500"
          }`}
          style={{ width: `${score}%` }}
        />
      </div>
    </div>
  );
};

const ForecastSummary = ({
  forecast,
}: {
  forecast: ExecutiveOverviewData["forecastSummary"];
}) => {
  const directionIcon = {
    up: "📈",
    down: "📉",
    flat: "➡️",
  }[forecast.direction];

  return (
    <div className="rounded-lg border border-indigo-100 bg-gradient-to-r from-indigo-50 to-purple-50 p-6">
      <div className="mb-3 flex items-center gap-2">
        <span className="text-2xl">{directionIcon}</span>
        <h3 className="font-semibold text-gray-900">7-Day Forecast</h3>
      </div>
      <p className="text-gray-700">
        {forecast.metric} is projected to{" "}
        <span className="font-semibold">
          {forecast.direction === "up"
            ? "increase"
            : forecast.direction === "down"
              ? "decrease"
              : "remain stable"}
        </span>{" "}
        to approximately{" "}
        <span className="font-bold text-indigo-700">
          {forecast.nextWeekEstimate}
        </span>
        .
      </p>
      <div className="mt-3 flex items-center gap-2">
        <div className="text-xs text-gray-500">Confidence:</div>
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-gray-200">
          <div
            className="h-full rounded-full bg-indigo-500"
            style={{ width: `${forecast.confidence}%` }}
          />
        </div>
        <div className="text-xs font-medium text-gray-600">
          {forecast.confidence}%
        </div>
      </div>
    </div>
  );
};

const PLATFORM_NAMES: Record<Platform, string> = {
  google_ads: "Google Ads",
  meta_ads: "Meta Ads",
  linkedin_ads: "LinkedIn Ads",
  tiktok_ads: "TikTok Ads",
  microsoft_ads: "Microsoft Ads",
  amazon_ads: "Amazon Ads",
  pinterest_ads: "Pinterest Ads",
  snapchat_ads: "Snapchat Ads",
  reddit_ads: "Reddit Ads",
};

const PlatformRankingSummary = ({
  platforms,
}: {
  platforms: PlatformRecommendation[];
}) => {
  if (platforms.length === 0) return null;

  const topPlatforms = platforms.slice(0, 3);

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="font-semibold text-gray-900">Top Platforms</h3>
        <span className="text-xs text-gray-500">
          Based on forecast performance
        </span>
      </div>
      <div className="space-y-3">
        {topPlatforms.map((platform, idx) => (
          <div
            key={platform.name}
            className="flex items-center justify-between"
          >
            <div className="flex items-center gap-3">
              <span
                className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                  idx === 0
                    ? "bg-yellow-100 text-yellow-700"
                    : idx === 1
                      ? "bg-gray-100 text-gray-700"
                      : "bg-orange-100 text-orange-700"
                }`}
              >
                {idx + 1}
              </span>
              <span className="font-medium text-gray-900">
                {PLATFORM_NAMES[platform.name]}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <CostDeltaBadge delta={platform.industry_delta} size="sm" />
              <div className="w-16 text-right">
                <span className="text-sm font-medium text-gray-700">
                  {(platform.score * 100).toFixed(0)}
                </span>
                <span className="ml-0.5 text-xs text-gray-400">pts</span>
              </div>
            </div>
          </div>
        ))}
      </div>
      <p className="mt-4 text-xs text-gray-500">
        See Full Dashboard view for detailed comparison table.
      </p>
    </div>
  );
};

export const ExecutiveOverview = () => {
  const [data, setData] = useState<ExecutiveOverviewData | null>(null);
  const [platformRankings, setPlatformRankings] = useState<
    PlatformRecommendation[]
  >([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchData = async () => {
      setIsLoading(true);
      try {
        // Fetch executive overview and platform rankings in parallel
        const [overviewRes, rankingsRes] = await Promise.all([
          fetch("/api/dashboard/executive-overview"),
          fetch("/api/forecast/recommendations"),
        ]);

        if (!overviewRes.ok) {
          throw new Error("Failed to load executive overview");
        }
        const result = await overviewRes.json();
        setData(result.data);

        // Platform rankings (best-effort, don't fail if unavailable)
        if (rankingsRes.ok) {
          const rankingsData = await rankingsRes.json();
          if (rankingsData.success && rankingsData.data?.platforms) {
            setPlatformRankings(rankingsData.data.platforms);
          }
        }

        track("dashboard_viewed", { view: "executive_overview" });
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "An unexpected error occurred"
        );
      } finally {
        setIsLoading(false);
      }
    };

    fetchData();
  }, []);

  if (isLoading) return <LoadingState />;

  if (error) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-6 text-center">
        <p className="text-red-700">{error}</p>
        <button
          onClick={() => window.location.reload()}
          className="mt-4 rounded bg-red-600 px-4 py-2 text-white hover:bg-red-700"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-lg border border-gray-200 bg-gray-50 p-6 text-center">
        <p className="text-gray-600">
          No data available yet. Connect data sources to see your executive
          overview.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">
            Executive Overview
          </h2>
          <p className="text-sm text-gray-500">{data.period}</p>
        </div>
        <div className="flex items-center gap-4">
          {/* Forecast Accuracy Indicator */}
          <div
            className="flex items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5"
            title="Forecast accuracy trend"
          >
            <span className="text-xs text-gray-500">Accuracy:</span>
            <AccuracySparkline
              metric="leads"
              window={8}
              showBadge={true}
              showMetrics={false}
            />
          </div>
          <button
            onClick={() => {
              track("report_builder_exported", {
                source: "executive_overview",
              });
              window.print();
            }}
            className="flex items-center gap-2 rounded-lg bg-gray-100 px-4 py-2 text-sm text-gray-700 hover:bg-gray-200"
          >
            <span>📤</span> Export
          </button>
        </div>
      </div>

      {/* Key Metrics Grid */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {data.metrics.map((metric, idx) => (
          <MetricCard key={idx} metric={metric} />
        ))}
      </div>

      {/* Middle Section: Health Score + Forecast */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <HealthScoreGauge score={data.healthScore} />
        <div className="md:col-span-2">
          <ForecastSummary forecast={data.forecastSummary} />
        </div>
      </div>

      {/* Platform Rankings Summary */}
      {platformRankings.length > 0 && (
        <PlatformRankingSummary platforms={platformRankings} />
      )}

      {/* Insights Section */}
      <div>
        <h3 className="mb-3 text-lg font-semibold text-gray-900">
          Key Insights
        </h3>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {data.insights.map((insight, idx) => (
            <InsightCard key={idx} insight={insight} />
          ))}
        </div>
      </div>
    </div>
  );
};
