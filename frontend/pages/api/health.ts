import type { NextApiRequest, NextApiResponse } from "next";
import { getPoolStats } from "@/lib/server/db";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    // Get basic system status
    const uptime = Math.floor(process.uptime());
    const memUsage = process.memoryUsage();
    const memoryPercent = Math.round(
      (memUsage.heapUsed / memUsage.heapTotal) * 100
    );

    // MONITORING ENHANCEMENT (2025-10-17): Get database pool statistics
    // Provides real-time visibility into connection pool health for production monitoring
    let poolStats;
    try {
      poolStats = getPoolStats();
    } catch {
      // Pool may not be initialized if database is not configured
      poolStats = {
        totalCount: 0,
        idleCount: 0,
        waitingCount: 0,
        status: "not_configured",
      };
    }

    // Quick health indicators
    // Flag degraded if memory is high OR if database connections are exhausted
    const isPoolHealthy =
      poolStats.totalCount === 0 || poolStats.waitingCount === 0;
    const isHealthy = memoryPercent < 90 && isPoolHealthy;

    const healthData = {
      ok: true,
      status: isHealthy ? "healthy" : "degraded",
      timestamp: new Date().toISOString(),
      uptime,
      memory: {
        used: Math.round(memUsage.heapUsed / 1024 / 1024),
        total: Math.round(memUsage.heapTotal / 1024 / 1024),
        percent: memoryPercent,
      },
      database: {
        pool: {
          totalConnections: poolStats.totalCount,
          idleConnections: poolStats.idleCount,
          waitingRequests: poolStats.waitingCount,
          status: poolStats.totalCount > 0 ? "active" : "not_configured",
        },
      },
      services: {
        openai: process.env.OPENAI_API_KEY ? "configured" : "missing",
        resend: process.env.RESEND_API_KEY ? "configured" : "missing",
        database:
          process.env.BENCHBOT_DATABASE_URL ||
          process.env.DATABASE_URL ||
          process.env.POSTGRES_URL
            ? "configured"
            : "missing",
      },
    };

    // Return appropriate status code
    const statusCode = isHealthy ? 200 : 503;
    res.status(statusCode).json(healthData);
  } catch {
    res.status(503).json({
      ok: false,
      status: "unhealthy",
      error: "Health check failed",
      timestamp: new Date().toISOString(),
    });
  }
}
