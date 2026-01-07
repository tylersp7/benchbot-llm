/**
 * Cache Primitives
 *
 * High-level caching functions built on top of the Redis client.
 * Includes the withCache HOF for wrapping API handlers.
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { redisGet, redisSet } from "./client";
import { buildKey } from "./keys";
import { getCacheVersion, bumpCacheVersion } from "./cache-version";
import { getNamespaceConfig, isRedisAvailable } from "./config";

// ============================================================================
// Types
// ============================================================================

export interface CacheOptions {
  /** Namespace for the cache (determines TTL) */
  namespace: string;
  /** Override TTL in seconds (uses namespace default if not provided) */
  ttl?: number;
  /** Schema version (default: 'v1') */
  version?: string;
  /** Include cache version in key (enables org-level invalidation) */
  useCacheVersion?: boolean;
}

export interface CacheResult<T> {
  data: T;
  cached: boolean;
  cacheKey?: string;
  latencyMs?: number;
}

export interface WithCacheOptions<T> extends CacheOptions {
  /** Function to extract org ID from request */
  getOrgId: (req: NextApiRequest) => string | null;
  /** Function to generate cache key params from request */
  getKeyParams: (req: NextApiRequest) => Record<string, unknown>;
  /** The actual handler function */
  handler: (req: NextApiRequest, res: NextApiResponse) => Promise<T>;
}

// ============================================================================
// Core Cache Functions
// ============================================================================

/**
 * Get a cached value with org-scoped key
 */
export async function cacheGet<T>(
  orgId: string,
  namespace: string,
  params: Record<string, unknown>,
  options: Partial<CacheOptions> = {}
): Promise<CacheResult<T | null>> {
  if (!isRedisAvailable()) {
    return { data: null, cached: false };
  }

  const { version = "v1", useCacheVersion = true } = options;

  // Get cache version if needed
  const cacheVersion = useCacheVersion
    ? await getCacheVersion(orgId)
    : undefined;

  // Build cache key
  const cacheKey = buildKey({
    orgId,
    namespace,
    version,
    cacheVersion,
    params,
  });

  // Try to get from cache
  const result = await redisGet<T>(cacheKey);

  return {
    data: result.data,
    cached: result.cached,
    cacheKey,
    latencyMs: result.latencyMs,
  };
}

/**
 * Set a cached value with org-scoped key
 */
export async function cacheSet<T>(
  orgId: string,
  namespace: string,
  params: Record<string, unknown>,
  value: T,
  options: Partial<CacheOptions> = {}
): Promise<{ success: boolean; cacheKey: string; latencyMs?: number }> {
  if (!isRedisAvailable()) {
    return {
      success: true,
      cacheKey: "",
    };
  }

  const { version = "v1", ttl, useCacheVersion = true } = options;

  // Get namespace config for TTL
  const namespaceConfig = getNamespaceConfig(namespace);
  const effectiveTtl = ttl ?? namespaceConfig.ttl;

  // Get cache version if needed
  const cacheVersion = useCacheVersion
    ? await getCacheVersion(orgId)
    : undefined;

  // Build cache key
  const cacheKey = buildKey({
    orgId,
    namespace,
    version,
    cacheVersion,
    params,
  });

  // Set in cache
  const result = await redisSet(cacheKey, value, effectiveTtl);

  return {
    success: result.success,
    cacheKey,
    latencyMs: result.latencyMs,
  };
}

/**
 * Get or compute a cached value
 *
 * If the value is in cache, return it.
 * Otherwise, compute it, cache it, and return it.
 */
export async function cacheGetOrCompute<T>(
  orgId: string,
  namespace: string,
  params: Record<string, unknown>,
  compute: () => Promise<T>,
  options: Partial<CacheOptions> = {}
): Promise<CacheResult<T>> {
  // Try cache first
  const cached = await cacheGet<T>(orgId, namespace, params, options);

  if (cached.data !== null) {
    return {
      data: cached.data,
      cached: true,
      cacheKey: cached.cacheKey,
      latencyMs: cached.latencyMs,
    };
  }

  // Cache miss - compute the value
  const computeStart = Date.now();
  const data = await compute();
  const computeTime = Date.now() - computeStart;

  // Store in cache (don't await - fire and forget)
  cacheSet(orgId, namespace, params, data, options).catch(err => {
    console.warn("[Redis] Failed to cache computed value:", err);
  });

  return {
    data,
    cached: false,
    cacheKey: cached.cacheKey,
    latencyMs: computeTime,
  };
}

