/**
 * Database Health Check Endpoint
 *
 * REASONING:
 * Provides a robust health check for monitoring and load balancer integration.
 * Returns detailed connection pool statistics and query latency metrics.
 *
 * FEATURES:
 * - Query timeout protection (prevents hanging health checks)
 * - Connection pool statistics (idle, waiting, total)
 * - Postgres version for debugging
 * - Degradation detection based on latency thresholds
 *
 * USAGE:
 * - GET /api/health/db - Returns health status
 * - Use for Kubernetes liveness/readiness probes
 * - Use for load balancer health checks
 *
 * @route GET /api/health/db
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { withPgClient, getPoolStats } from "@/lib/server/db";

interface DbHealthResponse {
  ok: boolean;
  status: "healthy" | "degraded" | "down";
  latencyMs: number;
  pool: {
    total: number;
    idle: number;
    waiting: number;
  };
  version?: string;
  error?: string;
  timestamp: string;
}

// Thresholds for health status determination
const LATENCY_DEGRADED_MS = 200; // >200ms = degraded
const LATENCY_DOWN_MS = 5000; // >5s = timeout/down
const QUERY_TIMEOUT_MS = 5000; // Query timeout

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<DbHealthResponse>
) {
  // Only allow GET requests
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({
      ok: false,
      status: "down",
      latencyMs: 0,
      pool: { total: 0, idle: 0, waiting: 0 },
      error: "Method not allowed",
      timestamp: new Date().toISOString(),
    });
  }

  const start = Date.now();
  const timestamp = new Date().toISOString();

  try {
    // Get pool stats before query (available even if query fails)
    const poolStats = getPoolStats();
    const pool = {
      total: poolStats.totalCount,
      idle: poolStats.idleCount,
      waiting: poolStats.waitingCount,
    };

    // Execute health check query with timeout
    const result = await withPgClient(async client => {
      // Set statement timeout to prevent hanging queries
      await client.query(`SET statement_timeout = '${QUERY_TIMEOUT_MS}ms'`);

      // Run health check query - also gets Postgres version
      const versionResult = await client.query<{ version: string }>(
        "SELECT version()"
      );

      return {
        version:
          versionResult.rows[0]?.version?.split(" ").slice(0, 2).join(" ") ||
          "unknown",
      };
    });

    const latencyMs = Date.now() - start;

    // Determine health status based on latency
    let status: "healthy" | "degraded" | "down";
    let httpStatus: number;

    if (latencyMs >= LATENCY_DOWN_MS) {
      status = "down";
      httpStatus = 503;
    } else if (latencyMs >= LATENCY_DEGRADED_MS) {
      status = "degraded";
      httpStatus = 200; // Still return 200 for degraded (connection works)
    } else {
      status = "healthy";
      httpStatus = 200;
    }

    // Also check pool health - if too many waiting, mark as degraded
    if (pool.waiting > 5 && status === "healthy") {
      status = "degraded";
    }

    return res.status(httpStatus).json({
      ok: true,
      status,
      latencyMs,
      pool,
      version: result.version,
      timestamp,
    });
  } catch (error) {
    const latencyMs = Date.now() - start;
    const errorMessage = error instanceof Error ? error.message : String(error);

    // Try to get pool stats even on error
    let pool = { total: 0, idle: 0, waiting: 0 };
    try {
      const poolStats = getPoolStats();
      pool = {
        total: poolStats.totalCount,
        idle: poolStats.idleCount,
        waiting: poolStats.waitingCount,
      };
    } catch {
      // Pool might not be initialized
    }

    // Log the error for debugging
    console.error(
      JSON.stringify({
        evt: "health_check_failed",
        error: errorMessage,
        latencyMs,
        pool,
        timestamp,
      })
    );

    return res.status(503).json({
      ok: false,
      status: "down",
      latencyMs,
      pool,
      error: errorMessage,
      timestamp,
    });
  }
}
