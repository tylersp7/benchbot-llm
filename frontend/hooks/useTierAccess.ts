/**
 * useTierAccess Hook
 *
 * Provides subscription tier information and feature access checks
 * for gating features and showing upgrade CTAs in frontend components.
 *
 * Features:
 * - Caches tier info to avoid repeated API calls
 * - Provides helper functions for common access checks
 * - Returns upgrade CTA props ready to pass to UpgradeCTA component
 *
 * @module hooks/useTierAccess
 */

import { useState, useEffect, useCallback, useMemo } from "react";
import type { TierAccessResponse } from "@/pages/api/org/tier-access";
import type { SubscriptionTier } from "@/lib/server/tier-limits";

// Re-export SubscriptionTier for convenience
export type { SubscriptionTier };

export interface UseTierAccessResult {
  /** Whether tier data is loading */
  loading: boolean;
  /** Error message if fetch failed */
  error: string | null;
  /** Current subscription tier */
  tier: SubscriptionTier | null;
  /** Whether data has been fetched successfully */
  ready: boolean;

  // Feature access checks
  /** Whether user can access budget simulator */
  canAccessSimulator: boolean;
  /** Whether user can export reports */
  canExportReports: boolean;
  /** Whether user can use API */
  canUseApi: boolean;
  /** Whether user can white-label */
  canWhiteLabel: boolean;

  // Quota checks
  /** Max data sources allowed (-1 = unlimited) */
  maxDataSources: number;
  /** Max team members allowed (-1 = unlimited) */
  maxTeamMembers: number;
  /** Max unlocked recommendations (-1 = unlimited) */
  maxRecommendations: number;
  /** Forecast horizon in days */
  forecastDays: number;

  // Helper functions
  /** Check if a recommendation at index is locked */
  isRecommendationLocked: (index: number) => boolean;
  /** Check if tier is at least a minimum tier */
  isTierAtLeast: (minTier: SubscriptionTier) => boolean;

  // Upgrade CTAs (ready to pass to UpgradeCTA component)
  getUpgradeCTA: (
    feature: "dataSources" | "recommendations" | "simulator" | "reports" | "api"
  ) => {
    title: string;
    description: string;
    targetTier: SubscriptionTier;
  } | null;

  /** Refetch tier data */
  refresh: () => Promise<void>;
}

// Tier order for comparison
const TIER_ORDER: SubscriptionTier[] = [
  "free",
  "essentials",
  "pro",
  "enterprise",
];

// Module-level cache to share across hook instances
let cachedData: TierAccessResponse | null = null;
let cacheTimestamp = 0;
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

// Subscribers to notify on cache update
const subscribers = new Set<() => void>();

function notifySubscribers() {
  subscribers.forEach(cb => cb());
}

/**
 * Reset cache for testing purposes
 * @internal
 */
export function __resetCacheForTesting(): void {
  cachedData = null;
  cacheTimestamp = 0;
  subscribers.clear();
}

/**
 * Hook for accessing subscription tier info and feature gating
 *
 * @example
 * ```tsx
 * function SimulatorButton() {
 *   const { canAccessSimulator, getUpgradeCTA } = useTierAccess();
 *
 *   if (!canAccessSimulator) {
 *     const cta = getUpgradeCTA('simulator');
 *     return <UpgradeCTA {...cta} feature="simulator" />;
 *   }
 *
 *   return <button>Open Simulator</button>;
 * }
 * ```
 */
export function useTierAccess(
  options: { enabled?: boolean } = {}
): UseTierAccessResult {
  const { enabled = true } = options;
  const [data, setData] = useState<TierAccessResponse | null>(cachedData);
  const [loading, setLoading] = useState(enabled ? !cachedData : false);
  const [error, setError] = useState<string | null>(null);

  const fetchTierAccess = useCallback(async () => {
    // Check cache first
    const now = Date.now();
    if (cachedData && now - cacheTimestamp < CACHE_TTL_MS) {
      setData(cachedData);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/org/tier-access");

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const result: TierAccessResponse = await response.json();

      if (!result.ok) {
        throw new Error("Failed to fetch tier access");
      }

      // Update cache
      cachedData = result;
      cacheTimestamp = now;

      setData(result);
      notifySubscribers();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to fetch tier access";
      setError(message);
      console.error("[useTierAccess] Error:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  // Subscribe to cache updates from other hook instances
  useEffect(() => {
    const handleUpdate = () => {
      if (cachedData) {
        setData(cachedData);
      }
    };

    subscribers.add(handleUpdate);
    return () => {
      subscribers.delete(handleUpdate);
    };
  }, []);

  // Initial fetch
  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    fetchTierAccess();
  }, [fetchTierAccess, enabled]);

  // Helper: Check if recommendation is locked
  const isRecommendationLocked = useCallback(
    (index: number): boolean => {
      if (!data) return true; // Locked by default when loading
      const max = data.quotas.recommendations.max;
      if (max === -1) return false; // Unlimited
      return index >= max;
    },
    [data]
  );

  // Helper: Check tier comparison
  const isTierAtLeast = useCallback(
    (minTier: SubscriptionTier): boolean => {
      if (!data) return false;
      return TIER_ORDER.indexOf(data.tier) >= TIER_ORDER.indexOf(minTier);
    },
    [data]
  );

  // Helper: Get upgrade CTA for a feature
  const getUpgradeCTA = useCallback(
    (
      feature:
        | "dataSources"
        | "recommendations"
        | "simulator"
        | "reports"
        | "api"
    ): {
      title: string;
      description: string;
      targetTier: SubscriptionTier;
    } | null => {
      if (!data) return null;
      return data.upgradeCTAs[feature] || null;
    },
    [data]
  );

  // Memoized result
  const result = useMemo<UseTierAccessResult>(
    () => ({
      loading,
      error,
      tier: data?.tier ?? null,
      ready: !!data,

      // Feature access
      canAccessSimulator: data?.features.simulator ?? false,
      canExportReports: data?.features.reports ?? false,
      canUseApi: data?.features.api ?? false,
      canWhiteLabel: data?.features.whiteLabel ?? false,

      // Quotas
      maxDataSources: data?.quotas.dataSources.max ?? 1,
      maxTeamMembers: data?.quotas.teamMembers.max ?? 1,
      maxRecommendations: data?.quotas.recommendations.max ?? 1,
      forecastDays: data?.quotas.forecastDays ?? 7,

      // Helpers
      isRecommendationLocked,
      isTierAtLeast,
      getUpgradeCTA,
      refresh: fetchTierAccess,
    }),
    [
      loading,
      error,
      data,
      isRecommendationLocked,
      isTierAtLeast,
      getUpgradeCTA,
      fetchTierAccess,
    ]
  );

  return result;
}

export default useTierAccess;
