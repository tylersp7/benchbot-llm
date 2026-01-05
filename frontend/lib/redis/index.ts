/**
 * Redis Module Public Exports
 *
 * Provides caching, rate limiting, and idempotency for BenchBot.
 *
 * Feature flag: REDIS_ENABLED=true to enable (disabled by default)
 *
 * @example
 * ```ts
 * import { cacheGet, cacheSet, withCache, REDIS_CONFIG } from '@/lib/redis';
 *
 * // Check if Redis is enabled
 * if (REDIS_CONFIG.enabled) {
 *   const cached = await cacheGet('org_123', 'dashboard', { metric: 'roas' });
 * }
 *
 * // Use withCache HOF for API routes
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

// ============================================================================
// Configuration
// ============================================================================

export {
  REDIS_CONFIG,
  getNamespaceConfig,
  getRateLimitConfig,
  getIdempotencyTtl,
  validateRedisEnv,
  isRedisAvailable,
} from "./config";

export type { RedisConfig, NamespaceConfig } from "./config";

// ============================================================================
// Client Operations
// ============================================================================

export {
  redisGet,
  redisSet,
  redisDel,
  redisIncr,
  redisExpire,
  redisTtl,
  redisExists,
  redisSetNx,
  redisHealthCheck,
} from "./client";

export type { RedisResult } from "./client";

// ============================================================================
// Key Utilities
// ============================================================================

export {
  buildKey,
  buildRateLimitKey,
  buildIdempotencyKey,
  buildLockKey,
  buildCacheVersionKey,
  parseKey,
  buildPattern,
  stableHash,
  hashRequest,
  shortKey,
} from "./keys";

export type { KeyParts, BuildKeyOptions } from "./keys";

// ============================================================================
// Cache Version Management
// ============================================================================

export {
  getCacheVersion,
  bumpCacheVersion,
  resetCacheVersion,
  getCacheVersions,
  invalidateOrgCache as invalidateOrgCacheVersion,
  invalidateOrgCaches,
  clearMemoryVersions,
  getMemoryVersions,
} from "./cache-version";

// ============================================================================
// Cache Operations
// ============================================================================

export {
  cacheGet,
  cacheSet,
  cacheGetOrCompute,
  invalidateOrgCache,
  checkCacheStatus,
  withCache,
  withCacheInvalidation,
} from "./cache";

export type { CacheOptions, CacheResult, WithCacheOptions } from "./cache";

// ============================================================================
// Rate Limiting
// ============================================================================

export {
  checkRateLimit,
  setRateLimitHeaders,
  sendRateLimitResponse,
  withRateLimit,
  getRateLimitStatus,
  hasRateLimitConfig,
  getConfiguredEndpoints as getConfiguredRateLimitEndpoints,
} from "./rate-limit";

export type {
  RateLimitResult,
  RateLimitOptions,
  WithRateLimitOptions,
} from "./rate-limit";

// ============================================================================
// Idempotency
// ============================================================================

export {
  executeWithIdempotency,
  checkIdempotency,
  setIdempotencyHeaders,
  withIdempotencyHandler,
  hasIdempotencyConfig,
  getConfiguredIdempotencyEndpoints,
  generateIdempotencyKey,
} from "./idempotency";

export type {
  IdempotencyResult,
  IdempotencyOptions,
  WithIdempotencyOptions,
} from "./idempotency";

// ============================================================================
// Default Export
// ============================================================================

import { REDIS_CONFIG, isRedisAvailable, validateRedisEnv } from "./config";
import { redisHealthCheck } from "./client";
import { getCacheVersion, bumpCacheVersion } from "./cache-version";
import { cacheGet, cacheSet, cacheGetOrCompute, withCache } from "./cache";
import { checkRateLimit, withRateLimit } from "./rate-limit";
import { executeWithIdempotency, withIdempotencyHandler } from "./idempotency";

/**
 * Redis module default export with commonly used functions
 */
const redisApi = {
  // Config
  config: REDIS_CONFIG,
  isAvailable: isRedisAvailable,
  validateEnv: validateRedisEnv,

  // Health
  healthCheck: redisHealthCheck,

  // Cache Version
  getCacheVersion,
  bumpCacheVersion,

  // Cache Operations
  cacheGet,
  cacheSet,
  cacheGetOrCompute,
  withCache,

  // Rate Limiting
  checkRateLimit,
  withRateLimit,

  // Idempotency
  executeWithIdempotency,
  withIdempotencyHandler,
};

export default redisApi;
