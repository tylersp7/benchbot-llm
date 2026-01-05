/**
 * LLM Cache Helper
 *
 * Provides stable hashing and caching for LLM responses.
 * Uses in-memory cache for dev, with pluggable KV for production.
 *
 * Cache keys follow the pattern:
 * llm:{orgId}:{tier}:{locale}:{callType}:{promptVersion}:{appVersion}:{payloadHash}
 *
 * @see specs/FunnelLIFT_Multi_LLM_Spec_FLA.md
 */

import * as crypto from "crypto";
import type { OrgContext, LlmCallPurpose } from "./contracts";

// ============================================================================
// Types
// ============================================================================

interface CacheRecord {
  value: string;
  expiresAt: number;
  createdAt: number;
  hitCount: number;
}

interface CacheStats {
  hits: number;
  misses: number;
  size: number;
}

interface CacheConfig {
  defaultTtlSeconds: number;
  maxEntries: number;
  enableLogging: boolean;
}

// ============================================================================
// In-Memory Cache (Development)
// ============================================================================

const memoryCache = new Map<string, CacheRecord>();
const cacheStats: CacheStats = { hits: 0, misses: 0, size: 0 };

const DEFAULT_CONFIG: CacheConfig = {
  defaultTtlSeconds: 60 * 60, // 1 hour
  maxEntries: 1000,
  enableLogging: process.env.NODE_ENV === "development",
};

// ============================================================================
// Hash Functions
// ============================================================================

/**
 * Create a stable hash of a payload for cache keying.
 * Uses deterministic JSON serialization with sorted keys.
 */
export function stableHash(payload: unknown): string {
  const json = stableStringify(payload);
  return crypto.createHash("sha256").update(json).digest("hex").slice(0, 24);
}

/**
 * Deterministic JSON stringify with sorted keys.
 * Handles nested objects and arrays.
 */
function stableStringify(obj: unknown): string {
  if (obj === null || obj === undefined) {
    return "null";
  }

  if (typeof obj !== "object") {
    return JSON.stringify(obj);
  }

  if (Array.isArray(obj)) {
    return "[" + obj.map(stableStringify).join(",") + "]";
  }

  const keys = Object.keys(obj as Record<string, unknown>).sort();
  const pairs = keys.map(key => {
    const value = (obj as Record<string, unknown>)[key];
    return `${JSON.stringify(key)}:${stableStringify(value)}`;
  });

  return "{" + pairs.join(",") + "}";
}

// ============================================================================
// Cache Key Generation
// ============================================================================

/**
 * Generate a cache key for an LLM call.
 *
 * Format: llm:{orgId}:{tier}:{locale}:{callType}:{promptVersion}:{appVersion}:{payloadHash}
 */
export function makeCacheKey(args: {
  org: OrgContext;
  callType: LlmCallPurpose;
  promptVersion: string;
  payload: unknown;
}): string {
  const { org, callType, promptVersion, payload } = args;
  const payloadHash = stableHash(payload);

  return [
    "llm",
    org.orgId,
    org.tier,
    org.locale ?? "en-US",
    callType.replace(".", "_"),
    promptVersion,
    org.appVersion,
    payloadHash,
  ].join(":");
}

/**
 * Generate a short cache key for logging (without full hash).
 */
export function shortCacheKey(key: string): string {
  const parts = key.split(":");
  if (parts.length < 5) return key;

  const orgId = parts[1].slice(0, 8);
  const callType = parts[4];
  const hash = parts[parts.length - 1].slice(0, 8);

  return `${orgId}.../${callType}/${hash}`;
}

// ============================================================================
// Cache Operations
// ============================================================================

/**
 * Get a cached JSON value.
 * Returns null if not found or expired.
 */
export async function cacheGetJson<T>(key: string): Promise<T | null> {
  // Try memory cache first
  const memResult = memoryGet<T>(key);
  if (memResult !== null) {
    return memResult;
  }

  // Try external KV if configured
  if (process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN) {
    try {
      const kvResult = await kvGet<T>(key);
      if (kvResult !== null) {
        // Backfill memory cache for faster subsequent reads
        memorySet(key, kvResult, 60 * 5); // 5 min local TTL
        return kvResult;
      }
    } catch (err) {
      console.warn("[LLM Cache] KV get failed, using memory only:", err);
    }
  }

  cacheStats.misses++;
  return null;
}

/**
 * Set a cached JSON value with TTL.
 */
export async function cacheSetJson(
  key: string,
  value: unknown,
  ttlSeconds: number
): Promise<void> {
  // Always set in memory
  memorySet(key, value, ttlSeconds);

  // Also set in external KV if configured
  if (process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN) {
    try {
      await kvSet(key, value, ttlSeconds);
    } catch (err) {
      console.warn("[LLM Cache] KV set failed:", err);
    }
  }
}

/**
 * Invalidate a cached value.
 */
export async function cacheInvalidate(key: string): Promise<void> {
  memoryCache.delete(key);
  cacheStats.size = memoryCache.size;

  if (process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN) {
    try {
      await kvDelete(key);
    } catch (err) {
      console.warn("[LLM Cache] KV delete failed:", err);
    }
  }
}

/**
 * Invalidate all cached values matching a pattern.
 * Pattern supports * as wildcard.
 */
