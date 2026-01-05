import React, { useState, useEffect, useMemo, useCallback } from "react";
import type {
  AttributionModelName,
  PlatformAttribution,
} from "@/types/attribution";

/**
 * Platform icon mapping
 */
const PLATFORM_ICONS: Record<string, string> = {
  google_ads: "🔍",
  meta_ads: "📘",
  facebook_ads: "📘",
  instagram_ads: "📸",
  tiktok_ads: "🎵",
  linkedin_ads: "💼",
  microsoft_ads: "🪟",
  amazon_ads: "📦",
  pinterest_ads: "📌",
  snapchat_ads: "👻",
  reddit_ads: "🤖",
  twitter_ads: "🐦",
  youtube_ads: "▶️",
};

/**
 * Format platform name for display
 */
function formatPlatformName(platform: string): string {
  return platform
    .replace(/_ads$/, "")
    .replace(/_/g, " ")
    .split(" ")
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

/**
 * Model options with display names
 */
const MODEL_OPTIONS: Array<{
  value: AttributionModelName;
  label: string;
  description: string;
}> = [
  {
    value: "proportional_spend",
    label: "Proportional (Spend)",
    description: "Allocates conversions by spend share",
  },
  {
    value: "proportional_clicks",
    label: "Proportional (Clicks)",
    description: "Allocates conversions by click share",
  },
  {
    value: "platform_reported",
    label: "Platform Reported",
    description: "Uses platform self-reported conversions",
  },
  {
    value: "linear",
    label: "Linear",
    description: "Equal credit to all platforms",
  },
];

type SortKey =
  | "platform"
  | "attributedConversions"
  | "attributionShare"
  | "spend"
  | "cpa"
  | "roas"
  | "confidence";
type SortDirection = "asc" | "desc";

interface AttributionTableProps {
  /** Custom class name */
  className?: string;
  /** Enable CSV export */
  enableExport?: boolean;
}

/**
 * Attribution Table for Pro Dashboard
 *
 * Full comparison table with:
 * - Model selection
 * - Date range picker
 * - Sortable columns
 * - Export to CSV
 * - Double-counting warnings
 */
export const AttributionTable: React.FC<AttributionTableProps> = ({
  className = "",
  enableExport = true,
}) => {
  const [platforms, setPlatforms] = useState<PlatformAttribution[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedModel, setSelectedModel] =
    useState<AttributionModelName>("proportional_spend");
  const [dateRange, setDateRange] = useState({
    start: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10),
    end: new Date().toISOString().slice(0, 10),
  });
  const [totalConversions, setTotalConversions] = useState(0);
  const [totalRevenue, setTotalRevenue] = useState(0);
  const [methodology, setMethodology] = useState("");
  const [warnings, setWarnings] = useState<string[]>([]);
  const [doubleCounting, setDoubleCounting] = useState<{
    estimated: number;
    percentage: number;
    explanation: string;
  } | null>(null);
  const [sortKey, setSortKey] = useState<SortKey>("attributionShare");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");

  const fetchAttribution = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/attribution", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: selectedModel,
          dateRange,
          includeOverlapAdjustment: true,
        }),
      });

      const data = await res.json();

      if (!data.ok || !data.result) {
        throw new Error(data.error || "Failed to fetch attribution data");
      }

      setPlatforms(data.result.platforms);
      setTotalConversions(data.result.totalConversions);
      setTotalRevenue(data.result.totalRevenue);
      setMethodology(data.result.methodology);
      setWarnings(data.result.warnings || []);
      setDoubleCounting(data.result.doubleCounting || null);
    } catch (err) {
      console.error("[AttributionTable] Fetch error:", err);
      setError(
        err instanceof Error ? err.message : "Failed to load attribution"
      );
    } finally {
      setLoading(false);
    }
  }, [selectedModel, dateRange]);

  useEffect(() => {
    fetchAttribution();
  }, [fetchAttribution]);

  // Sort platforms
  const sortedPlatforms = useMemo(() => {
    return [...platforms].sort((a, b) => {
      let aVal: number | string;
      let bVal: number | string;

      switch (sortKey) {
        case "platform":
          aVal = formatPlatformName(a.platform as string);
          bVal = formatPlatformName(b.platform as string);
          break;
        case "attributedConversions":
          aVal = a.attributedConversions;
          bVal = b.attributedConversions;
          break;
        case "attributionShare":
          aVal = a.attributionShare;
          bVal = b.attributionShare;
          break;
        case "spend":
          aVal = a.spend;
          bVal = b.spend;
          break;
        case "cpa":
          aVal = a.cpa;
          bVal = b.cpa;
          break;
        case "roas":
          aVal = a.roas;
          bVal = b.roas;
          break;
        case "confidence":
          aVal = a.confidence;
          bVal = b.confidence;
          break;
        default:
          aVal = a.attributionShare;
          bVal = b.attributionShare;
      }

      if (typeof aVal === "string" && typeof bVal === "string") {
        return sortDirection === "asc"
          ? aVal.localeCompare(bVal)
          : bVal.localeCompare(aVal);
      }

      return sortDirection === "asc"
        ? (aVal as number) - (bVal as number)
        : (bVal as number) - (aVal as number);
    });
  }, [platforms, sortKey, sortDirection]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDirection(prev => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDirection("desc");
    }
  };

  const handleExport = () => {
    const headers = [
      "Platform",
      "Attributed Conversions",
      "Share %",
      "Platform Reported",
      "Spend",
      "CPA",
      "ROAS",
      "Confidence",
    ];
    const rows = sortedPlatforms.map(p => [
      formatPlatformName(p.platform as string),
      p.attributedConversions.toFixed(2),
      (p.attributionShare * 100).toFixed(1) + "%",
      p.platformReportedConversions.toFixed(0),
      "$" + p.spend.toFixed(2),
      "$" + p.cpa.toFixed(2),
      p.roas.toFixed(2) + "x",
      (p.confidence * 100).toFixed(0) + "%",
    ]);

    const csv = [headers.join(","), ...rows.map(r => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `attribution-${selectedModel}-${dateRange.end}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const SortIcon = ({ column }: { column: SortKey }) => {
    if (sortKey !== column) {
      return <span className="ml-1 text-gray-300">↕</span>;
    }
    return (
      <span className="ml-1 text-blue-500">
        {sortDirection === "asc" ? "↑" : "↓"}
      </span>
    );
  };

  const ConfidenceBadge = ({ confidence }: { confidence: number }) => {
    const percent = confidence * 100;
    let colorClass: string;

    if (percent >= 70) {
      colorClass = "bg-green-100 text-green-700";
    } else if (percent >= 50) {
      colorClass = "bg-yellow-100 text-yellow-700";
    } else {
      colorClass = "bg-red-100 text-red-700";
    }

    return (
      <span className={`rounded-full px-2 py-1 text-xs ${colorClass}`}>
        {percent.toFixed(0)}%
      </span>
    );
  };

  if (error) {
    return (
      <div className={`rounded-xl bg-white p-6 shadow-md ${className}`}>
        <div className="text-center">
          <p className="mb-4 text-red-600">{error}</p>
          <button
            onClick={fetchAttribution}
            className="rounded-lg bg-blue-600 px-4 py-2 text-white hover:bg-blue-700"
          >
            Try Again
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`overflow-hidden rounded-xl bg-white shadow-md ${className}`}
    >
      {/* Header with controls */}
      <div className="border-b border-gray-200 px-6 py-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-lg font-semibold text-gray-900">
              Cross-Platform Attribution
            </h3>
            <p className="text-sm text-gray-500">
              Understand how each platform contributes to conversions
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Model Selector */}
            <select
              value={selectedModel}
              onChange={e =>
                setSelectedModel(e.target.value as AttributionModelName)
              }
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500"
            >
              {MODEL_OPTIONS.map(m => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>

            {/* Date Range */}
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={dateRange.start}
                onChange={e =>
                  setDateRange(prev => ({ ...prev, start: e.target.value }))
                }
                className="rounded-lg border border-gray-300 px-2 py-2 text-sm"
              />
              <span className="text-gray-400">to</span>
              <input
                type="date"
                value={dateRange.end}
                onChange={e =>
                  setDateRange(prev => ({ ...prev, end: e.target.value }))
                }
                className="rounded-lg border border-gray-300 px-2 py-2 text-sm"
              />
            </div>

            {/* Refresh */}
            <button
              onClick={fetchAttribution}
              disabled={loading}
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm hover:bg-gray-50 disabled:opacity-50"
            >
              {loading ? "Loading..." : "Refresh"}
            </button>

            {/* Export */}
            {enableExport && platforms.length > 0 && (
              <button
                onClick={handleExport}
                className="rounded-lg border border-gray-300 px-3 py-2 text-sm hover:bg-gray-50"
              >
                Export CSV
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Double-counting warning */}
      {doubleCounting && doubleCounting.percentage > 10 && (
        <div className="mx-6 mt-4 rounded-lg border border-yellow-200 bg-yellow-50 p-3">
          <p className="text-sm text-yellow-800">
            <strong>Note:</strong> {doubleCounting.explanation}
          </p>
        </div>
      )}

      {/* Summary Stats */}
      {!loading && platforms.length > 0 && (
        <div className="border-b border-gray-200 bg-gray-50 px-6 py-4">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <div>
              <p className="text-xs uppercase tracking-wide text-gray-500">
                Total Conversions
              </p>
              <p className="text-xl font-bold text-gray-900">
                {totalConversions.toLocaleString(undefined, {
                  maximumFractionDigits: 0,
                })}
              </p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-wide text-gray-500">
                Total Revenue
              </p>
              <p className="text-xl font-bold text-gray-900">
                $
                {totalRevenue.toLocaleString(undefined, {
                  maximumFractionDigits: 0,
                })}
              </p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-wide text-gray-500">
                Platforms
              </p>
              <p className="text-xl font-bold text-gray-900">
                {platforms.length}
              </p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-wide text-gray-500">
                Model
              </p>
              <p className="text-xl font-bold text-gray-900">
                {MODEL_OPTIONS.find(m => m.value === selectedModel)?.label ||
                  selectedModel}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Table */}
      {loading ? (
        <div className="animate-pulse p-6">
          <div className="h-64 rounded bg-gray-100" />
        </div>
      ) : platforms.length === 0 ? (
        <div className="p-12 text-center text-gray-500">
          <p className="mb-2 text-lg">No platform data available</p>
          <p className="text-sm">
            Connect marketing platforms to see attribution insights
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th
                  className="cursor-pointer px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500 hover:bg-gray-100"
                  onClick={() => handleSort("platform")}
                >
                  Platform
                  <SortIcon column="platform" />
                </th>
                <th
                  className="cursor-pointer px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500 hover:bg-gray-100"
                  onClick={() => handleSort("attributedConversions")}
                >
                  Attributed Conv.
                  <SortIcon column="attributedConversions" />
                </th>
                <th
                  className="cursor-pointer px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500 hover:bg-gray-100"
                  onClick={() => handleSort("attributionShare")}
                >
                  Share
                  <SortIcon column="attributionShare" />
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                  Platform Reported
                </th>
                <th
                  className="cursor-pointer px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500 hover:bg-gray-100"
                  onClick={() => handleSort("spend")}
                >
                  Spend
                  <SortIcon column="spend" />
                </th>
                <th
                  className="cursor-pointer px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500 hover:bg-gray-100"
                  onClick={() => handleSort("cpa")}
                >
                  CPA
                  <SortIcon column="cpa" />
                </th>
                <th
                  className="cursor-pointer px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500 hover:bg-gray-100"
                  onClick={() => handleSort("roas")}
                >
                  ROAS
                  <SortIcon column="roas" />
                </th>
                <th
                  className="cursor-pointer px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500 hover:bg-gray-100"
                  onClick={() => handleSort("confidence")}
                >
                  Confidence
                  <SortIcon column="confidence" />
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 bg-white">
              {sortedPlatforms.map((p, i) => (
                <tr
                  key={p.platform as string}
                  className={i === 0 ? "bg-green-50" : "hover:bg-gray-50"}
                >
                  <td className="whitespace-nowrap px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className="text-lg">
                        {PLATFORM_ICONS[p.platform as string] || "📊"}
                      </span>
                      <span className="font-medium text-gray-900">
                        {formatPlatformName(p.platform as string)}
                      </span>
                      {i === 0 && (
                        <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs text-green-700">
                          Top
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-gray-700">
                    {p.attributedConversions.toLocaleString(undefined, {
                      maximumFractionDigits: 1,
                    })}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <div className="h-2 w-16 overflow-hidden rounded-full bg-gray-200">
                        <div
                          className="h-full rounded-full bg-blue-500"
                          style={{ width: `${p.attributionShare * 100}%` }}
                        />
                      </div>
                      <span className="text-sm text-gray-600">
                        {(p.attributionShare * 100).toFixed(0)}%
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-gray-500">
                    {p.platformReportedConversions.toLocaleString(undefined, {
                      maximumFractionDigits: 0,
                    })}
                  </td>
                  <td className="px-4 py-3 text-gray-700">
                    $
                    {p.spend.toLocaleString(undefined, {
                      maximumFractionDigits: 0,
                    })}
                  </td>
                  <td className="px-4 py-3 text-gray-700">
                    $
                    {p.cpa.toLocaleString(undefined, {
                      maximumFractionDigits: 2,
                    })}
                  </td>
                  <td className="px-4 py-3 text-gray-700">
                    {p.roas.toFixed(2)}x
                  </td>
                  <td className="px-4 py-3">
                    <ConfidenceBadge confidence={p.confidence} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Footer */}
      {!loading && platforms.length > 0 && (
        <div className="border-t border-gray-200 bg-gray-50 px-6 py-3">
          <p className="text-xs text-gray-500">{methodology}</p>
          {warnings.length > 0 && (
            <p className="mt-1 text-xs text-yellow-600">{warnings.join(" ")}</p>
          )}
        </div>
      )}
    </div>
  );
};

export default AttributionTable;
