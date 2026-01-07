/**
 * Redis Client Wrapper
 *
 * Provides a thin wrapper around Upstash Redis HTTP API with:
 * - Graceful fallback when Redis is unavailable
 * - Automatic feature flag checking
 * - Timing logs in development
 * - Type-safe operations
 *
 * All operations are fail-open: errors return null/succeed without throwing.
 */

import { REDIS_CONFIG, isRedisAvailable } from "./config";

// ============================================================================
// Types
// ============================================================================

export interface RedisResult<T> {
  data: T | null;
  cached: boolean;
  latencyMs: number;
  error?: string;
}

interface UpstashResponse<T> {
  result: T;
}

// ============================================================================
// Logging
// ============================================================================

function log(
  level: "debug" | "info" | "warn" | "error",
  message: string,
  meta?: Record<string, unknown>
): void {
  if (!REDIS_CONFIG.logging.enabled) return;

  const levels = ["debug", "info", "warn", "error"];
  const configLevel = levels.indexOf(REDIS_CONFIG.logging.level);
  const msgLevel = levels.indexOf(level);

  if (msgLevel >= configLevel) {
    const prefix = `[Redis]`;
    const metaStr = meta ? ` ${JSON.stringify(meta)}` : "";
    console[level](`${prefix} ${message}${metaStr}`);
  }
}

// ============================================================================
// HTTP Client
// ============================================================================

/**
 * Make an HTTP request to Upstash Redis REST API
 */
