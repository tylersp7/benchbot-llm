import React, { useState, useEffect, useMemo } from "react";
import { CostDeltaBadge } from "../shared/IndustryDeltaBadge";
import { track } from "../../lib/analytics";
import type { Platform, PlatformFlag } from "../../types/platform-forecast";

interface PlatformData {
  name: Platform;
  score: number;
  forecast: {
    conversions: number;
    roas: number;
    spend: number;
  };
  confidence: number;
  industry_delta: string;
  reason: string;
  flags: PlatformFlag[];
}

type SortKey =
  | "rank"
  | "score"
  | "roas"
  | "conversions"
  | "confidence"
  | "spend";
type SortDirection = "asc" | "desc";

interface PlatformComparisonTableProps {
  /** Show raw forecast values */
  showRawForecasts?: boolean;
  /** Enable CSV export */
  enableExport?: boolean;
  /** Custom className */
  className?: string;
}

/**
 * PlatformComparisonTable Component
 *
 * Enterprise comparison table with full metrics for Pro users:
 * - Sortable columns
 * - Confidence bars
 * - Justification notes
 * - CSV export option
 *
 * Used in the Pro dashboard and ReportBuilder.
 */
export const PlatformComparisonTable = ({
  showRawForecasts = true,
  enableExport = true,
  className = "",
}: PlatformComparisonTableProps) => {
  const [platforms, setPlatforms] = useState<PlatformData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<SortKey>("rank");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");
  const [methodology, setMethodology] = useState<string>("");
  const [generatedAt, setGeneratedAt] = useState<string>("");

  useEffect(() => {
    fetchRecommendations();
  }, []);

  const fetchRecommendations = async () => {
    try {
      setLoading(true);
      const response = await fetch(
        "/api/forecast/recommendations?force_refresh=false"
      );
      const data = await response.json();

      if (data.success && data.data?.platforms) {
        setPlatforms(data.data.platforms);
        setMethodology(data.data.methodology);
        setGeneratedAt(data.data.generated_at);
        track("platform_comparison_viewed", {
          platformCount: data.data.platforms.length,
          cached: data.cached,
        });
      } else {
        setError(data.error || "Failed to load comparison data");
      }
    } catch (err) {
      setError("Failed to load comparison data");
      console.error("[PlatformComparisonTable] Error:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleSort = (key: SortKey) => {
    track("platform_comparison_sorted", {
      sortKey: key,
      direction: sortDirection,
    });

    if (sortKey === key) {
      setSortDirection(sortDirection === "asc" ? "desc" : "asc");
    } else {
      setSortKey(key);
      setSortDirection(key === "rank" ? "asc" : "desc");
    }
  };

  const sortedPlatforms = useMemo(() => {
    const sorted = [...platforms];
    sorted.sort((a, b) => {
      let aValue: number;
      let bValue: number;

      switch (sortKey) {
        case "rank":
          aValue = platforms.indexOf(a);
          bValue = platforms.indexOf(b);
          break;
        case "score":
          aValue = a.score;
          bValue = b.score;
          break;
        case "roas":
          aValue = a.forecast.roas;
          bValue = b.forecast.roas;
          break;
        case "conversions":
          aValue = a.forecast.conversions;
          bValue = b.forecast.conversions;
          break;
        case "confidence":
          aValue = a.confidence;
          bValue = b.confidence;
          break;
        case "spend":
          aValue = a.forecast.spend;
          bValue = b.forecast.spend;
          break;
        default:
          return 0;
      }

      const diff = aValue - bValue;
      return sortDirection === "asc" ? diff : -diff;
    });

    return sorted;
  }, [platforms, sortKey, sortDirection]);

  const handleExport = () => {
    track("platform_comparison_exported", { format: "csv" });

    const headers = [
      "Rank",
      "Platform",
      "Score",
      "ROAS",
      "Conversions",
      "Spend",
      "Confidence",
      "Industry Delta",
      "Status",
      "Reason",
    ];
    const rows = sortedPlatforms.map((p, i) => [
      i + 1,
      getPlatformDisplayName(p.name),
      p.score.toFixed(3),
      p.forecast.roas.toFixed(2),
      p.forecast.conversions.toFixed(0),
      p.forecast.spend.toFixed(0),
      (p.confidence * 100).toFixed(0) + "%",
      p.industry_delta,
      p.flags.join(", "),
      `"${p.reason.replace(/"/g, '""')}"`,
    ]);

    const csv = [headers.join(","), ...rows.map(r => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `platform-comparison-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const getPlatformDisplayName = (platform: Platform): string => {
    const names: Record<Platform, string> = {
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
    return names[platform] || platform;
  };

  const getStatusBadge = (
    flags: PlatformFlag[]
  ): { text: string; color: string } => {
    if (flags.includes("validated")) {
      return { text: "Validated", color: "bg-green-100 text-green-700" };
    }
    if (flags.includes("industry_only")) {
      return { text: "Industry Only", color: "bg-yellow-100 text-yellow-700" };
    }
    return { text: "Limited", color: "bg-red-100 text-red-700" };
  };

  const SortIcon = ({
    active,
    direction,
  }: {
    active: boolean;
    direction: SortDirection;
  }) => (
    <span className={`ml-1 ${active ? "text-blue-600" : "text-gray-400"}`}>
      {active && direction === "desc"
        ? "↓"
        : active && direction === "asc"
          ? "↑"
          : "↕"}
    </span>
  );

  const SortableHeader = ({
    label,
    sortKeyName,
  }: {
    label: string;
    sortKeyName: SortKey;
  }) => (
    <th
      className="cursor-pointer select-none px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500 hover:bg-gray-100"
      onClick={() => handleSort(sortKeyName)}
    >
      <span className="flex items-center">
        {label}
        <SortIcon active={sortKey === sortKeyName} direction={sortDirection} />
      </span>
    </th>
  );

  if (loading) {
    return (
      <div className={`rounded-xl bg-white p-6 shadow-md ${className}`}>
        <div className="animate-pulse">
          <div className="mb-4 h-6 w-48 rounded bg-gray-200" />
          <div className="h-64 rounded bg-gray-100" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className={`rounded-xl bg-white p-6 shadow-md ${className}`}>
        <div className="py-8 text-center">
          <span className="mb-3 block text-3xl">⚠️</span>
          <p className="text-gray-600">{error}</p>
          <button
            onClick={fetchRecommendations}
            className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-700"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (platforms.length === 0) {
    return (
      <div className={`rounded-xl bg-white p-6 shadow-md ${className}`}>
        <div className="py-8 text-center">
          <span className="mb-3 block text-3xl">📊</span>
          <p className="text-gray-600">No platform data available.</p>
          <p className="mt-2 text-sm text-gray-500">
            Connect ad platforms to see comparisons.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`overflow-hidden rounded-xl bg-white shadow-md ${className}`}
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4">
        <div>
          <h3 className="text-lg font-semibold text-gray-900">
            Platform Comparison
          </h3>
          <p className="mt-1 text-xs text-gray-500">
            Methodology: {methodology} | Generated:{" "}
            {new Date(generatedAt).toLocaleString()}
          </p>
        </div>
        {enableExport && (
          <button
            onClick={handleExport}
            className="flex items-center gap-1 rounded-lg border border-gray-300 px-3 py-1.5 text-sm hover:bg-gray-50"
          >
            <span>📥</span> Export CSV
          </button>
        )}
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <SortableHeader label="Rank" sortKeyName="rank" />
              <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                Platform
              </th>
              <SortableHeader label="Score" sortKeyName="score" />
              {showRawForecasts && (
                <>
                  <SortableHeader label="ROAS" sortKeyName="roas" />
                  <SortableHeader
                    label="Conversions"
                    sortKeyName="conversions"
                  />
                  <SortableHeader label="Spend" sortKeyName="spend" />
                </>
              )}
              <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                vs Industry
              </th>
              <SortableHeader label="Confidence" sortKeyName="confidence" />
              <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                Status
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                Notes
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200 bg-white">
            {sortedPlatforms.map((platform, index) => {
              const originalRank = platforms.indexOf(platform) + 1;
              const statusBadge = getStatusBadge(platform.flags);

              return (
                <tr
                  key={platform.name}
                  className={`hover:bg-gray-50 ${index === 0 && sortKey === "rank" ? "bg-green-50" : ""}`}
                >
                  {/* Rank */}
                  <td className="whitespace-nowrap px-4 py-3">
                    <span
                      className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold ${
                        originalRank === 1
                          ? "bg-yellow-100 text-yellow-700"
                          : originalRank === 2
                            ? "bg-gray-100 text-gray-700"
                            : originalRank === 3
                              ? "bg-orange-100 text-orange-700"
                              : "bg-gray-50 text-gray-500"
                      }`}
                    >
                      {originalRank}
                    </span>
                  </td>

                  {/* Platform */}
                  <td className="whitespace-nowrap px-4 py-3">
                    <span className="font-medium text-gray-900">
                      {getPlatformDisplayName(platform.name)}
                    </span>
                  </td>

                  {/* Score */}
                  <td className="whitespace-nowrap px-4 py-3">
                    <div className="flex items-center gap-2">
                      <div className="h-2 w-16 overflow-hidden rounded-full bg-gray-200">
                        <div
                          className="h-full rounded-full bg-blue-500"
                          style={{ width: `${platform.score * 100}%` }}
                        />
                      </div>
                      <span className="text-sm text-gray-700">
                        {(platform.score * 100).toFixed(0)}
                      </span>
                    </div>
                  </td>

                  {/* Raw forecasts */}
                  {showRawForecasts && (
                    <>
                      <td className="whitespace-nowrap px-4 py-3 text-sm text-gray-700">
                        {platform.forecast.roas > 0
                          ? `${platform.forecast.roas.toFixed(2)}x`
                          : "-"}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-sm text-gray-700">
                        {platform.forecast.conversions > 0
                          ? platform.forecast.conversions.toFixed(0)
                          : "-"}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-sm text-gray-700">
                        {platform.forecast.spend > 0
                          ? `$${platform.forecast.spend.toFixed(0)}`
                          : "-"}
                      </td>
                    </>
                  )}

                  {/* Industry delta */}
                  <td className="whitespace-nowrap px-4 py-3">
                    <CostDeltaBadge delta={platform.industry_delta} size="sm" />
                  </td>

                  {/* Confidence */}
                  <td className="whitespace-nowrap px-4 py-3">
                    <div className="flex items-center gap-2">
                      <div className="h-2 w-12 overflow-hidden rounded-full bg-gray-200">
                        <div
                          className={`h-full rounded-full ${
                            platform.confidence >= 0.7
                              ? "bg-green-500"
                              : platform.confidence >= 0.5
                                ? "bg-yellow-500"
                                : "bg-red-400"
                          }`}
                          style={{ width: `${platform.confidence * 100}%` }}
                        />
                      </div>
                      <span className="text-xs text-gray-500">
                        {(platform.confidence * 100).toFixed(0)}%
                      </span>
                    </div>
                  </td>

                  {/* Status */}
                  <td className="whitespace-nowrap px-4 py-3">
                    <span
                      className={`rounded-full px-2 py-1 text-xs ${statusBadge.color}`}
                    >
                      {statusBadge.text}
                    </span>
                  </td>

                  {/* Notes */}
                  <td className="max-w-xs px-4 py-3 text-sm text-gray-600">
                    <p className="line-clamp-2" title={platform.reason}>
                      {platform.reason}
                    </p>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Footer */}
      <div className="border-t border-gray-200 bg-gray-50 px-6 py-3 text-xs text-gray-500">
        <p>
          Scores based on weighted performance formula: (conversions per $1000 ×
          industry multiplier) × confidence. Rankings reflect 30-day rolling
          averages.
        </p>
      </div>
    </div>
  );
};

export default PlatformComparisonTable;
