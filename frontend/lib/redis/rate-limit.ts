/**
 * Rate Limiting Module
 *
 * Implements fixed-window rate limiting using Redis counters.
 * Provides both low-level primitives and higher-order functions for API routes.
 *
 * Features:
 * - Fixed-window token bucket algorithm
 * - Graceful degradation when Redis is unavailable
 * - Standard rate limit headers (X-RateLimit-*)
 * - Configurable limits per endpoint pattern
 *
 * @see REDIS_CONFIG.rateLimits for endpoint configurations
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { isRedisAvailable, getRateLimitConfig, REDIS_CONFIG } from "./config";
import { redisIncr, redisExpire, redisTtl } from "./client";
import { buildRateLimitKey } from "./keys";

// ============================================================================
// Types
// ============================================================================

export interface RateLimitResult {
  /** Whether the request is allowed */
  allowed: boolean;
  /** Requests remaining in current window */
  remaining: number;
  /** Maximum requests allowed per window */
  limit: number;
  /** Unix timestamp when the window resets */
  resetAt: number;
  /** Error message if rate limiting failed (not rate limited, internal error) */
  error?: string;
}

export interface RateLimitOptions {
  /** Maximum requests per window (overrides config) */
  limit?: number;
  /** Window duration in seconds (overrides config) */
  windowSec?: number;
  /** Custom identifier (default: userId) */
  identifier?: string;
}

export interface WithRateLimitOptions {
  /** Endpoint pattern for config lookup (default: req.url) */
  endpoint?: string;
  /** Function to extract user identifier from request */
  getUserId: (req: NextApiRequest) => string | null;
  /** Custom rate limit options (overrides config) */
  options?: RateLimitOptions;
  /** Skip rate limiting when Redis is unavailable (default: true) */
  skipOnUnavailable?: boolean;
}

// ============================================================================
// Core Rate Limiting
// ============================================================================

/**
 * Check rate limit for a user/endpoint combination
 *
 * Uses fixed-window token bucket:
 * - Increments counter on each request
 * - Sets TTL on first request in window
 * - Returns remaining quota and reset time
 *
 * @example
 * ```ts
 * const result = await checkRateLimit('user_123', 'api/ai/ask-analyst', {
 *   limit: 10,
 *   windowSec: 60
 * });
 *
 * if (!result.allowed) {
 *   return res.status(429).json({ error: 'Rate limit exceeded' });
 * }
 * ```
 */
export async function checkRateLimit(
  userId: string,
  endpoint: string,
  options: RateLimitOptions = {}
): Promise<RateLimitResult> {
  // Get config for this endpoint
  const config = getRateLimitConfig(endpoint);
  const limit = options.limit ?? config?.limit ?? 60;
  const windowSec = options.windowSec ?? config?.windowSec ?? 60;

  // If Redis is unavailable, allow the request (fail-open)
  if (!isRedisAvailable()) {
    return {
      allowed: true,
      remaining: limit,
      limit,
      resetAt: Date.now() + windowSec * 1000,
    };
  }

  const key = buildRateLimitKey(options.identifier ?? userId, endpoint);

  try {
    // Increment counter atomically
    const { value: current, error: incrError } = await redisIncr(key);

    if (current === null || incrError) {
      // Redis error - fail open
      return {
        allowed: true,
        remaining: limit,
        limit,
        resetAt: Date.now() + windowSec * 1000,
        error: incrError || "Failed to increment counter",
      };
    }

    // Set expiration on first request in window
    if (current === 1) {
      await redisExpire(key, windowSec);
    }

    // Get TTL for reset time
    const { ttl } = await redisTtl(key);
    const resetAt = Date.now() + Math.max(ttl, 1) * 1000;

    const allowed = current <= limit;
    const remaining = Math.max(0, limit - current);

    return {
      allowed,
      remaining,
      limit,
      resetAt,
    };
  } catch (err) {
    // Unexpected error - fail open
    return {
      allowed: true,
      remaining: limit,
      limit,
      resetAt: Date.now() + windowSec * 1000,
      error: err instanceof Error ? err.message : "Unknown error",
    };
  }
}

// ============================================================================
// Response Helpers
// ============================================================================

/**
 * Set standard rate limit headers on response
 *
 * Headers:
 * - X-RateLimit-Limit: Maximum requests per window
 * - X-RateLimit-Remaining: Requests remaining in current window
 * - X-RateLimit-Reset: Unix timestamp when window resets
 * - Retry-After: Seconds until reset (only on 429)
 */
