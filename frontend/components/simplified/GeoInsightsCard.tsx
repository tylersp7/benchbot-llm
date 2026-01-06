/**
 * Geo Insights Card
 *
 * Displays geographic performance data enriched with economic signals
 * (BLS unemployment, Census retail, FRED consumer confidence).
 *
 * @see docs/ENHANCEMENT_ROADMAP.md - Enhancement #4
 */

import React, { useState } from "react";
import useSWR from "swr";

interface GeoInsight {
  region: string;
  type: "opportunity" | "risk" | "divergence";
  headline: string;
  detail: string;
  confidence: number;
}

interface EnrichedGeoMetric {
  geoCode: string;
  geoName: string;
  spend: number;
  conversions: number;
  roi: number;
  trend?: "up" | "down" | "stable";
  economicContext: {
    overall: "strong" | "moderate" | "weak" | "unknown";
    summary: string;
  };
  economicSignals: Array<{
    type: string;
    value: number;
    trend: "improving" | "stable" | "declining";
  }>;
}

interface GeoInsightsData {
  regions: EnrichedGeoMetric[];
  summary: {
    regionsWithSignals: number;
    totalRegions: number;
    dominantTrend: "improving" | "stable" | "declining";
    keyInsight: string;
  };
  topInsights: GeoInsight[];
  _meta?: {
    hasGeoData: boolean;
    hasExternalSignals: boolean;
    signalCount?: number;
  };
}

const fetcher = (url: string) => fetch(url).then(r => r.json());

/**
 * Insight type styling
 */
const INSIGHT_CONFIG = {
  opportunity: {
    bg: "bg-green-50",
    border: "border-green-200",
    text: "text-green-700",
    icon: "📈",
    label: "Opportunity",
  },
  risk: {
    bg: "bg-red-50",
    border: "border-red-200",
    text: "text-red-700",
    icon: "⚠️",
    label: "Risk",
  },
  divergence: {
    bg: "bg-amber-50",
    border: "border-amber-200",
    text: "text-amber-700",
    icon: "🔀",
    label: "Divergence",
  },
};

/**
 * Economic trend indicators
 */
const TREND_CONFIG = {
  improving: { icon: "↗️", text: "text-green-600", label: "Improving" },
  stable: { icon: "→", text: "text-gray-600", label: "Stable" },
  declining: { icon: "↘️", text: "text-red-600", label: "Declining" },
};

/**
 * Single insight item component
 */
