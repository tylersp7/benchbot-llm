/**
 * Cron Route Middleware
 *
 * REASONING:
 * Centralized validation for cron endpoints to ensure security and observability.
 * Supports both Vercel cron triggers and manual invocation via MAINTENANCE_API_KEY.
 *
 * DESIGN DECISIONS:
 * - Validates X-Vercel-Cron header OR Authorization Bearer token
 * - Provides timer utility for duration tracking
 * - Returns standardized error responses
 * - Ensures all cron routes have consistent auth/logging patterns
 *
 * USAGE:
 * ```typescript
 * export default async function handler(req: NextApiRequest, res: NextApiResponse) {
 *   const authResult = validateCronRequest(req);
 *   if (!authResult.authorized) {
 *     return res.status(authResult.status).json({ error: authResult.error });
 *   }
 *
 *   const timer = createCronTimer();
 *   // ... do work ...
 *   timer.logComplete('job-kind', { processed: 10 });
 *   return res.status(200).json({ ok: true, ...timer.getResult() });
 * }
 * ```
 */

import type { NextApiRequest } from "next";
import { createLogger } from "@/lib/logger";
import { emitCronRun, emitCronError } from "@/lib/telemetry";

export interface CronAuthResult {
  authorized: boolean;
  status: number;
  error?: string;
  source?: "vercel-cron" | "maintenance-key";
}

export interface CronTimer {
  start: number;
  logComplete: (kind: string, metadata?: Record<string, unknown>) => void;
  logError: (
    kind: string,
    error: Error | string,
    metadata?: Record<string, unknown>
  ) => void;
  getResult: () => { durationMs: number };
}

/**
 * Validate cron request authorization
 *
 * Accepts requests from:
 * 1. Vercel cron scheduler (x-vercel-cron: "1" header)
 * 2. Manual maintenance calls (Authorization: Bearer <MAINTENANCE_API_KEY>)
 *
 * @param req - Next.js API request
 * @returns Authorization result with status code
 */
export function validateCronRequest(req: NextApiRequest): CronAuthResult {
  // Check Vercel cron header
  if (req.headers["x-vercel-cron"] === "1") {
    return {
      authorized: true,
      status: 200,
      source: "vercel-cron",
    };
  }

  // Check Authorization header with CRON_SECRET (Vercel's default pattern)
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = req.headers.authorization;

  if (cronSecret && authHeader === `Bearer ${cronSecret}`) {
    return {
      authorized: true,
      status: 200,
      source: "vercel-cron",
    };
  }

  // Dedicated cron token header (alternative pattern)
  const headerToken = req.headers["x-cron-token"];
  if (
    cronSecret &&
    typeof headerToken === "string" &&
    headerToken === cronSecret
  ) {
    return {
      authorized: true,
      status: 200,
      source: "maintenance-key",
    };
  }

  // Check manual maintenance key
  const maintenanceKey = process.env.MAINTENANCE_API_KEY;

  if (maintenanceKey && authHeader === `Bearer ${maintenanceKey}`) {
    return {
      authorized: true,
      status: 200,
      source: "maintenance-key",
    };
  }

  // Unauthorized
  return {
    authorized: false,
    status: 401,
    error: "Unauthorized - Missing or invalid cron token",
  };
}

/**
 * Create a timer for cron job duration tracking
 *
 * Provides:
 * - Start time tracking
 * - Structured JSON logging on completion
 * - Duration result for response
 *
 * @returns Timer object with logging utilities
 */
export function createCronTimer(): CronTimer {
  const start = Date.now();
  const logger = createLogger();
  logger.setContext("component", "cron-timer");

  return {
    start,
    logComplete(kind: string, metadata: Record<string, unknown> = {}) {
      const durationMs = Date.now() - start;

      logger.info("Cron job completed", {
        context: {
          evt: "cron_run",
          kind,
          duration_ms: durationMs,
          timestamp: new Date().toISOString(),
          ...metadata,
        },
        tags: ["cron", "timer"],
      });

      // Emit structured telemetry for log drains (Grafana, Datadog, etc.)
      emitCronRun({
        jobName: kind,
        status: "success",
        durationMs,
        processed:
          typeof metadata.processed === "number"
            ? metadata.processed
            : undefined,
      });
    },
    logError(
      kind: string,
      error: Error | string,
      metadata: Record<string, unknown> = {}
    ) {
      const durationMs = Date.now() - start;
      const errorMessage = error instanceof Error ? error.message : error;
      const errorObj = error instanceof Error ? error : new Error(errorMessage);

      logger.error("Cron job failed", errorObj, {
        context: {
          evt: "cron_error",
          kind,
          duration_ms: durationMs,
          timestamp: new Date().toISOString(),
          ...metadata,
        },
        tags: ["cron", "error"],
      });

      // Emit structured telemetry for log drains
      emitCronError({
        jobName: kind,
        error: errorMessage,
        durationMs,
      });
    },
    getResult() {
      return {
        durationMs: Date.now() - start,
      };
    },
  };
}

/**
 * Ensure request method is GET (standard for cron routes)
 *
 * @param req - Next.js API request
 * @returns True if GET, false otherwise
 */
export function validateCronMethod(req: NextApiRequest): boolean {
  return req.method === "GET";
}
