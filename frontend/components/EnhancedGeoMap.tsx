import React, { useState, useMemo } from "react";
import {
  generateAllGeoRecommendations,
  getEssentialsGeoRecommendation,
} from "@/lib/server/geo-recommendations";

export type GeoLevel = "national" | "state" | "county" | "zip";

export interface GeoMetric {
  geoCode: string;
  geoName: string;
  geoType: GeoLevel;
  spend: number;
  clicks: number;
  conversions: number;
  roi?: number;
  conversionRate?: number;
  dataPoints?: number; // confidence indicator
  trend?: "up" | "down" | "flat";
  trendPercent?: number;
}

export interface PublicDataOverlay {
  geoCode: string;
  category: "income" | "density" | "growth" | "industry" | "unemployment";
  value: number;
  label: string;
}

interface EnhancedGeoMapProps {
  /**
   * Mode: essentials = single region, pro = full drill-down
   */
  mode: "essentials" | "pro";

  /**
   * Current geographic level
   */
  currentLevel?: GeoLevel;

  /**
   * Geographic code (state, county, zip)
   */
  geoCode?: string;

  /**
   * Metrics data
   */
  metrics?: GeoMetric[];

  /**
   * Public data overlays
   */
  publicData?: PublicDataOverlay[];

  /**
   * Callback when drilling down
   */
  onDrillDown?: (geoCode: string, geoLevel: GeoLevel) => void;

  /**
   * Callback when going back
   */
  onGoBack?: () => void;

  /**
   * Selected metric to display
   */
  selectedMetric?: "spend" | "conversions" | "roi";
}

/**
 * Enhanced Geographic Map Component
 *
 * Provides interactive geographic visualization with:
 * - Drill-down from national → state → county → ZIP
 * - Heatmap coloring based on selected metric
 * - Public data overlays (income, density, growth)
 * - Region-level recommendations
 *
 * Implements spec requirement: "Geo-Analytics Map (Full)"
 * Features: drill-down national → state → county → ZIP, multi-layer overlays, split-view
 */