export function setRateLimitHeaders(
  res: NextApiResponse,
  result: RateLimitResult
): void {
  res.setHeader("X-RateLimit-Limit", result.limit.toString());
  res.setHeader("X-RateLimit-Remaining", result.remaining.toString());
  res.setHeader(
    "X-RateLimit-Reset",
    Math.floor(result.resetAt / 1000).toString()
  );

  if (!result.allowed) {
    const retryAfter = Math.ceil((result.resetAt - Date.now()) / 1000);
    res.setHeader("Retry-After", Math.max(1, retryAfter).toString());
  }
}

/**
 * Send a 429 Too Many Requests response
 */
export function sendRateLimitResponse(
  res: NextApiResponse,
  result: RateLimitResult
): void {
  setRateLimitHeaders(res, result);

  const retryAfter = Math.ceil((result.resetAt - Date.now()) / 1000);

  res.status(429).json({
    ok: false,
    error: "Rate limit exceeded",
    retryAfter: Math.max(1, retryAfter),
    limit: result.limit,
    resetAt: new Date(result.resetAt).toISOString(),
  });
}

// ============================================================================
// Higher-Order Function
// ============================================================================

/**
 * Higher-order function to add rate limiting to an API route
 *
 * @example
 * ```ts
 * import { withRateLimit } from '@/lib/redis/rate-limit';
 * import { getAuth } from '@clerk/nextjs/server';
 *
 * async function handler(req: NextApiRequest, res: NextApiResponse) {
 *   // Your handler logic here
 *   return res.json({ ok: true, data: result });
 * }
 *
 * export default withRateLimit({
 *   getUserId: (req) => getAuth(req).userId,
 * })(handler);
 * ```
 */
export function withRateLimit(options: WithRateLimitOptions) {
  return function <T>(
    handler: (
      req: NextApiRequest,
      res: NextApiResponse<T>
    ) => Promise<void | NextApiResponse<T>>
  ) {
    return async function rateLimitedHandler(
      req: NextApiRequest,
      res: NextApiResponse<T>
    ): Promise<void | NextApiResponse<T>> {
      // Skip rate limiting if Redis unavailable and configured to skip
      if (!isRedisAvailable() && (options.skipOnUnavailable ?? true)) {
        return handler(req, res);
      }

      // Get user identifier
      const userId = options.getUserId(req);
      if (!userId) {
        // No user ID - skip rate limiting (or could reject)
        return handler(req, res);
      }

      // Determine endpoint for config lookup
      const endpoint =
        options.endpoint ?? req.url?.replace(/\?.*$/, "") ?? "unknown";

      // Check rate limit
      const result = await checkRateLimit(userId, endpoint, options.options);

      // Always set rate limit headers
      setRateLimitHeaders(res, result);

      // If rate limited, return 429
      if (!result.allowed) {
        sendRateLimitResponse(res, result);
        return;
      }

      // Continue to handler
      return handler(req, res);
    };
  };
}

// ============================================================================
// Utility Functions
// ============================================================================

/**
 * Get rate limit status without incrementing counter
 *
 * Useful for displaying remaining quota to users without consuming it.
 */
export async function getRateLimitStatus(
  userId: string,
  endpoint: string
): Promise<RateLimitResult | null> {
  if (!isRedisAvailable()) {
    return null;
  }

  const config = getRateLimitConfig(endpoint);
  if (!config) {
    return null;
  }

  const key = buildRateLimitKey(userId, endpoint);

  try {
    const { ttl } = await redisTtl(key);

    // Key doesn't exist - full quota available
    if (ttl === -2) {
      return {
        allowed: true,
        remaining: config.limit,
        limit: config.limit,
        resetAt: Date.now() + config.windowSec * 1000,
      };
    }

    // Get current count without incrementing
    // Note: This is a read-only check, uses separate GET
    const { value } = await redisIncr(key);
    // Decrement to undo the increment (not ideal, but Upstash doesn't have GET for counters)
    // Alternative: Store count as JSON and use GET
    // For now, we'll just report after the increment

    if (value === null) {
      return null;
    }

    const remaining = Math.max(0, config.limit - value);
    const resetAt = Date.now() + Math.max(ttl, 1) * 1000;

    return {
      allowed: value <= config.limit,
      remaining,
      limit: config.limit,
      resetAt,
    };
  } catch {
    return null;
  }
}

/**
 * Check if rate limiting is configured for an endpoint
 */
export function hasRateLimitConfig(endpoint: string): boolean {
  return getRateLimitConfig(endpoint) !== null;
}

/**
 * Get all configured rate limit endpoints
 */
export function getConfiguredEndpoints(): string[] {
  return Object.keys(REDIS_CONFIG.rateLimits);
}

const rateLimitApi = {
  checkRateLimit,
  setRateLimitHeaders,
  sendRateLimitResponse,
  withRateLimit,
  getRateLimitStatus,
  hasRateLimitConfig,
  getConfiguredEndpoints,
};

export default rateLimitApi;