// ============================================================================
// Stale-While-Revalidate Pattern
// ============================================================================

interface CachedWithTimestamp<T> {
  data: T;
  cachedAt: number;
}

export interface SWROptions extends Partial<CacheOptions> {
  /** Time in seconds after which cached data is considered stale (triggers background refresh) */
  staleTtl: number;
  /** Maximum time in seconds to use cached data (after this, wait for fresh) */
  maxTtl: number;
}

export interface SWRResult<T> extends CacheResult<T> {
  /** Whether a background refresh was triggered */
  revalidating: boolean;
  /** Age of the cached data in seconds */
  age?: number;
}

/**
 * Stale-While-Revalidate cache pattern
 *
 * Returns cached data immediately while refreshing in the background if stale.
 * - Fresh (< staleTtl): Return cached, no refresh
 * - Stale (staleTtl < age < maxTtl): Return cached, trigger background refresh
 * - Expired (> maxTtl): Wait for fresh data
 *
 * @example
 * ```ts
 * const result = await cacheGetOrComputeSWR(
 *   orgId,
 *   "dashboard-simplified",
 *   {},
 *   async () => computeExpensiveData(),
 *   { staleTtl: 60, maxTtl: 300 } // Fresh for 1min, usable for 5min
 * );
 * ```
 */
export async function cacheGetOrComputeSWR<T>(
  orgId: string,
  namespace: string,
  params: Record<string, unknown>,
  compute: () => Promise<T>,
  options: SWROptions
): Promise<SWRResult<T>> {
  const { staleTtl, maxTtl, ...cacheOptions } = options;

  if (!isRedisAvailable()) {
    // No cache - just compute
    const computeStart = Date.now();
    const data = await compute();
    return {
      data,
      cached: false,
      revalidating: false,
      latencyMs: Date.now() - computeStart,
    };
  }

  // Try cache first
  const cached = await cacheGet<CachedWithTimestamp<T>>(
    orgId,
    namespace,
    params,
    { ...cacheOptions, ttl: maxTtl }
  );

  const now = Date.now();

  if (cached.data !== null) {
    const age = (now - cached.data.cachedAt) / 1000;
    const isStale = age > staleTtl;
    const isExpired = age > maxTtl;

    if (!isExpired) {
      // Data is usable (fresh or stale)
      if (isStale) {
        // Trigger background refresh (fire-and-forget)
        setImmediate(() => {
          compute()
            .then(freshData => {
              const wrapped: CachedWithTimestamp<T> = {
                data: freshData,
                cachedAt: Date.now(),
              };
              return cacheSet(orgId, namespace, params, wrapped, {
                ...cacheOptions,
                ttl: maxTtl,
              });
            })
            .catch(err => {
              console.warn("[Redis SWR] Background refresh failed:", err);
            });
        });
      }

      return {
        data: cached.data.data,
        cached: true,
        revalidating: isStale,
        cacheKey: cached.cacheKey,
        latencyMs: cached.latencyMs,
        age: Math.round(age),
      };
    }
    // Data is expired - fall through to compute fresh
  }

  // Cache miss or expired - compute fresh data
  const computeStart = Date.now();
  const data = await compute();
  const computeTime = Date.now() - computeStart;

  // Store with timestamp (don't await - fire and forget)
  const wrapped: CachedWithTimestamp<T> = {
    data,
    cachedAt: Date.now(),
  };
  cacheSet(orgId, namespace, params, wrapped, {
    ...cacheOptions,
    ttl: maxTtl,
  }).catch(err => {
    console.warn("[Redis SWR] Failed to cache computed value:", err);
  });

  return {
    data,
    cached: false,
    revalidating: false,
    cacheKey: cached.cacheKey,
    latencyMs: computeTime,
  };
}

// ============================================================================
// API Handler Wrapper
// ============================================================================

/**
 * Higher-order function for wrapping API handlers with caching
 *
 * @example
 * ```ts
 * export default withCache({
 *   namespace: 'dashboard',
 *   getOrgId: (req) => req.session?.orgId,
 *   getKeyParams: (req) => ({ metric: req.query.metric }),
 *   handler: async (req, res) => {
 *     const data = await fetchDashboardData();
 *     return res.json({ ok: true, data });
 *   },
 * });
 * ```
 */