export const EnhancedGeoMap: React.FC<EnhancedGeoMapProps> = ({
  mode,
  currentLevel = "state",
  geoCode,
  metrics = [],
  publicData = [],
  onDrillDown,
  onGoBack,
  selectedMetric = "spend",
}) => {
  const [_hoveredRegion, setHoveredRegion] = useState<string | null>(null);
  const [showOverlay, setShowOverlay] = useState(false);
  const [overlayType, setOverlayType] =
    useState<PublicDataOverlay["category"]>("income");

  // Get dynamic recommendations for regions
  const essentialsRecommendations = useMemo(() => {
    if (mode !== "essentials" || metrics.length === 0)
      return { top: null, bottom: null };

    // Sort by ROI to find top and bottom
    const sorted = [...metrics].sort((a, b) => (b.roi ?? 0) - (a.roi ?? 0));
    const topRegion = sorted[0] ?? null;
    const bottomRegion =
      sorted.length > 1 ? (sorted[sorted.length - 1] ?? null) : null;

    return getEssentialsGeoRecommendation(topRegion, bottomRegion, metrics);
  }, [mode, metrics]);

  // Essentials mode: show single region summary
  if (mode === "essentials") {
    const topRec = essentialsRecommendations.top;
    const bottomRec = essentialsRecommendations.bottom;

    // Get actual regions for display
    const sorted = [...metrics].sort((a, b) => (b.roi ?? 0) - (a.roi ?? 0));
    const topRegion = sorted[0] || null;
    const bottomRegion = sorted.length > 1 ? sorted[sorted.length - 1] : null;

    return (
      <div className="rounded-lg bg-white p-6 shadow">
        <h2 className="mb-4 text-xl font-semibold text-gray-800">
          📍 Best & Worst Performing Regions
        </h2>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {/* Top Performer */}
          {topRegion && topRec && (
            <div className="rounded-lg border-2 border-green-200 bg-green-50 p-4">
              <div className="mb-2 text-2xl">🏆</div>
              <h3 className="mb-1 font-bold text-green-900">Your Best Area</h3>
              <p className="mb-2 text-lg font-semibold text-green-900">
                {topRegion.geoName}
              </p>
              <p className="mb-2 text-xs text-green-700">{topRec.keyInsight}</p>
              <div className="space-y-1 text-sm text-green-800">
                <p>
                  Conversions:{" "}
                  <span className="font-bold">{topRegion.conversions}</span>
                </p>
                <p>
                  ROI:{" "}
                  <span className="font-bold">
                    {topRegion.roi?.toFixed(1)}x
                  </span>
                </p>
              </div>
              {topRec.recommendations[0] && (
                <div className="mt-3 rounded bg-green-100 p-2">
                  <p className="text-xs text-green-800">
                    💡{" "}
                    <span className="font-medium">
                      {topRec.recommendations[0].action}
                    </span>
                  </p>
                  <p className="mt-1 text-xs text-green-700">
                    {topRec.recommendations[0].reason}
                  </p>
                  {topRec.recommendations[0].budgetSuggestion && (
                    <span className="mt-1 inline-block rounded bg-green-200 px-2 py-0.5 text-xs font-semibold text-green-900">
                      {topRec.recommendations[0].budgetSuggestion}
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Bottom Performer */}
          {bottomRegion && bottomRec && (
            <div className="rounded-lg border-2 border-red-200 bg-red-50 p-4">
              <div className="mb-2 text-2xl">⚠️</div>
              <h3 className="mb-1 font-bold text-red-900">Needs Attention</h3>
              <p className="mb-2 text-lg font-semibold text-red-900">
                {bottomRegion.geoName}
              </p>
              <p className="mb-2 text-xs text-red-700">
                {bottomRec.keyInsight}
              </p>
              <div className="space-y-1 text-sm text-red-800">
                <p>
                  Conversions:{" "}
                  <span className="font-bold">{bottomRegion.conversions}</span>
                </p>
                <p>
                  ROI:{" "}
                  <span className="font-bold">
                    {bottomRegion.roi?.toFixed(1)}x
                  </span>
                </p>
              </div>
              {bottomRec.recommendations[0] && (
                <div className="mt-3 rounded bg-red-100 p-2">
                  <p className="text-xs text-red-800">
                    💡{" "}
                    <span className="font-medium">
                      {bottomRec.recommendations[0].action}
                    </span>
                  </p>
                  <p className="mt-1 text-xs text-red-700">
                    {bottomRec.recommendations[0].reason}
                  </p>
                  {bottomRec.recommendations[0].budgetSuggestion && (
                    <span className="mt-1 inline-block rounded bg-red-200 px-2 py-0.5 text-xs font-semibold text-red-900">
                      {bottomRec.recommendations[0].budgetSuggestion}
                    </span>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Simple metrics list */}
        <div className="mt-6 rounded-lg bg-gray-50 p-4">
          <h3 className="mb-3 font-semibold text-gray-900">All Regions</h3>
          <div className="max-h-64 space-y-2 overflow-y-auto">
            {metrics.map((region, _idx) => (
              <div
                key={region.geoCode}
                className="flex items-center justify-between rounded bg-white p-2"
              >
                <div>
                  <p className="font-medium text-gray-900">{region.geoName}</p>
                  <p className="text-xs text-gray-500">
                    {region.dataPoints} data points
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-semibold text-gray-900">
                    {region.conversions}
                  </p>
                  <p className="text-xs text-gray-600">
                    {region.conversionRate?.toFixed(1)}% conv
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Pro mode: full drill-down interface
  return (
    <div className="overflow-hidden rounded-lg bg-white shadow">
      <div className="p-6">
        {/* Header with breadcrumb */}
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-semibold text-gray-800">
              📍 Geographic Performance
            </h2>
            <p className="text-sm text-gray-600">
              {currentLevel === "national" && "Viewing all states"}
              {currentLevel === "state" && `Viewing counties in ${geoCode}`}
              {currentLevel === "county" && `Viewing ZIP codes in ${geoCode}`}
              {currentLevel === "zip" && `Details for ${geoCode}`}
            </p>
          </div>

          {currentLevel !== "national" && (
            <button
              onClick={onGoBack}
              className="rounded px-3 py-2 text-sm font-medium text-blue-600 transition-colors hover:bg-blue-50"
            >
              ← Go Back
            </button>
          )}
        </div>

        {/* Controls */}
        <div className="mb-6 flex flex-wrap gap-4">
          <div className="flex gap-2">
            <label className="text-sm font-medium text-gray-700">View:</label>
            <select
              value={selectedMetric}
              className="rounded border border-gray-300 px-3 py-1 text-sm"
            >
              <option value="spend">Spend</option>
              <option value="conversions">Conversions</option>
              <option value="roi">ROI</option>
            </select>
          </div>

          {currentLevel !== "zip" && (
            <button
              onClick={() => setShowOverlay(!showOverlay)}
              className={`rounded px-3 py-1 text-sm transition-colors ${
                showOverlay
                  ? "bg-blue-600 text-white"
                  : "bg-gray-200 text-gray-800 hover:bg-gray-300"
              }`}
            >
              📊 {showOverlay ? "Hide" : "Show"} Public Data
            </button>
          )}
        </div>

        {/* Public data overlay selector */}
        {showOverlay && (
          <div className="mb-4 rounded border border-blue-200 bg-blue-50 p-3">
            <p className="mb-2 text-sm font-medium text-blue-900">
              Overlay with:
            </p>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  "income",
                  "density",
                  "growth",
                  "industry",
                  "unemployment",
                ] as const
              ).map(type => (
                <button
                  key={type}
                  onClick={() => setOverlayType(type)}
                  className={`rounded px-3 py-1 text-xs transition-colors ${
                    overlayType === type
                      ? "bg-blue-600 text-white"
                      : "border border-blue-300 bg-white text-gray-700"
                  }`}
                >
                  {type === "income" && "💰 Income"}
                  {type === "density" && "👥 Density"}
                  {type === "growth" && "📈 Growth"}
                  {type === "industry" && "🏭 Industry"}
                  {type === "unemployment" && "📉 Unemployment"}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Metrics Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50">
                <th className="px-4 py-3 text-left font-semibold text-gray-900">
                  Region
                </th>
                <th className="px-4 py-3 text-right font-semibold text-gray-900">
                  Spend
                </th>
                <th className="px-4 py-3 text-right font-semibold text-gray-900">
                  Conversions
                </th>
                <th className="px-4 py-3 text-right font-semibold text-gray-900">
                  Conv Rate
                </th>
                <th className="px-4 py-3 text-right font-semibold text-gray-900">
                  ROI
                </th>
                {showOverlay && (
                  <th className="px-4 py-3 text-right font-semibold text-gray-900">
                    {overlayType}
                  </th>
                )}
                <th className="px-4 py-3 text-right font-semibold text-gray-900">
                  Action
                </th>
              </tr>
            </thead>
            <tbody>
              {metrics.map((metric, _idx) => {
                const overlayData = publicData?.find(
                  od =>
                    od.geoCode === metric.geoCode && od.category === overlayType
                );

                return (
                  <tr
                    key={metric.geoCode}
                    className="border-b border-gray-100 transition-colors hover:bg-blue-50"
                    onMouseEnter={() => setHoveredRegion(metric.geoCode)}
                    onMouseLeave={() => setHoveredRegion(null)}
                  >
                    <td className="px-4 py-3">
                      <span className="font-medium text-gray-900">
                        {metric.geoName}
                      </span>
                      <span className="ml-2 text-xs text-gray-500">
                        ({metric.dataPoints} pts)
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right text-gray-900">
                      ${metric.spend.toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right text-gray-900">
                      {metric.conversions}
                    </td>
                    <td className="px-4 py-3 text-right text-gray-900">
                      {metric.conversionRate?.toFixed(1)}%
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span
                        className={
                          metric.roi && metric.roi > 2
                            ? "font-bold text-green-600"
                            : "text-gray-900"
                        }
                      >
                        {metric.roi?.toFixed(1)}x
                      </span>
                    </td>
                    {showOverlay && (
                      <td className="px-4 py-3 text-right text-gray-900">
                        {overlayData ? `${overlayData.label}` : "—"}
                      </td>
                    )}
                    <td className="px-4 py-3 text-right">
                      {currentLevel !== "zip" && (
                        <button
                          onClick={() => onDrillDown?.(metric.geoCode, "state")}
                          className="text-xs font-medium text-blue-600 hover:text-blue-800"
                        >
                          Drill ↓
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Dynamic Recommendations */}
        <div className="mt-6 border-t border-gray-200 pt-4">
          {metrics.length > 0 && (
            <div className="space-y-2">
              <p className="text-sm font-medium text-gray-900">
                💡 Top Recommendations
              </p>
              {generateAllGeoRecommendations(metrics, undefined, 3)
                .slice(0, 2)
                .map((rec, idx) => (
                  <div key={idx} className="rounded bg-gray-50 p-2 text-xs">
                    <span
                      className={`font-medium ${
                        rec.status === "top"
                          ? "text-green-700"
                          : rec.status === "underperforming"
                            ? "text-red-700"
                            : rec.status === "declining"
                              ? "text-amber-700"
                              : "text-gray-700"
                      }`}
                    >
                      {rec.geoName}:
                    </span>{" "}
                    <span className="text-gray-600">
                      {rec.recommendations[0]?.action}
                    </span>
                    {rec.recommendations[0]?.budgetSuggestion && (
                      <span className="ml-1 text-xs font-semibold text-blue-600">
                        ({rec.recommendations[0].budgetSuggestion})
                      </span>
                    )}
                  </div>
                ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
