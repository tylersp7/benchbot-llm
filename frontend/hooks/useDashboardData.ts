/**
 * SWR-powered hook for dashboard data fetching
 *
 * Benefits over raw fetch():
 * - Client-side caching with automatic deduplication
 * - Stale-while-revalidate pattern built-in
 * - Focus/reconnect revalidation
 * - Error retry with exponential backoff
 * - Shared cache across components
 */
import useSWR, { SWRConfiguration } from "swr";
import type { SimplifiedDashboardData } from "@/types/simplified-dashboard";
import type { DashboardConfig } from "@/lib/schemas/dashboard-config";

// ============================================================================
// Types
// ============================================================================

interface DashboardConfigResponse {
  ok: boolean;
  config: DashboardConfig | null;
  error?: string;
}

interface SimplifiedDataResponse {
  ok: boolean;
  data: SimplifiedDashboardData | null;
  message?: string;
  error?: string;
}

type FetchError = Error & { status?: number };

// ============================================================================
// Fetchers
// ============================================================================

const fetcher = async <T>(url: string): Promise<T> => {
  const response = await fetch(url);
  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(
      typeof payload.error === "string"
        ? payload.error
        : `Request failed (${response.status})`
    ) as FetchError;
    error.status = response.status;
    throw error;
  }

  return payload as T;
};

// ============================================================================
// SWR Configuration
// ============================================================================

const DEFAULT_CONFIG: SWRConfiguration = {
  // Revalidate on focus (user returns to tab)
  revalidateOnFocus: true,
  // Revalidate on reconnect (network restored)
  revalidateOnReconnect: true,
  // Don't revalidate on mount if data exists (use cache)
  revalidateIfStale: true,
  // Dedupe requests within 2 seconds
  dedupingInterval: 2000,
  // Retry on error with exponential backoff
  errorRetryCount: 3,
  errorRetryInterval: 1000,
  // Keep previous data while revalidating
  keepPreviousData: true,
};

// Config-specific settings (rarely changes, longer cache)
const CONFIG_SWR_OPTIONS: SWRConfiguration = {
  ...DEFAULT_CONFIG,
  // Revalidate config every 5 minutes
  refreshInterval: 5 * 60 * 1000,
  // Focus revalidation less aggressive for config
  focusThrottleInterval: 60 * 1000,
};

// Data-specific settings (more dynamic, shorter cache)
const DATA_SWR_OPTIONS: SWRConfiguration = {
  ...DEFAULT_CONFIG,
  // Revalidate data every 2 minutes (aligns with server cache)
  refreshInterval: 2 * 60 * 1000,
  // Focus revalidation more aggressive for data
  focusThrottleInterval: 30 * 1000,
};

// ============================================================================
// Hooks
// ============================================================================

/**
 * Fetch dashboard configuration with SWR caching
 */
export function useDashboardConfig() {
  const { data, error, isLoading, isValidating, mutate } = useSWR<
    DashboardConfigResponse,
    FetchError
  >("/api/dashboard/config", fetcher, CONFIG_SWR_OPTIONS);

  return {
    config: data?.ok ? data.config : null,
    error: error?.message || (data?.ok === false ? data.error : null),
    isLoading,
    isValidating,
    refresh: mutate,
  };
}

/**
 * Fetch simplified dashboard data with SWR caching
 */
export function useSimplifiedData() {
  const { data, error, isLoading, isValidating, mutate } = useSWR<
    SimplifiedDataResponse,
    FetchError
  >("/api/dashboard/simplified-data", fetcher, DATA_SWR_OPTIONS);

  return {
    data: data?.ok ? data.data : null,
    error: error?.message || (data?.ok === false ? data.error : null),
    isLoading,
    isValidating,
    refresh: mutate,
  };
}

/**
 * Combined hook for all dashboard data (parallel fetching)
 *
 * This is the primary hook for SimplifiedDashboard component.
 * SWR automatically deduplicates and caches both requests.
 */
export function useDashboardData() {
  const config = useDashboardConfig();
  const simplified = useSimplifiedData();

  // Combined loading state - true only on initial load
  const isLoading = config.isLoading || simplified.isLoading;

  // Combined validating state - true during background refresh
  const isValidating = config.isValidating || simplified.isValidating;

  // Combined error - show first error encountered
  const error = config.error || simplified.error;

  // Refresh both
  const refresh = async () => {
    await Promise.all([config.refresh(), simplified.refresh()]);
  };

  return {
    config: config.config,
    data: simplified.data,
    isLoading,
    isValidating,
    error,
    refresh,
  };
}

/**
 * Prefetch dashboard data (call before navigation)
 *
 * Use this to warm the cache before user navigates to dashboard.
 * SWR will use this cached data when the hooks are called.
 */
export async function prefetchDashboardData(): Promise<void> {
  const { mutate } = await import("swr");

  // Prefetch both endpoints in parallel
  await Promise.all([
    mutate("/api/dashboard/config", fetcher("/api/dashboard/config")),
    mutate(
      "/api/dashboard/simplified-data",
      fetcher("/api/dashboard/simplified-data")
    ),
  ]);
}