export function withCache<T>(
  options: WithCacheOptions<T>
): (req: NextApiRequest, res: NextApiResponse) => Promise<void> {
  const {
    namespace,
    ttl,
    version = "v1",
    useCacheVersion = true,
    getOrgId,
    getKeyParams,
    handler,
  } = options;

  return async (req: NextApiRequest, res: NextApiResponse): Promise<void> => {
    // Only cache GET requests
    if (req.method !== "GET") {
      await handler(req, res);
      return;
    }

    // Get org ID
    const orgId = getOrgId(req);
    if (!orgId) {
      // No org ID - can't cache, just run handler
      await handler(req, res);
      return;
    }

    // Check if caching is available
    if (!isRedisAvailable()) {
      res.setHeader("X-Cache", "BYPASS");
      await handler(req, res);
      return;
    }

    // Build cache key
    const params = getKeyParams(req);
    const cacheVersion = useCacheVersion
      ? await getCacheVersion(orgId)
      : undefined;

    const cacheKey = buildKey({
      orgId,
      namespace,
      version,
      cacheVersion,
      params,
    });

    // Try cache first
    const cached = await redisGet<T>(cacheKey);

    if (cached.data !== null) {
      // Cache hit
      res.setHeader("X-Cache", "HIT");
      res.setHeader("X-Cache-Key", cacheKey);
      res.setHeader("X-Cache-Latency", `${cached.latencyMs}ms`);
      res.json(cached.data);
      return;
    }

    // Cache miss - run handler
    res.setHeader("X-Cache", "MISS");
    res.setHeader("X-Cache-Key", cacheKey);

    // Capture the response
    const originalJson = res.json.bind(res);
    let responseData: T | null = null;

    res.json = (data: T) => {
      responseData = data;
      return originalJson(data);
    };

    await handler(req, res);

    // Cache the response if we got data
    if (responseData !== null) {
      const namespaceConfig = getNamespaceConfig(namespace);
      const effectiveTtl = ttl ?? namespaceConfig.ttl;

      redisSet(cacheKey, responseData, effectiveTtl).catch(err => {
        console.warn("[Redis] Failed to cache response:", err);
      });
    }
  };
}

// ============================================================================
// Invalidation Helpers
// ============================================================================

/**
 * Invalidate all caches for an organization
 *
 * This bumps the cache version, causing all existing cached keys to be ignored.
 */
export async function invalidateOrgCache(orgId: string): Promise<boolean> {
  const newVersion = await bumpCacheVersion(orgId);
  return newVersion !== null;
}

/**
 * Wrapper for mutation endpoints that automatically invalidates cache
 *
 * @example
 * ```ts
 * export default withCacheInvalidation({
 *   getOrgId: (req) => req.session?.orgId,
 *   handler: async (req, res) => {
 *     await updateGoal(req.body);
 *     return res.json({ ok: true });
 *   },
 * });
 * ```
 */
export function withCacheInvalidation<T>(options: {
  getOrgId: (req: NextApiRequest) => string | null;
  handler: (req: NextApiRequest, res: NextApiResponse) => Promise<T>;
}): (req: NextApiRequest, res: NextApiResponse) => Promise<void> {
  const { getOrgId, handler } = options;

  return async (req: NextApiRequest, res: NextApiResponse): Promise<void> => {
    // Run the handler first
    await handler(req, res);

    // If response is successful, invalidate cache
    // Check if response was already sent and was successful
    if (res.statusCode >= 200 && res.statusCode < 300) {
      const orgId = getOrgId(req);
      if (orgId) {
        invalidateOrgCache(orgId).catch(err => {
          console.warn(
            "[Redis] Failed to invalidate cache after mutation:",
            err
          );
        });
      }
    }
  };
}

// ============================================================================
// Utility Functions
// ============================================================================

/**
 * Check cache status for debugging
 */
export async function checkCacheStatus(
  orgId: string,
  namespace: string,
  params: Record<string, unknown>
): Promise<{
  available: boolean;
  cacheVersion: number | null;
  cacheKey: string;
  hasValue: boolean;
}> {
  if (!isRedisAvailable()) {
    return {
      available: false,
      cacheVersion: null,
      cacheKey: "",
      hasValue: false,
    };
  }

  const cacheVersion = await getCacheVersion(orgId);
  const cacheKey = buildKey({
    orgId,
    namespace,
    version: "v1",
    cacheVersion,
    params,
  });

  const result = await redisGet(cacheKey);

  return {
    available: true,
    cacheVersion,
    cacheKey,
    hasValue: result.data !== null,
  };
}

const cacheApi = {
  get: cacheGet,
  set: cacheSet,
  getOrCompute: cacheGetOrCompute,
  invalidateOrg: invalidateOrgCache,
  checkStatus: checkCacheStatus,
  withCache,
  withCacheInvalidation,
};

export default cacheApi;
