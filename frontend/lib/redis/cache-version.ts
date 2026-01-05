/**
 * Cache Version Management
 *
 * Implements org-scoped cache versioning for efficient invalidation.
 *
 * Instead of scanning and deleting individual keys when data changes,
 * we simply increment the org's cache version. All cached keys include
 * the cache version (cv=N), so old keys are automatically ignored.
 *
 * Benefits:
 * - O(1) invalidation vs O(n) key scanning
 * - No race conditions during invalidation
 * - Keys naturally expire via TTL
 *
 * Usage:
 * ```ts
 * // Get current version for building cache keys
 * const version = await getCacheVersion('org_123');
 * const key = buildKey({ orgId: 'org_123', namespace: 'dashboard', cacheVersion: version, params });
 *
 * // When org data changes, bump the version
 * await bumpCacheVersion('org_123');
 * ```
 */

import { redisGet, redisIncr, redisSet } from "./client";
import { buildCacheVersionKey } from "./keys";
import { REDIS_CONFIG, isRedisAvailable } from "./config";

// ============================================================================
// In-Memory Fallback
// ============================================================================

/**
 * In-memory cache version store for when Redis is unavailable
 * or during development without Redis
 */
const memoryVersions = new Map<string, number>();

// ============================================================================
// Core Operations
// ============================================================================

/**
 * Get the current cache version for an organization
 *
 * Returns 1 if no version exists (first time)
 * Returns 0 if Redis is disabled (caching effectively disabled)
 */
export async function getCacheVersion(orgId: string): Promise<number> {
  if (!isRedisAvailable()) {
    // Use memory fallback
    return memoryVersions.get(orgId) || 1;
  }

  const key = buildCacheVersionKey(orgId);
  const result = await redisGet<number>(key);

  if (result.data !== null) {
    return result.data;
  }

  // Initialize with version 1 if not exists
  await redisSet(key, 1, 60 * 60 * 24 * 30); // 30 day TTL
  return 1;
}

/**
 * Increment the cache version for an organization
 *
 * Call this whenever org data changes that would invalidate cached values:
 * - Dashboard metrics updated
 * - Goals changed
 * - Data source synced
 * - User preferences changed
 *
 * @returns New cache version, or null if increment failed
 */
export async function bumpCacheVersion(orgId: string): Promise<number | null> {
  if (!isRedisAvailable()) {
    // Use memory fallback
    const current = memoryVersions.get(orgId) || 1;
    const newVersion = current + 1;
    memoryVersions.set(orgId, newVersion);

    if (REDIS_CONFIG.logging.enabled) {
      console.log(
        `[Redis] Cache version bumped (memory): ${orgId} -> ${newVersion}`
      );
    }

    return newVersion;
  }

  const key = buildCacheVersionKey(orgId);
  const result = await redisIncr(key);

  if (result.value !== null) {
    if (REDIS_CONFIG.logging.enabled) {
      console.log(`[Redis] Cache version bumped: ${orgId} -> ${result.value}`);
    }
    return result.value;
  }

  // If INCR failed, try to initialize and retry
  const initResult = await redisSet(key, 2, 60 * 60 * 24 * 30);
  if (initResult.success) {
    return 2;
  }

  return null;
}

/**
 * Reset cache version for an organization
 *
 * Use sparingly - primarily for testing or after major data migrations
 */
export async function resetCacheVersion(
  orgId: string,
  version = 1
): Promise<boolean> {
  if (!isRedisAvailable()) {
    memoryVersions.set(orgId, version);
    return true;
  }

  const key = buildCacheVersionKey(orgId);
  const result = await redisSet(key, version, 60 * 60 * 24 * 30);
  return result.success;
}

/**
 * Get cache versions for multiple organizations
 *
 * Useful for bulk operations or monitoring
 */
export async function getCacheVersions(
  orgIds: string[]
): Promise<Map<string, number>> {
  const versions = new Map<string, number>();

  // Fetch all versions in parallel
  const results = await Promise.all(
    orgIds.map(orgId => getCacheVersion(orgId))
  );

  orgIds.forEach((orgId, index) => {
    versions.set(orgId, results[index]);
  });

  return versions;
}

// ============================================================================
// Invalidation Helpers
// ============================================================================

/**
 * Invalidate all cached data for an organization
 *
 * This is the preferred way to invalidate caches - just bump the version.
 * Old keys will be ignored and eventually expire via TTL.
 */
export async function invalidateOrgCache(orgId: string): Promise<boolean> {
  const newVersion = await bumpCacheVersion(orgId);
  return newVersion !== null;
}

/**
 * Invalidate caches for multiple organizations
 *
 * Useful when a change affects multiple orgs
 */
export async function invalidateOrgCaches(
  orgIds: string[]
): Promise<Map<string, boolean>> {
  const results = new Map<string, boolean>();

  await Promise.all(
    orgIds.map(async orgId => {
      const success = await invalidateOrgCache(orgId);
      results.set(orgId, success);
    })
  );

  return results;
}

// ============================================================================
// Memory Cache Management
// ============================================================================

/**
 * Clear all in-memory cache versions
 *
 * Useful for testing
 */
export function clearMemoryVersions(): void {
  memoryVersions.clear();
}

/**
 * Get all in-memory cache versions
 *
 * Useful for debugging
 */
export function getMemoryVersions(): Map<string, number> {
  return new Map(memoryVersions);
}

const cacheVersionApi = {
  getCacheVersion,
  bumpCacheVersion,
  resetCacheVersion,
  getCacheVersions,
  invalidateOrgCache,
  invalidateOrgCaches,
  clearMemoryVersions,
  getMemoryVersions,
};

export default cacheVersionApi;
