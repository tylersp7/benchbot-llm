/**
 * Redis Configuration
 *
 * Central configuration for Redis caching, rate limiting, and idempotency.
 * Feature-flagged via REDIS_ENABLED environment variable.
 *
 * @see /home/tyler/.claude/plans/nifty-beaming-lollipop.md
 */

/**
 * Namespace configuration with TTL values in seconds
 */
export interface NamespaceConfig {
  ttl: number;
  description: string;
}

/**
 * Redis configuration object
 */
export interface RedisConfig {
  /** Feature flag - Redis operations are no-ops when false */
  enabled: boolean;
  /** Key prefix including environment */
  keyPrefix: string;
  /** Default TTL in seconds */
  defaultTtl: number;
  /** Environment name */
  env: string;
  /** Namespace-specific TTL configurations */
  namespaces: Record<string, NamespaceConfig>;
  /** Rate limiting configurations */
  rateLimits: Record<string, { limit: number; windowSec: number }>;
  /** Idempotency TTLs by endpoint pattern */
  idempotencyTtls: Record<string, number>;
  /** Logging configuration */
  logging: {
    enabled: boolean;
    level: "debug" | "info" | "warn" | "error";
  };
}

/**
 * Get the current environment name
 */
function getEnv(): string {
  return process.env.NODE_ENV || "development";
}

/**
 * Main Redis configuration
 *
 * All cache operations check `REDIS_CONFIG.enabled` before executing.
 * When disabled, all operations gracefully return null/succeed.
 */
export const REDIS_CONFIG: RedisConfig = {
  // Feature flag - disabled by default for safe rollout
  enabled: process.env.REDIS_ENABLED === "true",

  // Key prefix: benchbot:{env}
  keyPrefix: `benchbot:${getEnv()}`,

  // Default TTL: 60 seconds
  defaultTtl: 60,

  // Environment
  env: getEnv(),

  // Namespace-specific TTLs (shorter for high-churn data)
  namespaces: {
    // Dashboard config changes rarely - longer TTL
    "dashboard-config": {
      ttl: 300, // 5 minutes
      description: "Dashboard configuration (layout, widgets)",
    },
    // Simplified dashboard data - moderate TTL (expensive to compute)
    "dashboard-simplified": {
      ttl: 120, // 2 minutes
      description: "Simplified dashboard metrics, forecasts, recommendations",
    },
    // High-churn dashboard data - short TTL
    dashboard: {
      ttl: 30,
      description: "Dashboard metrics and summaries",
    },
    // Guidance API data - short TTL for KPIs, slightly longer for derived data
    guidance: {
      ttl: 60,
      description: "Zero-lead guidance KPIs and context",
    },
    // Goal progress updates less frequently
    goals: {
      ttl: 60,
      description: "Goal progress tracking",
    },
    // Alerts can have slightly longer TTL
    alerts: {
      ttl: 120,
      description: "Smart alerts and notifications",
    },
    // Recommendations are moderately stable
    recommendations: {
      ttl: 900, // 15 minutes
      description: "Platform recommendations",
    },
    // Forecasts are expensive and change infrequently
    forecast: {
      ttl: 3600, // 1 hour
      description: "Forecast predictions",
    },
    // Benchmarks are very stable
    benchmark: {
      ttl: 7200, // 2 hours
      description: "Industry benchmark data",
    },
  },

  // Rate limiting configurations by endpoint pattern
  rateLimits: {
    // AI endpoints are most expensive (LLM costs)
    "api/ai": {
      limit: 10,
      windowSec: 60,
    },
    // Forecast endpoints are compute-intensive
    "api/forecast": {
      limit: 20,
      windowSec: 60,
    },
    // Export endpoints are resource-intensive
    "api/export": {
      limit: 5,
      windowSec: 60,
    },
    // Guidance endpoints (A/B testing, enhanced guidance)
    // Higher limit since it's frequently polled by dashboard
    "api/guidance": {
      limit: 30,
      windowSec: 60,
    },
  },

  // Idempotency TTLs by endpoint (in seconds)
  idempotencyTtls: {
    "api/ai/ask-analyst": 30 * 60, // 30 minutes
    "api/export": 60 * 60, // 60 minutes
    "api/data-sources/sync": 30 * 60, // 30 minutes
  },

  // Logging configuration
  logging: {
    enabled: process.env.NODE_ENV === "development",
    level:
      (process.env.REDIS_LOG_LEVEL as RedisConfig["logging"]["level"]) ||
      "info",
  },
};

/**
 * Get namespace configuration with fallback to defaults
 */
export function getNamespaceConfig(namespace: string): NamespaceConfig {
  return (
    REDIS_CONFIG.namespaces[namespace] || {
      ttl: REDIS_CONFIG.defaultTtl,
      description: "Default namespace",
    }
  );
}

/**
 * Get rate limit configuration for an endpoint
 */
export function getRateLimitConfig(
  endpoint: string
): { limit: number; windowSec: number } | null {
  // Check for exact match first
  if (REDIS_CONFIG.rateLimits[endpoint]) {
    return REDIS_CONFIG.rateLimits[endpoint];
  }

  // Check for prefix match
  for (const [pattern, config] of Object.entries(REDIS_CONFIG.rateLimits)) {
    if (endpoint.startsWith(pattern)) {
      return config;
    }
  }

  return null;
}

/**
 * Get idempotency TTL for an endpoint
 */
export function getIdempotencyTtl(endpoint: string): number | null {
  // Check for exact match first
  if (REDIS_CONFIG.idempotencyTtls[endpoint]) {
    return REDIS_CONFIG.idempotencyTtls[endpoint];
  }

  // Check for prefix match
  for (const [pattern, ttl] of Object.entries(REDIS_CONFIG.idempotencyTtls)) {
    if (endpoint.startsWith(pattern)) {
      return ttl;
    }
  }

  return null;
}

/**
 * Validate required environment variables for Redis
 * Returns list of missing variables (empty if all present)
 */
export function validateRedisEnv(): string[] {
  const missing: string[] = [];

  if (REDIS_CONFIG.enabled) {
    if (!process.env.KV_REST_API_URL) {
      missing.push("KV_REST_API_URL");
    }
    if (!process.env.KV_REST_API_TOKEN) {
      missing.push("KV_REST_API_TOKEN");
    }
  }

  return missing;
}

/**
 * Check if Redis is properly configured and enabled
 */
export function isRedisAvailable(): boolean {
  return REDIS_CONFIG.enabled && validateRedisEnv().length === 0;
}

export default REDIS_CONFIG;