export async function cacheInvalidatePattern(pattern: string): Promise<number> {
  const regex = new RegExp("^" + pattern.replace(/\*/g, ".*") + "$");
  let count = 0;

  for (const key of Array.from(memoryCache.keys())) {
    if (regex.test(key)) {
      memoryCache.delete(key);
      count++;
    }
  }

  cacheStats.size = memoryCache.size;

  if (DEFAULT_CONFIG.enableLogging) {
    console.log(
      `[LLM Cache] Invalidated ${count} entries matching: ${pattern}`
    );
  }

  return count;
}

/**
 * Get cache statistics.
 */
export function getCacheStats(): CacheStats {
  return {
    ...cacheStats,
    size: memoryCache.size,
  };
}

/**
 * Clear all cached values.
 */
export function cacheClear(): void {
  memoryCache.clear();
  cacheStats.hits = 0;
  cacheStats.misses = 0;
  cacheStats.size = 0;
}

// ============================================================================
// Memory Cache Implementation
// ============================================================================

function memoryGet<T>(key: string): T | null {
  const record = memoryCache.get(key);

  if (!record) {
    return null;
  }

  // Check expiration
  if (Date.now() > record.expiresAt) {
    memoryCache.delete(key);
    cacheStats.size = memoryCache.size;
    return null;
  }

  // Update hit count
  record.hitCount++;
  cacheStats.hits++;

  if (DEFAULT_CONFIG.enableLogging) {
    console.log(
      `[LLM Cache] HIT: ${shortCacheKey(key)} (hits: ${record.hitCount})`
    );
  }

  return JSON.parse(record.value) as T;
}

function memorySet(key: string, value: unknown, ttlSeconds: number): void {
  // Evict oldest entries if at capacity
  if (memoryCache.size >= DEFAULT_CONFIG.maxEntries) {
    evictOldest();
  }

  const now = Date.now();
  memoryCache.set(key, {
    value: JSON.stringify(value),
    expiresAt: now + ttlSeconds * 1000,
    createdAt: now,
    hitCount: 0,
  });

  cacheStats.size = memoryCache.size;

  if (DEFAULT_CONFIG.enableLogging) {
    console.log(`[LLM Cache] SET: ${shortCacheKey(key)} (TTL: ${ttlSeconds}s)`);
  }
}

function evictOldest(): void {
  // Find and remove the oldest entry
  let oldestKey: string | null = null;
  let oldestTime = Infinity;

  for (const [key, record] of Array.from(memoryCache.entries())) {
    if (record.createdAt < oldestTime) {
      oldestTime = record.createdAt;
      oldestKey = key;
    }
  }

  if (oldestKey) {
    memoryCache.delete(oldestKey);
    if (DEFAULT_CONFIG.enableLogging) {
      console.log(`[LLM Cache] EVICT: ${shortCacheKey(oldestKey)}`);
    }
  }
}

// ============================================================================
// External KV Implementation (Vercel KV / Upstash)
// ============================================================================

async function kvGet<T>(key: string): Promise<T | null> {
  const url = process.env.KV_REST_API_URL;
  const token = process.env.KV_REST_API_TOKEN;

  if (!url || !token) return null;

  const response = await fetch(`${url}/get/${encodeURIComponent(key)}`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    if (response.status === 404) return null;
    throw new Error(`KV GET failed: ${response.status}`);
  }

  const data = await response.json();
  if (data.result === null) return null;

  return JSON.parse(data.result) as T;
}

async function kvSet(
  key: string,
  value: unknown,
  ttlSeconds: number
): Promise<void> {
  const url = process.env.KV_REST_API_URL;
  const token = process.env.KV_REST_API_TOKEN;

  if (!url || !token) return;

  const response = await fetch(`${url}/set/${encodeURIComponent(key)}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      value: JSON.stringify(value),
      ex: ttlSeconds,
    }),
  });

  if (!response.ok) {
    throw new Error(`KV SET failed: ${response.status}`);
  }
}

async function kvDelete(key: string): Promise<void> {
  const url = process.env.KV_REST_API_URL;
  const token = process.env.KV_REST_API_TOKEN;

  if (!url || !token) return;

  const response = await fetch(`${url}/del/${encodeURIComponent(key)}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!response.ok && response.status !== 404) {
    throw new Error(`KV DELETE failed: ${response.status}`);
  }
}

// ============================================================================
// Invalidation Triggers
// ============================================================================

/**
 * Invalidate cache when onboarding profile changes.
 */
export async function invalidateOnProfileChange(orgId: string): Promise<void> {
  await cacheInvalidatePattern(`llm:${orgId}:*:*:onboarding_*`);
}

/**
 * Invalidate cache when data sources change.
 */
export async function invalidateOnConnectionChange(
  orgId: string
): Promise<void> {
  await cacheInvalidatePattern(`llm:${orgId}:*:*:onboarding_data_priority:*`);
  await cacheInvalidatePattern(`llm:${orgId}:*:*:dashboard_layout:*`);
}

/**
 * Invalidate cache when forecast inputs change.
 */
export async function invalidateOnForecastChange(orgId: string): Promise<void> {
  await cacheInvalidatePattern(`llm:${orgId}:*:*:forecast_*`);
  await cacheInvalidatePattern(`llm:${orgId}:*:*:recommendations_*`);
}

/**
 * Invalidate cache when KPI enablement changes.
 */
export async function invalidateOnKpiChange(orgId: string): Promise<void> {
  await cacheInvalidatePattern(`llm:${orgId}:*:*:dashboard_layout:*`);
}
