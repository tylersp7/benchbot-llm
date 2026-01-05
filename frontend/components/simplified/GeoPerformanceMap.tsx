import React, { useState, useEffect } from "react";
import { track } from "../../lib/analytics";

interface RegionData {
  code: string;
  name: string;
  leads?: number;
  spend?: number;
  costPerLead?: number;
  roas?: number;
  conversions?: number;
}

interface GeoPerformanceMapProps {
  data: RegionData[];
  metric: "leads" | "costPerLead" | "roas" | "spend";
  title?: string;
  onRegionClick?: (region: RegionData) => void;
}

// Simplified US state paths (major states only for performance)
const US_STATE_PATHS: Record<string, { path: string; cx: number; cy: number }> =
  {
    CA: { path: "M47,130 L47,200 L80,230 L100,180 L85,120 Z", cx: 65, cy: 170 },
    TX: {
      path: "M200,200 L280,200 L300,280 L240,300 L180,270 L180,220 Z",
      cx: 235,
      cy: 245,
    },
    FL: {
      path: "M420,260 L470,270 L480,320 L440,340 L400,300 Z",
      cx: 440,
      cy: 295,
    },
    NY: {
      path: "M450,80 L500,70 L510,110 L470,130 L440,100 Z",
      cx: 475,
      cy: 95,
    },
    PA: { path: "M420,110 L480,100 L485,135 L425,145 Z", cx: 452, cy: 122 },
    IL: {
      path: "M340,110 L370,105 L380,170 L340,180 L330,130 Z",
      cx: 355,
      cy: 140,
    },
    OH: { path: "M390,110 L420,105 L425,150 L385,155 Z", cx: 405, cy: 130 },
    GA: { path: "M400,210 L440,200 L450,260 L410,270 Z", cx: 425, cy: 235 },
    NC: { path: "M420,180 L500,165 L495,200 L420,210 Z", cx: 457, cy: 187 },
    MI: { path: "M350,60 L390,55 L400,100 L355,105 Z", cx: 375, cy: 78 },
    WA: { path: "M60,30 L120,25 L125,70 L55,75 Z", cx: 90, cy: 50 },
    AZ: { path: "M100,180 L150,175 L160,240 L105,245 Z", cx: 130, cy: 210 },
    CO: { path: "M160,140 L220,135 L225,185 L160,190 Z", cx: 190, cy: 162 },
    MA: { path: "M500,75 L535,70 L540,90 L505,95 Z", cx: 520, cy: 82 },
    NJ: { path: "M480,105 L500,100 L505,135 L485,140 Z", cx: 492, cy: 120 },
  };

/**
 * Get color based on metric value and type
 */
function getRegionColor(
  region: RegionData,
  metric: GeoPerformanceMapProps["metric"],
  allData: RegionData[]
): string {
  const value = region[metric];
  if (value === undefined || value === null) return "#e5e7eb"; // gray-200

  // Get min/max for normalization
  const values = allData
    .map(r => r[metric])
    .filter((v): v is number => v !== undefined && v !== null);

  if (values.length === 0) return "#e5e7eb";

  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const normalized = (value - min) / range;

  // For cost per lead, lower is better (invert the scale)
  const isLowerBetter = metric === "costPerLead";
  const score = isLowerBetter ? 1 - normalized : normalized;

  // Color scale: red (bad) -> yellow (neutral) -> green (good)
  if (score > 0.66) return "#22c55e"; // green-500
  if (score > 0.33) return "#eab308"; // yellow-500
  return "#ef4444"; // red-500
}

/**
 * Format metric value for display
 */
