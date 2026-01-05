/**
 * Idempotency Module
 *
 * Implements request deduplication to prevent duplicate processing of
 * expensive operations (AI requests, exports, data syncs).
 *
 * Features:
 * - Request hashing for deduplication
 * - Configurable TTL per endpoint
 * - Graceful degradation when Redis unavailable
 * - Support for both sync and async results
 *
 * How it works:
 * 1. Hash the request (method + path + body)
 * 2. Check if hash exists in Redis
 * 3. If exists, return cached result
 * 4. If not, execute handler and cache result
 *
 * @see REDIS_CONFIG.idempotencyTtls for endpoint configurations
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { isRedisAvailable, getIdempotencyTtl, REDIS_CONFIG } from "./config";
import { redisGet, redisSet } from "./client";
import { buildIdempotencyKey, hashRequest, stableHash } from "./keys";

// ============================================================================
// Types
// ============================================================================

export interface IdempotencyResult<T> {
  /** The result data */
  data: T;
  /** Whether result was from cache */
  cached: boolean;
  /** The idempotency key used */
  key: string;
  /** TTL in seconds (if cached) */
  ttl?: number;
}

export interface IdempotencyOptions {
  /** TTL in seconds (overrides config) */
  ttl?: number;
  /** Custom request hash (default: auto-generated from method+path+body) */
  requestHash?: string;
  /** Include orgId in hash for tenant isolation */
  orgId?: string;
  /** Include userId in hash for user isolation */
  userId?: string;
}

export interface WithIdempotencyOptions {
  /** Endpoint pattern for TTL lookup (default: req.url) */
  endpoint?: string;
  /** Function to extract org ID from request */
  getOrgId?: (req: NextApiRequest) => string | null;
  /** Function to extract user ID from request */
  getUserId?: (req: NextApiRequest) => string | null;
  /** Custom TTL in seconds (overrides config) */
  ttl?: number;
  /** Skip idempotency when Redis unavailable (default: true) */
  skipOnUnavailable?: boolean;
  /** Fields to include in hash (default: full body) */
  hashFields?: string[];
}

interface StoredIdempotencyResult<T> {
  result: T;
  status: number;
  createdAt: string;
  expiresAt: string;
}

// ============================================================================
// Core Idempotency
// ============================================================================

/**
 * Execute a function with idempotency protection
 *
 * If the same request was recently processed, returns cached result.
 * Otherwise, executes the function and caches the result.
 *
 * @example
 * ```ts
 * const { data, cached } = await withIdempotency(
 *   'POST',
 *   '/api/ai/ask-analyst',
 *   { question: 'What is my ROAS?' },
 *   async () => {
 *     return await processAIRequest(question);
 *   },
 *   { orgId: 'org_123', ttl: 1800 }
 * );
 *
 * if (cached) {
 *   console.log('Returned cached AI response');
 * }
 * ```
 */
export async function executeWithIdempotency<T>(
  method: string,
  path: string,
  body: Record<string, unknown> | undefined,
  handler: () => Promise<T>,
  options: IdempotencyOptions = {}
): Promise<IdempotencyResult<T>> {
  // Get TTL from config or options
  const endpoint = path.replace(/^\//, "").replace(/\?.*$/, "");
  const configTtl = getIdempotencyTtl(endpoint);
  const ttl = options.ttl ?? configTtl ?? 1800; // Default 30 minutes

  // Generate request hash
  const hashInput: Record<string, unknown> = {
    method: method.toUpperCase(),
    path: endpoint,
    body: body || {},
  };

  // Add isolation keys
  if (options.orgId) {
    hashInput.orgId = options.orgId;
  }
  if (options.userId) {
    hashInput.userId = options.userId;
  }

  const requestHash =
    options.requestHash ?? hashRequest(method, endpoint, hashInput);

  const key = buildIdempotencyKey(requestHash);

  // If Redis unavailable, execute without caching
  if (!isRedisAvailable()) {
    const data = await handler();
    return { data, cached: false, key };
  }

  try {
    // Check for existing result
    const { data: existing } = await redisGet<StoredIdempotencyResult<T>>(key);

    if (existing) {
      return {
        data: existing.result,
        cached: true,
        key,
        ttl,
      };
    }

    // Execute handler
    const result = await handler();

    // Store result
    const storedResult: StoredIdempotencyResult<T> = {
      result,
      status: 200,
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + ttl * 1000).toISOString(),
    };

    // Fire and forget - don't block on cache write
    redisSet(key, storedResult, ttl).catch(() => {
      // Silently ignore cache write failures
    });

    return { data: result, cached: false, key };
  } catch {
    // On Redis error, execute handler anyway (fail-open)
    const data = await handler();
    return { data, cached: false, key };
  }
}

