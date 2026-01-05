/**
 * Cron job for processing simplified forecast accuracy
 * Compares matured forecast snapshots with actual metrics
 *
 * This endpoint should be called daily via cron (e.g., via Vercel Cron)
 *
 * Example Vercel cron configuration in vercel.json:
 * {
 *   "crons": [
 *     {
 *       "path": "/api/cron/simplified-forecast-accuracy",
 *       "schedule": "0 6 * * *"
 *     }
 *   ]
 * }
 */
import { NextApiRequest, NextApiResponse } from "next";
import { processForecastAccuracySimplified } from "@/lib/server/forecast-accuracy-simplified";
import { createLogger } from "@/lib/logger";

// Vercel cron secret for authentication
const CRON_SECRET = process.env.CRON_SECRET;

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  const logger = createLogger();
  logger.setContext("route", "api/cron/simplified-forecast-accuracy");

  // Only allow POST or GET (Vercel cron uses GET)
  if (req.method !== "POST" && req.method !== "GET") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  // Verify cron secret if configured
  if (CRON_SECRET) {
    const authHeader = req.headers.authorization;
    const providedSecret = authHeader?.replace("Bearer ", "");

    if (providedSecret !== CRON_SECRET) {
      logger.warn("Unauthorized cron access attempt");
      return res.status(401).json({ ok: false, error: "Unauthorized" });
    }
  }

  const startTime = Date.now();

  try {
    logger.info("Starting simplified forecast accuracy cron job");

    const result = await processForecastAccuracySimplified();

    const duration = Date.now() - startTime;

    logger.info("Simplified forecast accuracy cron job completed", {
      context: {
        ...result,
        durationMs: duration,
      },
    });

    return res.status(200).json({
      ok: true,
      data: {
        ...result,
        durationMs: duration,
      },
    });
  } catch (error) {
    const duration = Date.now() - startTime;
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";

    logger.error(
      "Simplified forecast accuracy cron job failed",
      error instanceof Error ? error : undefined,
      {
        context: {
          errorMessage,
          durationMs: duration,
        },
      }
    );

    return res.status(500).json({
      ok: false,
      error: errorMessage,
      durationMs: duration,
    });
  }
}