function formatMetricValue(value: number | undefined, metric: string): string {
  if (value === undefined || value === null) return "N/A";

  switch (metric) {
    case "leads":
    case "conversions":
      return value.toLocaleString();
    case "spend":
    case "costPerLead":
      return `$${value.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
    case "roas":
      return `${value.toFixed(1)}x`;
    default:
      return value.toString();
  }
}

/**
 * Get metric label for display
 */
function getMetricLabel(metric: string): string {
  const labels: Record<string, string> = {
    leads: "Leads",
    costPerLead: "Cost/Lead",
    roas: "ROAS",
    spend: "Spend",
    conversions: "Conversions",
  };
  return labels[metric] || metric;
}

export const GeoPerformanceMap = ({
  data,
  metric,
  title = "Geographic Performance",
  onRegionClick,
}: GeoPerformanceMapProps) => {
  const [hoveredRegion, setHoveredRegion] = useState<RegionData | null>(null);
  const [selectedRegion, setSelectedRegion] = useState<RegionData | null>(null);

  // Track geo map view for analytics
  useEffect(() => {
    if (data && data.length > 0) {
      track("geo_map_viewed", {
        regionCount: data.length,
        metric,
      });
    }
  }, [data, metric]);

  // Create a map for quick lookup
  const dataByCode = new Map(data.map(d => [d.code, d]));

  // Sort data by selected metric for the table view
  const sortedData = [...data].sort((a, b) => {
    const aVal = a[metric] ?? 0;
    const bVal = b[metric] ?? 0;
    // For costPerLead, lower is better
    return metric === "costPerLead" ? aVal - bVal : bVal - aVal;
  });

  const handleRegionClick = (code: string) => {
    const region = dataByCode.get(code);
    if (region) {
      setSelectedRegion(selectedRegion?.code === code ? null : region);
      onRegionClick?.(region);
      // Track region click for analytics
      track("geo_region_clicked", {
        regionCode: code,
        regionName: region.name,
        metric,
        metricValue: region[metric],
      });
    }
  };

  return (
    <div className="rounded-lg bg-white p-4 shadow sm:p-6">
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-lg font-semibold text-gray-800">{title}</h2>
        <div className="flex items-center gap-2 text-sm text-gray-600">
          <span>Showing:</span>
          <span className="font-medium text-gray-900">
            {getMetricLabel(metric)}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Map SVG */}
        <div className="relative">
          <svg
            viewBox="0 0 600 350"
            className="h-auto w-full"
            aria-label="US Geographic Performance Map"
          >
            {/* Background */}
            <rect x="0" y="0" width="600" height="350" fill="#f9fafb" rx="8" />

            {/* State shapes */}
            {Object.entries(US_STATE_PATHS).map(([code, { path, cx, cy }]) => {
              const region = dataByCode.get(code);
              const color = region
                ? getRegionColor(region, metric, data)
                : "#e5e7eb";
              const isHovered = hoveredRegion?.code === code;
              const isSelected = selectedRegion?.code === code;

              return (
                <g key={code}>
                  <path
                    d={path}
                    fill={color}
                    stroke={
                      isSelected ? "#1f2937" : isHovered ? "#6b7280" : "#d1d5db"
                    }
                    strokeWidth={isSelected ? 2 : isHovered ? 1.5 : 1}
                    className="cursor-pointer transition-all duration-200"
                    onMouseEnter={() => region && setHoveredRegion(region)}
                    onMouseLeave={() => setHoveredRegion(null)}
                    onClick={() => handleRegionClick(code)}
                  />
                  <text
                    x={cx}
                    y={cy}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    className="pointer-events-none fill-gray-700 text-xs font-medium"
                  >
                    {code}
                  </text>
                </g>
              );
            })}
          </svg>

          {/* Hover tooltip */}
          {hoveredRegion && (
            <div className="absolute right-2 top-2 rounded-lg border border-gray-200 bg-white p-3 text-sm shadow-lg">
              <div className="font-semibold text-gray-900">
                {hoveredRegion.name}
              </div>
              <div className="mt-1 text-gray-600">
                {getMetricLabel(metric)}:{" "}
                {formatMetricValue(hoveredRegion[metric], metric)}
              </div>
            </div>
          )}

          {/* Legend */}
          <div className="mt-4 flex items-center justify-center gap-4 text-xs text-gray-600">
            <div className="flex items-center gap-1">
              <div className="h-3 w-3 rounded bg-green-500" />
              <span>Best</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="h-3 w-3 rounded bg-yellow-500" />
              <span>Average</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="h-3 w-3 rounded bg-red-500" />
              <span>Needs work</span>
            </div>
          </div>
        </div>

        {/* Data table */}
        <div className="overflow-x-auto">
          <h3 className="mb-2 text-sm font-medium text-gray-700">
            Top Regions by {getMetricLabel(metric)}
          </h3>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200">
                <th className="py-2 text-left font-medium text-gray-600">
                  Region
                </th>
                <th className="py-2 text-right font-medium text-gray-600">
                  Leads
                </th>
                <th className="py-2 text-right font-medium text-gray-600">
                  Spend
                </th>
                <th className="py-2 text-right font-medium text-gray-600">
                  Cost/Lead
                </th>
                <th className="py-2 text-right font-medium text-gray-600">
                  ROAS
                </th>
              </tr>
            </thead>
            <tbody>
              {sortedData.slice(0, 5).map((region, index) => (
                <tr
                  key={region.code}
                  className={`cursor-pointer border-b border-gray-100 hover:bg-gray-50 ${
                    selectedRegion?.code === region.code ? "bg-blue-50" : ""
                  }`}
                  onClick={() => handleRegionClick(region.code)}
                >
                  <td className="py-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-gray-400">{index + 1}</span>
                      <span className="font-medium text-gray-900">
                        {region.name}
                      </span>
                      <span className="text-gray-400">({region.code})</span>
                    </div>
                  </td>
                  <td className="py-2 text-right text-gray-700">
                    {formatMetricValue(region.leads, "leads")}
                  </td>
                  <td className="py-2 text-right text-gray-700">
                    {formatMetricValue(region.spend, "spend")}
                  </td>
                  <td className="py-2 text-right text-gray-700">
                    {formatMetricValue(region.costPerLead, "costPerLead")}
                  </td>
                  <td className="py-2 text-right text-gray-700">
                    {formatMetricValue(region.roas, "roas")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {data.length > 5 && (
            <p className="mt-2 text-center text-xs text-gray-500">
              Showing top 5 of {data.length} regions
            </p>
          )}
        </div>
      </div>

      {/* Selected region details */}
      {selectedRegion && (
        <div className="mt-4 rounded-lg border border-blue-200 bg-blue-50 p-4">
          <h3 className="font-semibold text-blue-900">
            {selectedRegion.name} Details
          </h3>
          <div className="mt-2 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <div className="text-xs text-blue-700">Leads</div>
              <div className="text-lg font-semibold text-blue-900">
                {formatMetricValue(selectedRegion.leads, "leads")}
              </div>
            </div>
            <div>
              <div className="text-xs text-blue-700">Spend</div>
              <div className="text-lg font-semibold text-blue-900">
                {formatMetricValue(selectedRegion.spend, "spend")}
              </div>
            </div>
            <div>
              <div className="text-xs text-blue-700">Cost per Lead</div>
              <div className="text-lg font-semibold text-blue-900">
                {formatMetricValue(selectedRegion.costPerLead, "costPerLead")}
              </div>
            </div>
            <div>
              <div className="text-xs text-blue-700">ROAS</div>
              <div className="text-lg font-semibold text-blue-900">
                {formatMetricValue(selectedRegion.roas, "roas")}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default GeoPerformanceMap;