const InsightItem: React.FC<{ insight: GeoInsight }> = ({ insight }) => {
  const config = INSIGHT_CONFIG[insight.type];

  return (
    <div className={`rounded-lg border p-4 ${config.bg} ${config.border}`}>
      <div className="flex items-start gap-3">
        <span className="text-lg">{config.icon}</span>
        <div className="min-w-0 flex-grow">
          <div className="mb-1 flex items-center gap-2">
            <h4 className={`font-medium ${config.text}`}>{insight.headline}</h4>
            <span
              className={`rounded-full px-2 py-0.5 text-xs ${config.bg} ${config.text} border ${config.border}`}
            >
              {config.label}
            </span>
          </div>
          <p className="text-sm text-gray-600">{insight.detail}</p>
          <div className="mt-2 flex items-center gap-2 text-xs text-gray-500">
            <span>Confidence: {Math.round(insight.confidence * 100)}%</span>
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * Region row in the summary table
 */
const RegionRow: React.FC<{ region: EnrichedGeoMetric }> = ({ region }) => {
  const econConfig = {
    strong: { bg: "bg-green-100", text: "text-green-700" },
    moderate: { bg: "bg-yellow-100", text: "text-yellow-700" },
    weak: { bg: "bg-red-100", text: "text-red-700" },
    unknown: { bg: "bg-gray-100", text: "text-gray-600" },
  };
  const econ = econConfig[region.economicContext.overall];

  return (
    <div className="flex items-center justify-between rounded-lg px-3 py-2 hover:bg-gray-50">
      <div className="flex items-center gap-3">
        <span className="font-medium text-gray-900">{region.geoName}</span>
        <span
          className={`rounded-full px-2 py-0.5 text-xs ${econ.bg} ${econ.text}`}
        >
          {region.economicContext.overall}
        </span>
      </div>
      <div className="flex items-center gap-4 text-sm">
        <span className="text-gray-600">
          ${region.spend.toLocaleString()} spend
        </span>
        <span className="text-gray-600">
          {region.conversions.toLocaleString()} conv.
        </span>
        {typeof region.roi === "number" ? (
          <span
            className={region.roi >= 0 ? "text-green-600" : "text-red-600"}
          >
            {region.roi >= 0 ? "+" : ""}
            {region.roi.toFixed(0)}% ROI
          </span>
        ) : (
          <span className="text-gray-400">ROI N/A</span>
        )}
      </div>
    </div>
  );
};

/**
 * Main Geo Insights Card component
 */
export const GeoInsightsCard: React.FC<{
  className?: string;
  maxInsights?: number;
}> = ({ className = "", maxInsights = 3 }) => {
  const [showRegions, setShowRegions] = useState(false);

  const { data, error, isLoading } = useSWR<{
    ok: boolean;
    data: GeoInsightsData;
  }>(
    "/api/dashboard/geo-insights",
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
          <div className="space-y-3">
            <div className="h-20 rounded bg-gray-100"></div>
            <div className="h-20 rounded bg-gray-100"></div>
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
          <span className="mb-2 block text-2xl">🌍</span>
          <p>Unable to load geo insights</p>
        </div>
      </div>
    );
  }

  const regions = data.data.regions ?? [];
  const summary = data.data.summary ?? {
    regionsWithSignals: 0,
    totalRegions: 0,
    dominantTrend: "stable",
    keyInsight: "Regional insights are loading.",
  };
  const topInsights = data.data.topInsights ?? [];
  const { _meta } = data.data;
  const trendConfig = TREND_CONFIG[summary.dominantTrend];
  const hasExternalSignals = _meta?.hasExternalSignals ?? true;

  // Empty state
  if (regions.length === 0) {
    return (
      <div
        data-testid="geo-insights-card"
        className={`rounded-xl border border-gray-200 bg-white shadow-sm ${className}`}
      >
        <div className="border-b border-gray-100 px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="text-2xl">🌍</span>
            <h3 className="font-semibold text-gray-900">Geo Insights</h3>
          </div>
        </div>
        <div className="p-6 text-center text-gray-500">
          <p>{summary.keyInsight}</p>
        </div>
      </div>
    );
  }

  const displayInsights = topInsights.slice(0, maxInsights);

  return (
    <div
      data-testid="geo-insights-card"
      className={`rounded-xl border border-gray-200 bg-white shadow-sm ${className}`}
    >
      {/* Header */}
      <div className="rounded-t-xl border-b border-gray-100 bg-gradient-to-r from-blue-50 to-indigo-50 px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-2xl">🌍</span>
            <div>
              <h3 className="font-semibold text-gray-900">
                Geo + Economic Insights
              </h3>
              <p className="text-sm text-gray-600">{summary.keyInsight}</p>
            </div>
          </div>

          {/* Quick stats */}
          <div className="hidden items-center gap-4 text-sm sm:flex">
            <span className="text-gray-600">
              {summary.regionsWithSignals}/{summary.totalRegions} regions w/
              signals
            </span>
            <span className={`flex items-center gap-1 ${trendConfig.text}`}>
              {trendConfig.icon} {trendConfig.label}
            </span>
          </div>
        </div>
      </div>

      {/* External signals guidance banner */}
      {!hasExternalSignals && regions.length > 0 && (
        <div className="border-b border-amber-100 bg-amber-50 px-4 py-2">
          <p className="text-xs text-amber-700">
            <span className="font-medium">Tip:</span> Enable BLS, Census, or
            FRED signals for economic context and divergence detection.
          </p>
        </div>
      )}

      {/* Insights List */}
      {displayInsights.length > 0 && (
        <div className="space-y-3 p-4">
          {displayInsights.map((insight, idx) => (
            <InsightItem key={idx} insight={insight} />
          ))}
        </div>
      )}

      {/* No actionable insights state */}
      {displayInsights.length === 0 && regions.length > 0 && (
        <div className="p-6 text-center text-gray-500">
          <p>
            No significant geo-economic divergences detected. Performance aligns
            with economic indicators.
          </p>
        </div>
      )}

      {/* Region details toggle */}
      {regions.length > 0 && (
        <div className="border-t border-gray-100 bg-gray-50 px-6 py-3">
          <button
            onClick={() => setShowRegions(!showRegions)}
            className="text-sm font-medium text-blue-600 hover:text-blue-700"
          >
            {showRegions
              ? "Hide regional breakdown"
              : `View ${regions.length} regional breakdowns`}
          </button>
        </div>
      )}

      {/* Expanded region list */}
      {showRegions && (
        <div className="max-h-64 overflow-y-auto px-4 pb-4">
          {regions.slice(0, 10).map((region, idx) => (
            <RegionRow key={idx} region={region} />
          ))}
          {regions.length > 10 && (
            <p className="mt-2 text-center text-xs text-gray-500">
              + {regions.length - 10} more regions
            </p>
          )}
        </div>
      )}
    </div>
  );
};

export default GeoInsightsCard;
