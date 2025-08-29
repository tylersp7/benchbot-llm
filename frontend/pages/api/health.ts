import type { NextApiRequest, NextApiResponse } from "next";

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

    // Quick health indicators
    const isHealthy = memoryPercent < 90;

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
      services: {
        openai: process.env.OPENAI_API_KEY ? "configured" : "missing",
        resend: process.env.RESEND_API_KEY ? "configured" : "missing",
      },
    };

    // Return appropriate status code
    const statusCode = isHealthy ? 200 : 503;
    res.status(statusCode).json(healthData);
  } catch (error) {
    res.status(503).json({
      ok: false,
      status: "unhealthy",
      error: "Health check failed",
      timestamp: new Date().toISOString(),
    });
  }
}