async function upstashRequest<T>(
  method: "GET" | "POST",
  command: string,
  body?: unknown
): Promise<T | null> {
  const url = process.env.KV_REST_API_URL;
  const token = process.env.KV_REST_API_TOKEN;

  if (!url || !token) {
    log("warn", "KV credentials not configured");
    return null;
  }

  const response = await fetch(`${url}/${command}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  if (!response.ok) {
    if (response.status === 404) {
      return null;
    }
    throw new Error(
      `Upstash request failed: ${response.status} ${response.statusText}`
    );
  }

  const data = (await response.json()) as UpstashResponse<T>;
  return data.result;
}

// ============================================================================
// Core Operations
// ============================================================================

/**
 * Get a value from Redis
 *
 * Returns null if:
 * - Redis is disabled
 * - Key doesn't exist
 * - Any error occurs (graceful fallback)
 */
export async function redisGet<T>(key: string): Promise<RedisResult<T>> {
  const start = Date.now();

  if (!isRedisAvailable()) {
    return { data: null, cached: false, latencyMs: 0 };
  }

  try {
    const result = await upstashRequest<string>(
      "GET",
      `get/${encodeURIComponent(key)}`
    );

    const latencyMs = Date.now() - start;

    if (result === null) {
      log("debug", `MISS: ${key}`, { latencyMs });
      return { data: null, cached: false, latencyMs };
    }

    // Parse JSON value
    const data = JSON.parse(result) as T;
    log("debug", `HIT: ${key}`, { latencyMs });
    return { data, cached: true, latencyMs };
  } catch (err) {
    const latencyMs = Date.now() - start;
    const error = err instanceof Error ? err.message : "Unknown error";
    log("warn", `GET failed: ${key}`, { error, latencyMs });
    return { data: null, cached: false, latencyMs, error };
  }
}

/**
 * Set a value in Redis with TTL
 *
 * Returns true on success, false on failure (graceful)
 */
export async function redisSet<T>(
  key: string,
  value: T,
  ttlSeconds: number
): Promise<{ success: boolean; latencyMs: number; error?: string }> {
  const start = Date.now();

  if (!isRedisAvailable()) {
    return { success: true, latencyMs: 0 }; // Pretend success when disabled
  }

  try {
    // Use Upstash REST API URL format: /set/:key/:value/EX/:seconds
    const encodedValue = encodeURIComponent(JSON.stringify(value));
    await upstashRequest(
      "POST",
      `set/${encodeURIComponent(key)}/${encodedValue}/EX/${ttlSeconds}`
    );

    const latencyMs = Date.now() - start;
    log("debug", `SET: ${key}`, { ttlSeconds, latencyMs });
    return { success: true, latencyMs };
  } catch (err) {
    const latencyMs = Date.now() - start;
    const error = err instanceof Error ? err.message : "Unknown error";
    log("warn", `SET failed: ${key}`, { error, latencyMs });
    return { success: false, latencyMs, error };
  }
}

/**
 * Delete a key from Redis
 *
 * Returns true on success, false on failure (graceful)
 */
export async function redisDel(
  key: string
): Promise<{ success: boolean; latencyMs: number; error?: string }> {
  const start = Date.now();

  if (!isRedisAvailable()) {
    return { success: true, latencyMs: 0 };
  }

  try {
    await upstashRequest("POST", `del/${encodeURIComponent(key)}`);

    const latencyMs = Date.now() - start;
    log("debug", `DEL: ${key}`, { latencyMs });
    return { success: true, latencyMs };
  } catch (err) {
    const latencyMs = Date.now() - start;
    const error = err instanceof Error ? err.message : "Unknown error";
    log("warn", `DEL failed: ${key}`, { error, latencyMs });
    return { success: false, latencyMs, error };
  }
}

/**
 * Increment a counter in Redis
 *
 * Returns the new value, or null on failure
 */
export async function redisIncr(
  key: string
): Promise<{ value: number | null; latencyMs: number; error?: string }> {
  const start = Date.now();

  if (!isRedisAvailable()) {
    return { value: null, latencyMs: 0 };
  }

  try {
    const result = await upstashRequest<number>(
      "POST",
      `incr/${encodeURIComponent(key)}`
    );

    const latencyMs = Date.now() - start;
    log("debug", `INCR: ${key} -> ${result}`, { latencyMs });
    return { value: result, latencyMs };
  } catch (err) {
    const latencyMs = Date.now() - start;
    const error = err instanceof Error ? err.message : "Unknown error";
    log("warn", `INCR failed: ${key}`, { error, latencyMs });
    return { value: null, latencyMs, error };
  }
}

/**
 * Set expiration time on a key
 *
 * Returns true on success, false on failure (graceful)
 */
export async function redisExpire(
  key: string,
  ttlSeconds: number
): Promise<{ success: boolean; latencyMs: number; error?: string }> {
  const start = Date.now();

  if (!isRedisAvailable()) {
    return { success: true, latencyMs: 0 };
  }

  try {
    await upstashRequest(
      "POST",
      `expire/${encodeURIComponent(key)}/${ttlSeconds}`
    );

    const latencyMs = Date.now() - start;
    log("debug", `EXPIRE: ${key} -> ${ttlSeconds}s`, { latencyMs });
    return { success: true, latencyMs };
  } catch (err) {
    const latencyMs = Date.now() - start;
    const error = err instanceof Error ? err.message : "Unknown error";
    log("warn", `EXPIRE failed: ${key}`, { error, latencyMs });
    return { success: false, latencyMs, error };
  }
}

/**
 * Get TTL remaining on a key
 *
 * Returns -2 if key doesn't exist, -1 if no TTL, otherwise TTL in seconds
 */
export async function redisTtl(
  key: string
): Promise<{ ttl: number; latencyMs: number; error?: string }> {
  const start = Date.now();

  if (!isRedisAvailable()) {
    return { ttl: -2, latencyMs: 0 };
  }

  try {
    const result = await upstashRequest<number>(
      "GET",
      `ttl/${encodeURIComponent(key)}`
    );

    const latencyMs = Date.now() - start;
    log("debug", `TTL: ${key} -> ${result}s`, { latencyMs });
    return { ttl: result ?? -2, latencyMs };
  } catch (err) {
    const latencyMs = Date.now() - start;
    const error = err instanceof Error ? err.message : "Unknown error";
    log("warn", `TTL failed: ${key}`, { error, latencyMs });
    return { ttl: -2, latencyMs, error };
  }
}

/**
 * Check if a key exists
 */
export async function redisExists(
  key: string
): Promise<{ exists: boolean; latencyMs: number; error?: string }> {
  const start = Date.now();

  if (!isRedisAvailable()) {
    return { exists: false, latencyMs: 0 };
  }

  try {
    const result = await upstashRequest<number>(
      "GET",
      `exists/${encodeURIComponent(key)}`
    );

    const latencyMs = Date.now() - start;
    const exists = result === 1;
    log("debug", `EXISTS: ${key} -> ${exists}`, { latencyMs });
    return { exists, latencyMs };
  } catch (err) {
    const latencyMs = Date.now() - start;
    const error = err instanceof Error ? err.message : "Unknown error";
    log("warn", `EXISTS failed: ${key}`, { error, latencyMs });
    return { exists: false, latencyMs, error };
  }
}

/**
 * Set a value only if the key doesn't exist (atomic)
 *
 * Returns true if key was set, false if it already existed
 */
export async function redisSetNx<T>(
  key: string,
  value: T,
  ttlSeconds: number
): Promise<{ set: boolean; latencyMs: number; error?: string }> {
  const start = Date.now();

  if (!isRedisAvailable()) {
    return { set: true, latencyMs: 0 }; // Pretend success when disabled
  }

  try {
    // Use SET with NX and EX options
    const result = await upstashRequest<string | null>(
      "POST",
      `set/${encodeURIComponent(key)}/${encodeURIComponent(JSON.stringify(value))}/ex/${ttlSeconds}/nx`
    );

    const latencyMs = Date.now() - start;
    const set = result === "OK";
    log("debug", `SETNX: ${key} -> ${set ? "set" : "exists"}`, { latencyMs });
    return { set, latencyMs };
  } catch (err) {
    const latencyMs = Date.now() - start;
    const error = err instanceof Error ? err.message : "Unknown error";
    log("warn", `SETNX failed: ${key}`, { error, latencyMs });
    return { set: false, latencyMs, error };
  }
}

// ============================================================================
// Health Check
// ============================================================================

/**
 * Check Redis connectivity
 *
 * Returns true if Redis is available and responding
 */
export async function redisHealthCheck(): Promise<{
  available: boolean;
  latencyMs: number;
  error?: string;
}> {
  const start = Date.now();

  if (!isRedisAvailable()) {
    return {
      available: false,
      latencyMs: 0,
      error: "Redis is disabled or not configured",
    };
  }

  try {
    await upstashRequest("GET", "ping");
    const latencyMs = Date.now() - start;
    log("info", "Health check passed", { latencyMs });
    return { available: true, latencyMs };
  } catch (err) {
    const latencyMs = Date.now() - start;
    const error = err instanceof Error ? err.message : "Unknown error";
    log("error", "Health check failed", { error, latencyMs });
    return { available: false, latencyMs, error };
  }
}

const redisClientApi = {
  get: redisGet,
  set: redisSet,
  del: redisDel,
  incr: redisIncr,
  expire: redisExpire,
  ttl: redisTtl,
  exists: redisExists,
  setNx: redisSetNx,
  healthCheck: redisHealthCheck,
};

export default redisClientApi;