/**
 * Check if a request would be deduplicated
 *
 * Useful for checking status without executing.
 */
export async function checkIdempotency(
  method: string,
  path: string,
  body?: Record<string, unknown>,
  options: IdempotencyOptions = {}
): Promise<{ exists: boolean; key: string; data?: unknown }> {
  const endpoint = path.replace(/^\//, "").replace(/\?.*$/, "");

  const hashInput: Record<string, unknown> = {
    method: method.toUpperCase(),
    path: endpoint,
    body: body || {},
  };

  if (options.orgId) hashInput.orgId = options.orgId;
  if (options.userId) hashInput.userId = options.userId;

  const requestHash =
    options.requestHash ?? hashRequest(method, endpoint, hashInput);
  const key = buildIdempotencyKey(requestHash);

  if (!isRedisAvailable()) {
    return { exists: false, key };
  }

  try {
    const { data: existing } =
      await redisGet<StoredIdempotencyResult<unknown>>(key);
    return {
      exists: existing !== null,
      key,
      data: existing?.result,
    };
  } catch {
    return { exists: false, key };
  }
}

// ============================================================================
// Response Helpers
// ============================================================================

/**
 * Set idempotency headers on response
 *
 * Headers:
 * - X-Idempotency-Key: The hash used for deduplication
 * - X-Idempotency-Cached: "true" if result was cached
 */
export function setIdempotencyHeaders(
  res: NextApiResponse,
  result: { key: string; cached: boolean }
): void {
  res.setHeader("X-Idempotency-Key", result.key);
  res.setHeader("X-Idempotency-Cached", result.cached ? "true" : "false");
}

// ============================================================================
// Higher-Order Function
// ============================================================================

/**
 * Higher-order function to add idempotency to an API route
 *
 * @example
 * ```ts
 * import { withIdempotency } from '@/lib/redis/idempotency';
 * import { getAuth } from '@clerk/nextjs/server';
 *
 * async function handler(req: NextApiRequest, res: NextApiResponse) {
 *   const result = await processExpensiveOperation(req.body);
 *   return res.json({ ok: true, data: result });
 * }
 *
 * export default withIdempotencyHandler({
 *   getOrgId: (req) => getAuth(req).orgId,
 *   getUserId: (req) => getAuth(req).userId,
 * })(handler);
 * ```
 */
export function withIdempotencyHandler(options: WithIdempotencyOptions = {}) {
  return function <T>(
    handler: (
      req: NextApiRequest,
      res: NextApiResponse<T>
    ) => Promise<void | NextApiResponse<T>>
  ) {
    return async function idempotentHandler(
      req: NextApiRequest,
      res: NextApiResponse<T>
    ): Promise<void | NextApiResponse<T>> {
      // Only apply to POST/PUT/PATCH methods
      if (!["POST", "PUT", "PATCH"].includes(req.method || "")) {
        return handler(req, res);
      }

      // Skip if Redis unavailable and configured to skip
      if (!isRedisAvailable() && (options.skipOnUnavailable ?? true)) {
        return handler(req, res);
      }

      // Build hash components
      const endpoint =
        options.endpoint ?? req.url?.replace(/\?.*$/, "") ?? "unknown";
      const orgId = options.getOrgId?.(req) ?? undefined;
      const userId = options.getUserId?.(req) ?? undefined;

      // Filter body to specific fields if configured
      let body = req.body as Record<string, unknown> | undefined;
      if (options.hashFields && body) {
        const filteredBody: Record<string, unknown> = {};
        for (const field of options.hashFields) {
          if (field in body) {
            filteredBody[field] = body[field];
          }
        }
        body = filteredBody;
      }

      // Generate hash
      const hashInput: Record<string, unknown> = {
        method: req.method!.toUpperCase(),
        path: endpoint.replace(/^\//, ""),
        body: body || {},
      };
      if (orgId) hashInput.orgId = orgId;
      if (userId) hashInput.userId = userId;

      const requestHash = hashRequest(req.method!, endpoint, hashInput);
      const key = buildIdempotencyKey(requestHash);

      // Check for existing result
      const { data: existing } =
        await redisGet<StoredIdempotencyResult<T>>(key);

      if (existing) {
        setIdempotencyHeaders(res, { key, cached: true });
        return res.status(existing.status).json(existing.result);
      }

      // Capture the response
      let captured: T | null = null;
      let capturedStatus = 200;

      const originalJson = res.json.bind(res);
      const originalStatus = res.status.bind(res);

      res.status = ((code: number) => {
        capturedStatus = code;
        return originalStatus(code);
      }) as typeof res.status;

      res.json = ((data: T) => {
        captured = data;
        return originalJson(data);
      }) as typeof res.json;

      // Execute handler
      const result = await handler(req, res);

      // Store result if successful (2xx)
      if (captured !== null && capturedStatus >= 200 && capturedStatus < 300) {
        const configTtl = getIdempotencyTtl(endpoint.replace(/^\//, ""));
        const ttl = options.ttl ?? configTtl ?? 1800;

        const storedResult: StoredIdempotencyResult<T> = {
          result: captured,
          status: capturedStatus,
          createdAt: new Date().toISOString(),
          expiresAt: new Date(Date.now() + ttl * 1000).toISOString(),
        };

        // Fire and forget
        redisSet(key, storedResult, ttl).catch(() => {});
      }

      // Set headers
      setIdempotencyHeaders(res, { key, cached: false });

      return result;
    };
  };
}

// ============================================================================
// Utility Functions
// ============================================================================

/**
 * Check if idempotency is configured for an endpoint
 */
export function hasIdempotencyConfig(endpoint: string): boolean {
  return getIdempotencyTtl(endpoint) !== null;
}

/**
 * Get all configured idempotency endpoints
 */
export function getConfiguredIdempotencyEndpoints(): string[] {
  return Object.keys(REDIS_CONFIG.idempotencyTtls);
}

/**
 * Generate an idempotency key for a request
 *
 * Useful for client-side key generation
 */
export function generateIdempotencyKey(
  method: string,
  path: string,
  body?: Record<string, unknown>,
  options?: { orgId?: string; userId?: string }
): string {
  // Normalize path: remove leading slash and query string
  const normalizedPath = path.replace(/^\//, "").replace(/\?.*$/, "");

  const hashInput: Record<string, unknown> = {
    method: method.toUpperCase(),
    path: normalizedPath,
    body: body || {},
  };

  if (options?.orgId) hashInput.orgId = options.orgId;
  if (options?.userId) hashInput.userId = options.userId;

  // Use stableHash directly for consistent key generation
  const requestHash = stableHash(hashInput);
  return buildIdempotencyKey(requestHash);
}

const idempotencyApi = {
  executeWithIdempotency,
  checkIdempotency,
  setIdempotencyHeaders,
  withIdempotencyHandler,
  hasIdempotencyConfig,
  getConfiguredIdempotencyEndpoints,
  generateIdempotencyKey,
};

export default idempotencyApi;
