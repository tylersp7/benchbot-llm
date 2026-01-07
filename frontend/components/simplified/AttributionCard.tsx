import React, { useState, useEffect, useCallback } from "react";
import { logErrorIfUnexpected } from "@/lib/errors";

interface PlatformAttributionData {
  platform: string;
  attributedConversions: number;
  attributionShare: number;
  spend: number;
  cpa: number;
  confidence: number;
}

interface AttributionResponse {
  ok: boolean;
  result?: {
    totalConversions: number;
    totalRevenue: number;
    platforms: PlatformAttributionData[];
    methodology: string;
    warnings: string[];
  };
  error?: string;
}

interface AttributionCardProps {
  /** Show compact version with fewer platforms */
  compact?: boolean;
  /** Custom class name */
  className?: string;
}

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
 * Get platform icon
 */
function getPlatformIcon(platform: string): string {
  return PLATFORM_ICONS[platform] || "📊";
}

/**
 * Attribution Card for Essentials Dashboard
 *
 * Shows simplified cross-platform attribution view with:
 * - Total conversions
 * - Top platforms by attribution share
 * - Visual bar charts for share comparison
 *
 * Uses proportional spend model by default for simplicity.
 */
export const AttributionCard: React.FC<AttributionCardProps> = ({
  compact = false,
  className = "",
}) => {
  const [data, setData] = useState<PlatformAttributionData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [totalConversions, setTotalConversions] = useState(0);
  const [warnings, setWarnings] = useState<string[]>([]);

  const fetchAttribution = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      // Calculate date range: last 30 days
      const endDate = new Date().toISOString().slice(0, 10);
      const startDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10);

      const res = await fetch("/api/attribution", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "proportional_spend",
          dateRange: { start: startDate, end: endDate },
          includeOverlapAdjustment: true,
        }),
      });

      const result: AttributionResponse = await res.json();

      if (!result.ok || !result.result) {
        throw new Error(result.error || "Failed to fetch attribution data");
      }

      setData(result.result.platforms);
      setTotalConversions(result.result.totalConversions);
      setWarnings(result.result.warnings || []);
    } catch (err) {
      // Suppress expected errors during new user sign-in (no org yet)
      logErrorIfUnexpected("[AttributionCard] Fetch error:", err);
      setError(
        err instanceof Error ? err.message : "Failed to load attribution"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAttribution();
  }, [fetchAttribution]);

  // Loading state
  if (loading) {
    return (
      <div className={`rounded-xl bg-white p-6 shadow ${className}`}>
        <div className="animate-pulse">
          <div className="mb-4 h-6 w-48 rounded bg-gray-200" />
          <div className="mb-3 h-20 rounded bg-gray-100" />
          <div className="space-y-3">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-12 rounded bg-gray-100" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div className={`rounded-xl bg-white p-6 shadow ${className}`}>
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-semibold text-gray-900">
            Platform Attribution
          </h3>
          <span className="text-2xl">🎯</span>
        </div>
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
        <button
          onClick={fetchAttribution}
          className="mt-3 text-sm text-blue-600 hover:underline"
        >
          Try again
        </button>
      </div>
    );
  }

  // Empty state
  if (data.length === 0) {
    return (
      <div className={`rounded-xl bg-white p-6 shadow ${className}`}>
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-semibold text-gray-900">
            Platform Attribution
          </h3>
          <span className="text-2xl">🎯</span>
        </div>
        <div className="py-8 text-center text-gray-500">
          <p className="mb-2">No platform data available</p>
          <p className="text-sm">
            Connect marketing platforms to see attribution insights
          </p>
        </div>
      </div>
    );
  }

  const displayPlatforms = compact ? data.slice(0, 3) : data.slice(0, 5);

  return (
    <div className={`rounded-xl bg-white p-6 shadow ${className}`}>
      {/* Header */}
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold text-gray-900">
            Platform Attribution
          </h3>
          <p className="text-sm text-gray-500">
            How conversions are distributed across platforms
          </p>
        </div>
        <span className="text-2xl">🎯</span>
      </div>

      {/* Total Conversions */}
      <div className="mb-4 rounded-lg bg-blue-50 p-4">
        <p className="text-sm font-medium text-blue-700">
          Total Conversions (30 days)
        </p>
        <p className="text-3xl font-bold text-blue-900">
          {totalConversions.toLocaleString(undefined, {
            maximumFractionDigits: 0,
          })}
        </p>
      </div>

      {/* Platform Breakdown */}
      <div className="space-y-3">
        {displayPlatforms.map(platform => (
          <div
            key={platform.platform}
            className="flex items-center justify-between rounded-lg bg-gray-50 p-3 transition-colors hover:bg-gray-100"
          >
            <div className="flex items-center gap-3">
              <span className="text-2xl">
                {getPlatformIcon(platform.platform)}
              </span>
              <div>
                <p className="font-medium text-gray-900">
                  {formatPlatformName(platform.platform)}
                </p>
                <p className="text-sm text-gray-500">
                  {platform.attributedConversions.toLocaleString(undefined, {
                    maximumFractionDigits: 0,
                  })}{" "}
                  conversions
                </p>
              </div>
            </div>
            <div className="text-right">
              <p className="font-bold text-gray-900">
                {(platform.attributionShare * 100).toFixed(0)}%
              </p>
              <p className="text-xs text-gray-500">
                $
                {platform.cpa.toLocaleString(undefined, {
                  maximumFractionDigits: 0,
                })}{" "}
                CPA
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* Show more if there are hidden platforms */}
      {data.length > displayPlatforms.length && (
        <p className="mt-3 text-center text-sm text-gray-500">
          +{data.length - displayPlatforms.length} more platforms
        </p>
      )}

      {/* Warnings */}
      {warnings.length > 0 && !compact && (
        <div className="mt-4 rounded-lg border border-yellow-200 bg-yellow-50 p-3">
          <p className="text-xs text-yellow-700">{warnings[0]}</p>
        </div>
      )}

      {/* Methodology Note */}
      <p className="mt-4 text-xs italic text-gray-400">
        Attribution based on spend share. Last 30 days.
      </p>
    </div>
  );
};

export default AttributionCard;
