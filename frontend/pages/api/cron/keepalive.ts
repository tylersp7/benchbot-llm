/**
 * Database Keepalive Cron Endpoint
 *
 * REASONING:
 * Free-tier database providers (Supabase, Redis Cloud, Upstash) may shut down
 * databases due to inactivity. This endpoint pings all configured databases
 * daily to prevent automatic deactivation.
 *
 * DESIGN DECISIONS:
 * - Upserts a single row in _keepalive table (PostgreSQL/Supabase)
 * - Sets a key with TTL in Upstash Redis (HTTP API)
 * - Sets a key with TTL in Redis Cloud (TCP connection)
 * - Designed to be fast (~100ms) and run first in orchestrator-daily
 * - Gracefully handles missing/disabled databases
 * - Returns detailed status for observability
 *
 * DATABASES PINGED:
 * - Supabase (PostgreSQL): Upserts _keepalive table row
 * - Upstash Redis (HTTP): Sets benchbot:keepalive key with 48h TTL (via KV_REST_API_URL)
 * - Redis Cloud (TCP): Sets benchbot:keepalive key with 48h TTL (via REDIS_URL)
 *
 * @module pages/api/cron/keepalive
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { validateCronRequest, createCronTimer } from "@/lib/cron-middleware";
import { withPgClient } from "@/lib/server/db";
import { redisSet, redisHealthCheck } from "@/lib/redis/client";
import { isRedisAvailable } from "@/lib/redis/config";
import Redis from "ioredis";

interface PingResult {
  database: string;
  status: "success" | "skipped" | "error";
  latencyMs: number;
  details?: Record<string, unknown>;
  error?: string;
}

interface KeepaliveResponse {
  ok: boolean;
  totalDurationMs: number;
  results: PingResult[];
}

/**
 * Ping Supabase/PostgreSQL by upserting the _keepalive table
 */
