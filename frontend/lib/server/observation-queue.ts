/**
 * Observation Queue with Retry Logic
 *
 * Provides resilient A/B test observation recording with:
 * - Exponential backoff retry (3 attempts)
 * - Dead-letter logging for failed observations
 * - Metrics tracking for monitoring
 * - Non-blocking execution for API response times
 *
 * USAGE:
 * ```typescript
 * import { queueObservation } from "@/lib/server/observation-queue";
 *
 * // Fire-and-forget with retry protection
 * queueObservation(orgId, experimentId, {
 *   date: "2025-12-30",
 *   variant: "control",
 *   visitors: 1,
 *   conversions: 0,
 * });
 * ```
 */

import { addObservation } from "./ab-testing";

// ============ Configuration ============

const RETRY_CONFIG = {
  maxAttempts: 3,
  baseDelayMs: 100,
  maxDelayMs: 2000,
  backoffMultiplier: 2,
};

// ============ Types ============

export interface ObservationParams {
  date: string;
  variant: "control" | "variant";
  visitors: number;
  conversions: number;
  revenue?: number;
  additionalMetrics?: Record<string, number>;
}

interface QueuedObservation {
  orgId: string;
  experimentId: string;
  params: ObservationParams;
  attemptCount: number;
  firstAttemptAt: Date;
  lastError?: string;
}

interface ObservationMetrics {
  queued: number;
  succeeded: number;
  failed: number;
  retried: number;
  deadLettered: number;
}

// ============ In-Memory Queue State ============

// Simple in-memory metrics (for monitoring via health endpoint)
const metrics: ObservationMetrics = {
  queued: 0,
  succeeded: 0,
  failed: 0,
  retried: 0,
  deadLettered: 0,
};

// Dead letter log (in-memory, limited size)
const MAX_DEAD_LETTER_SIZE = 100;
const deadLetterLog: QueuedObservation[] = [];

// ============ Core Functions ============

/**
 * Calculate delay with exponential backoff and jitter
 */
function calculateBackoffDelay(attempt: number): number {
  const exponentialDelay =
    RETRY_CONFIG.baseDelayMs *
    Math.pow(RETRY_CONFIG.backoffMultiplier, attempt);
  const cappedDelay = Math.min(exponentialDelay, RETRY_CONFIG.maxDelayMs);
  // Add jitter (±25%) to prevent thundering herd
  const jitter = cappedDelay * 0.25 * (Math.random() * 2 - 1);
  return Math.round(cappedDelay + jitter);
}

/**
 * Sleep for specified milliseconds
 */
function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Log observation to dead letter queue
 */
function addToDeadLetter(observation: QueuedObservation): void {
  metrics.deadLettered++;

  // Add to front (most recent first)
  deadLetterLog.unshift(observation);

  // Trim to max size
  if (deadLetterLog.length > MAX_DEAD_LETTER_SIZE) {
    deadLetterLog.pop();
  }

  // Log for external monitoring (structured for log aggregation)
  console.error(
    JSON.stringify({
      level: "error",
      type: "observation_dead_letter",
      orgId: observation.orgId,
      experimentId: observation.experimentId,
      params: observation.params,
      attemptCount: observation.attemptCount,
      firstAttemptAt: observation.firstAttemptAt.toISOString(),
      lastError: observation.lastError,
      timestamp: new Date().toISOString(),
    })
  );
}

/**
 * Attempt to record observation with retries
 */
async function processObservation(
  observation: QueuedObservation
): Promise<boolean> {
  const { orgId, experimentId, params } = observation;

  for (let attempt = 0; attempt < RETRY_CONFIG.maxAttempts; attempt++) {
    observation.attemptCount = attempt + 1;

    try {
      await addObservation(orgId, experimentId, params);
      metrics.succeeded++;

      // Log success on retry (useful for monitoring intermittent issues)
      if (attempt > 0) {
        console.log(
          JSON.stringify({
            level: "info",
            type: "observation_retry_success",
            orgId,
            experimentId,
            attemptNumber: attempt + 1,
            timestamp: new Date().toISOString(),
          })
        );
      }

      return true;
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Unknown error";
      observation.lastError = errorMessage;

      if (attempt < RETRY_CONFIG.maxAttempts - 1) {
        // Log retry attempt
        metrics.retried++;
        const delay = calculateBackoffDelay(attempt);

        console.warn(
          JSON.stringify({
            level: "warn",
            type: "observation_retry",
            orgId,
            experimentId,
            attemptNumber: attempt + 1,
            nextAttemptIn: delay,
            error: errorMessage,
            timestamp: new Date().toISOString(),
          })
        );

        await sleep(delay);
      } else {
        // Final attempt failed
        metrics.failed++;
      }
    }
  }

  // All retries exhausted
  addToDeadLetter(observation);
  return false;
}

/**
 * Queue an observation for recording with retry protection
 *
 * This is non-blocking - it returns immediately and processes
 * the observation asynchronously with retries.
 *
 * @param orgId - Organization ID
 * @param experimentId - A/B experiment identifier
 * @param params - Observation data to record
 */
export function queueObservation(
  orgId: string,
  experimentId: string,
  params: ObservationParams
): void {
  metrics.queued++;

  const observation: QueuedObservation = {
    orgId,
    experimentId,
    params,
    attemptCount: 0,
    firstAttemptAt: new Date(),
  };

  // Process asynchronously (fire-and-forget with retries)
  processObservation(observation).catch(err => {
    // This shouldn't happen since processObservation handles its own errors,
    // but log just in case
    console.error("Unexpected error in observation queue:", err);
  });
}

/**
 * Queue an observation and wait for result
 *
 * Use this when you need to know if the observation was recorded.
 * For most API endpoints, prefer queueObservation() for better latency.
 *
 * @returns true if recorded successfully, false if failed after retries
 */
export async function queueObservationAsync(
  orgId: string,
  experimentId: string,
  params: ObservationParams
): Promise<boolean> {
  metrics.queued++;

  const observation: QueuedObservation = {
    orgId,
    experimentId,
    params,
    attemptCount: 0,
    firstAttemptAt: new Date(),
  };

  return processObservation(observation);
}

// ============ Monitoring Functions ============

/**
 * Get current queue metrics
 */
export function getObservationMetrics(): ObservationMetrics {
  return { ...metrics };
}

/**
 * Get dead letter log entries
 *
 * @param limit - Maximum number of entries to return (default: 10)
 */
export function getDeadLetterLog(limit = 10): QueuedObservation[] {
  return deadLetterLog.slice(0, limit);
}

/**
 * Clear dead letter log (after manual review/recovery)
 */
export function clearDeadLetterLog(): number {
  const count = deadLetterLog.length;
  deadLetterLog.length = 0;
  return count;
}

/**
 * Reset metrics (useful for testing)
 */
export function resetMetrics(): void {
  metrics.queued = 0;
  metrics.succeeded = 0;
  metrics.failed = 0;
  metrics.retried = 0;
  metrics.deadLettered = 0;
}

/**
 * Get queue health status
 */
export function getQueueHealth(): {
  healthy: boolean;
  metrics: ObservationMetrics;
  deadLetterCount: number;
  successRate: number;
} {
  const totalProcessed = metrics.succeeded + metrics.failed;
  const successRate =
    totalProcessed > 0 ? metrics.succeeded / totalProcessed : 1;

  return {
    healthy: successRate >= 0.95 && deadLetterLog.length < 10,
    metrics: { ...metrics },
    deadLetterCount: deadLetterLog.length,
    successRate: Math.round(successRate * 1000) / 10, // e.g., 99.5%
  };
}
