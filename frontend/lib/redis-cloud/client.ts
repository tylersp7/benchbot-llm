/**
 * Redis Cloud Client
 *
 * TCP-based Redis client using ioredis for workloads requiring persistent connections.
 * Implements connection pooling and graceful fallback for serverless environments.
 *
 * USE CASES:
 * - Job queues (BullMQ integration)
 * - Pub/Sub for real-time notifications
 * - Leaderboards and sorted sets
 * - Complex transactions (MULTI/EXEC)
 * - Lua scripting
 *
 * NOTE: For simple caching, rate limiting, and idempotency, use Upstash Redis
 * (lib/redis/client.ts) which is optimized for serverless HTTP requests.
 */

import Redis from "ioredis";
import { REDIS_CLOUD_CONFIG, isRedisCloudAvailable } from "./config";

// Global singleton for connection reuse across serverless invocations
declare global {
  // eslint-disable-next-line no-var
  var __benchbot_redis_cloud: Redis | null | undefined;
}

// ============================================================================
// Logging
// ============================================================================

function log(
  level: "debug" | "info" | "warn" | "error",
  message: string,
  meta?: Record<string, unknown>
): void {
  if (!REDIS_CLOUD_CONFIG.logging.enabled) return;

  const levels = ["debug", "info", "warn", "error"];
  const configLevel = levels.indexOf(REDIS_CLOUD_CONFIG.logging.level);
  const msgLevel = levels.indexOf(level);

  if (msgLevel >= configLevel) {
    const prefix = `[RedisCloud]`;
    const metaStr = meta ? ` ${JSON.stringify(meta)}` : "";
    console[level](`${prefix} ${message}${metaStr}`);
  }
}

// ============================================================================
// Connection Management
// ============================================================================

/**
 * Get or create Redis Cloud connection
 *
 * Uses a global singleton to reuse connections across serverless invocations.
 * Returns null if Redis Cloud is not configured.
 */
export function getRedisCloudClient(): Redis | null {
  if (!isRedisCloudAvailable()) {
    log("debug", "Redis Cloud not available - skipping");
    return null;
  }

  // Return existing connection if available and connected
  if (global.__benchbot_redis_cloud) {
    const status = global.__benchbot_redis_cloud.status;
    if (status === "ready" || status === "connect") {
      return global.__benchbot_redis_cloud;
    }
    // Connection is in bad state, clean up
    log("warn", `Existing connection in bad state: ${status}, recreating`);
    try {
      global.__benchbot_redis_cloud.disconnect();
    } catch {
      // Ignore disconnect errors
    }
    global.__benchbot_redis_cloud = null;
  }

  const url = REDIS_CLOUD_CONFIG.url!;
  const config = REDIS_CLOUD_CONFIG.connection;

  try {
    log("info", "Creating new Redis Cloud connection");

    const client = new Redis(url, {
      connectTimeout: config.connectTimeoutMs,
      commandTimeout: config.commandTimeoutMs,
      maxRetriesPerRequest: config.maxRetriesPerRequest,
      enableReadyCheck: config.enableReadyCheck,
      keepAlive: config.keepAlive,
      lazyConnect: false, // Connect immediately
      retryStrategy: (times: number) => {
        if (times > 3) {
          log("error", `Redis Cloud connection failed after ${times} attempts`);
          return null; // Stop retrying
        }
        const delay = Math.min(times * 200, 2000);
        log("warn", `Redis Cloud retry attempt ${times}, waiting ${delay}ms`);
        return delay;
      },
    });

    // Set up event handlers
    client.on("error", (err) => {
      log("error", "Redis Cloud error", { error: err.message });
    });

    client.on("connect", () => {
      log("info", "Redis Cloud connected");
    });

    client.on("ready", () => {
      log("info", "Redis Cloud ready");
    });

    client.on("close", () => {
      log("info", "Redis Cloud connection closed");
    });

    global.__benchbot_redis_cloud = client;
    return client;
  } catch (error) {
    log("error", "Failed to create Redis Cloud connection", {
      error: error instanceof Error ? error.message : "Unknown error",
    });
    return null;
  }
}

/**
 * Close Redis Cloud connection
 *
 * Call this during graceful shutdown if needed.
 */
export async function closeRedisCloudConnection(): Promise<void> {
  if (global.__benchbot_redis_cloud) {
    try {
      await global.__benchbot_redis_cloud.quit();
      log("info", "Redis Cloud connection closed gracefully");
    } catch (error) {
      log("warn", "Error closing Redis Cloud connection", {
        error: error instanceof Error ? error.message : "Unknown error",
      });
    } finally {
      global.__benchbot_redis_cloud = null;
    }
  }
}

// ============================================================================
// Helper Operations
// ============================================================================

/**
 * Execute a Redis Cloud operation with automatic connection handling
 *
 * Returns null if Redis Cloud is unavailable (graceful fallback).
 */
export async function withRedisCloud<T>(
  operation: (client: Redis) => Promise<T>
): Promise<T | null> {
  const client = getRedisCloudClient();
  if (!client) {
    return null;
  }

  try {
    return await operation(client);
  } catch (error) {
    log("error", "Redis Cloud operation failed", {
      error: error instanceof Error ? error.message : "Unknown error",
    });
    return null;
  }
}

/**
 * Build a namespaced key
 */
export function buildKey(...parts: string[]): string {
  return `${REDIS_CLOUD_CONFIG.keyPrefix}:${parts.join(":")}`;
}

// ============================================================================
// Health Check
// ============================================================================

/**
 * Check Redis Cloud connectivity
 */
export async function redisCloudHealthCheck(): Promise<{
  available: boolean;
  latencyMs: number;
  error?: string;
}> {
  const start = Date.now();

  if (!isRedisCloudAvailable()) {
    return {
      available: false,
      latencyMs: 0,
      error: "Redis Cloud is not configured",
    };
  }

  const client = getRedisCloudClient();
  if (!client) {
    return {
      available: false,
      latencyMs: Date.now() - start,
      error: "Failed to get Redis Cloud client",
    };
  }

  try {
    const result = await client.ping();
    const latencyMs = Date.now() - start;

    if (result !== "PONG") {
      return {
        available: false,
        latencyMs,
        error: `Unexpected PING response: ${result}`,
      };
    }

    log("info", "Health check passed", { latencyMs });
    return { available: true, latencyMs };
  } catch (error) {
    const latencyMs = Date.now() - start;
    const errorMsg = error instanceof Error ? error.message : "Unknown error";
    log("error", "Health check failed", { error: errorMsg, latencyMs });
    return { available: false, latencyMs, error: errorMsg };
  }
}

export default {
  getClient: getRedisCloudClient,
  close: closeRedisCloudConnection,
  withRedisCloud,
  buildKey,
  healthCheck: redisCloudHealthCheck,
};
