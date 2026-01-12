/**
 * Redis Cloud Configuration
 *
 * TCP-based Redis connection for workloads that benefit from persistent connections:
 * - Job queues (BullMQ)
 * - Pub/Sub for real-time notifications
 * - Leaderboards and sorted sets
 * - Session storage with complex operations
 *
 * ARCHITECTURE NOTE:
 * This complements Upstash Redis (HTTP) which handles:
 * - Serverless caching (request/response)
 * - Rate limiting
 * - Idempotency keys
 *
 * Redis Cloud (TCP) is better for:
 * - Long-running connections (queues, pub/sub)
 * - High-throughput operations
 * - Complex Redis commands (MULTI, Lua scripts)
 */

export interface RedisCloudConfig {
  /** Whether Redis Cloud is enabled */
  enabled: boolean;
  /** Connection URL (redis:// or rediss://) */
  url: string | null;
  /** Key prefix for namespacing */
  keyPrefix: string;
  /** Environment name */
  env: string;
  /** Connection settings */
  connection: {
    connectTimeoutMs: number;
    commandTimeoutMs: number;
    maxRetriesPerRequest: number;
    enableReadyCheck: boolean;
    keepAlive: number;
  };
  /** Logging configuration */
  logging: {
    enabled: boolean;
    level: "debug" | "info" | "warn" | "error";
  };
}

function getEnv(): string {
  return process.env.NODE_ENV || "development";
}

/**
 * Redis Cloud configuration
 *
 * Uses REDIS_URL environment variable for connection.
 * Automatically disabled if URL is not set.
 */
export const REDIS_CLOUD_CONFIG: RedisCloudConfig = {
  enabled: !!process.env.REDIS_URL,
  url: process.env.REDIS_URL || null,
  keyPrefix: `benchbot:${getEnv()}`,
  env: getEnv(),
  connection: {
    connectTimeoutMs: Number(process.env.REDIS_CLOUD_CONNECT_TIMEOUT_MS ?? 5000),
    commandTimeoutMs: Number(process.env.REDIS_CLOUD_COMMAND_TIMEOUT_MS ?? 3000),
    maxRetriesPerRequest: Number(process.env.REDIS_CLOUD_MAX_RETRIES ?? 2),
    enableReadyCheck: true,
    keepAlive: 30000, // 30 seconds
  },
  logging: {
    enabled: process.env.NODE_ENV === "development",
    level: (process.env.REDIS_CLOUD_LOG_LEVEL as RedisCloudConfig["logging"]["level"]) || "info",
  },
};

/**
 * Check if Redis Cloud is available and configured
 */
export function isRedisCloudAvailable(): boolean {
  return REDIS_CLOUD_CONFIG.enabled && !!REDIS_CLOUD_CONFIG.url;
}

export default REDIS_CLOUD_CONFIG;