async function pingPostgres(): Promise<PingResult> {
  const start = Date.now();

  try {
    const result = await withPgClient(async client => {
      // Upsert the single keepalive row, incrementing ping_count
      const res = await client.query<{ ping_count: number; last_ping: Date }>(
        `
        INSERT INTO _keepalive (id, last_ping, ping_count)
        VALUES (1, NOW(), 1)
        ON CONFLICT (id) DO UPDATE SET
          last_ping = NOW(),
          ping_count = _keepalive.ping_count + 1
        RETURNING ping_count, last_ping
        `
      );

      return res.rows[0];
    });

    return {
      database: "postgres",
      status: "success",
      latencyMs: Date.now() - start,
      details: {
        pingCount: result.ping_count,
        lastPing: result.last_ping.toISOString(),
      },
    };
  } catch (error) {
    return {
      database: "postgres",
      status: "error",
      latencyMs: Date.now() - start,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
}

/**
 * Ping Upstash Redis by setting a keepalive key
 */
async function pingUpstashRedis(): Promise<PingResult> {
  const start = Date.now();

  // Check if Redis is configured and enabled
  if (!isRedisAvailable()) {
    return {
      database: "upstash-redis",
      status: "skipped",
      latencyMs: 0,
      details: { reason: "Redis not configured or disabled" },
    };
  }

  try {
    // First do a health check (PING)
    const healthResult = await redisHealthCheck();

    if (!healthResult.available) {
      return {
        database: "upstash-redis",
        status: "error",
        latencyMs: healthResult.latencyMs,
        error: healthResult.error ?? "Health check failed",
      };
    }

    // Set a keepalive key with 48 hour TTL (ensures it survives if daily cron misses once)
    const setResult = await redisSet(
      "benchbot:keepalive",
      {
        timestamp: new Date().toISOString(),
        source: "cron-keepalive",
      },
      48 * 60 * 60 // 48 hours in seconds
    );

    if (!setResult.success) {
      return {
        database: "upstash-redis",
        status: "error",
        latencyMs: Date.now() - start,
        error: setResult.error ?? "SET failed",
      };
    }

    return {
      database: "upstash-redis",
      status: "success",
      latencyMs: Date.now() - start,
      details: {
        pingLatencyMs: healthResult.latencyMs,
        setLatencyMs: setResult.latencyMs,
      },
    };
  } catch (error) {
    return {
      database: "upstash-redis",
      status: "error",
      latencyMs: Date.now() - start,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
}

/**
 * Ping Redis Cloud (TCP connection via ioredis)
 * Uses REDIS_URL environment variable
 */
async function pingRedisCloud(): Promise<PingResult> {
  const start = Date.now();
  const redisUrl = process.env.REDIS_URL;

  if (!redisUrl) {
    return {
      database: "redis-cloud",
      status: "skipped",
      latencyMs: 0,
      details: { reason: "REDIS_URL not configured" },
    };
  }

  let client: Redis | null = null;

  try {
    // Create Redis client with timeout settings for serverless
    client = new Redis(redisUrl, {
      connectTimeout: 5000, // 5 second connection timeout
      commandTimeout: 3000, // 3 second command timeout
      maxRetriesPerRequest: 1,
      lazyConnect: true, // Don't connect immediately
    });

    // Connect explicitly
    await client.connect();

    const pingStart = Date.now();
    const pingResult = await client.ping();
    const pingLatency = Date.now() - pingStart;

    if (pingResult !== "PONG") {
      throw new Error(`Unexpected PING response: ${pingResult}`);
    }

    // Set keepalive key with 48 hour TTL
    const setStart = Date.now();
    const keepaliveData = JSON.stringify({
      timestamp: new Date().toISOString(),
      source: "cron-keepalive",
    });
    await client.set("benchbot:keepalive", keepaliveData, "EX", 48 * 60 * 60);
    const setLatency = Date.now() - setStart;

    return {
      database: "redis-cloud",
      status: "success",
      latencyMs: Date.now() - start,
      details: {
        pingLatencyMs: pingLatency,
        setLatencyMs: setLatency,
      },
    };
  } catch (error) {
    return {
      database: "redis-cloud",
      status: "error",
      latencyMs: Date.now() - start,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  } finally {
    // Always close the connection
    if (client) {
      try {
        await client.quit();
      } catch {
        // Ignore quit errors
      }
    }
  }
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<KeepaliveResponse | { error: string }>
) {
  // Validate HTTP method - allow both GET and POST
  if (req.method !== "GET" && req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  // Validate authorization
  const auth = validateCronRequest(req);
  if (!auth.authorized) {
    return res
      .status(auth.status)
      .json({ error: auth.error ?? "Unauthorized" });
  }

  const timer = createCronTimer();
  const results: PingResult[] = [];

  console.log(
    JSON.stringify({
      evt: "keepalive_start",
      timestamp: new Date().toISOString(),
    })
  );

  // Ping all databases in parallel for speed
  const [postgresResult, upstashResult, redisCloudResult] = await Promise.all([
    pingPostgres(),
    pingUpstashRedis(),
    pingRedisCloud(),
  ]);

  results.push(postgresResult, upstashResult, redisCloudResult);

  // Determine overall success (at least Postgres should succeed)
  const hasErrors = results.some(r => r.status === "error");
  const postgresOk = postgresResult.status === "success";

  timer.logComplete("keepalive", {
    postgres: postgresResult.status,
    upstashRedis: upstashResult.status,
    redisCloud: redisCloudResult.status,
  });

  console.log(
    JSON.stringify({
      evt: "keepalive_complete",
      ok: postgresOk && !hasErrors,
      results: results.map(r => ({
        database: r.database,
        status: r.status,
        latencyMs: r.latencyMs,
      })),
      timestamp: new Date().toISOString(),
    })
  );

  return res.status(200).json({
    ok: postgresOk && !hasErrors,
    totalDurationMs: timer.getResult().durationMs,
    results,
  });
}
