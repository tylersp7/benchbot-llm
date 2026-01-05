/**
 * External Fetch Retry Utility
 *
 * STATUS: ACTIVE (Core Utility)
 * This module provides retry logic for external API calls
 * to handle transient network and service errors gracefully.
 *
 * PURPOSE:
 * Wraps async functions with automatic retry on transient errors,
 * using exponential backoff to avoid overwhelming failing services.
 *
 * RETRY BEHAVIOR:
 * - Only retries on transient errors (timeout, network, overloaded)
 * - Exponential backoff with configurable initial and max delay
 * - Non-transient errors (auth, validation) fail immediately
 *
 * TRANSIENT ERROR DETECTION:
 * Retries on errors containing:
 * - "timeout"
 * - "temporarily unavailable"
 * - "overloaded"
 * - "socket hang up"
 * - "network"
 *
 * CONFIGURATION:
 * - EXTERNAL_RETRY_ATTEMPTS: Default retry count (default: 3)
 * - initialDelayMs: Starting delay between retries (default: 300ms)
 * - maxDelayMs: Maximum delay cap (default: 2500ms)
 *
 * USAGE:
 * ```typescript
 * const result = await withExternalRetry(
 *   () => fetchExternalData(),
 *   { retries: 3, onRetry: (meta) => console.log(meta) }
 * );
 * ```
 *
 * USED BY:
 * - External adapters for resilient API calls
 * - buildContextPack.ts for batch fetching
 *
 * @module lib/external/retry
 * @status active
 * @mode utility
 */

type RetryOptions = {
  retries?: number;
  initialDelayMs?: number;
  maxDelayMs?: number;
  onRetry?: (meta: {
    attempt: number;
    retriesLeft: number;
    message?: string;
  }) => void;
};

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

const TRANSIENT_MESSAGES = [
  "timeout",
  "temporarily unavailable",
  "overloaded",
  "socket hang up",
  "network",
];

const isTransientError = (error: unknown): boolean => {
  const message =
    error instanceof Error
      ? error instanceof Error
        ? error.message
        : "An unexpected error occurred"
      : typeof error === "string"
        ? error
        : "";
  return TRANSIENT_MESSAGES.some(token =>
    message.toLowerCase().includes(token.toLowerCase())
  );
};

export async function withExternalRetry<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const {
    retries = Number(process.env.EXTERNAL_RETRY_ATTEMPTS ?? 3),
    initialDelayMs = 300,
    maxDelayMs = 2500,
    onRetry,
  } = options;

  let attempt = 0;
  let delay = initialDelayMs;

  // eslint-disable-next-line no-constant-condition
  while (true) {
    try {
      return await fn();
    } catch (error) {
      attempt += 1;
      const message =
        error instanceof Error ? error.message : String(error ?? "");

      if (attempt > retries || !isTransientError(error)) {
        throw error;
      }

      onRetry?.({
        attempt,
        retriesLeft: retries - attempt,
        message,
      });

      await wait(delay);
      delay = Math.min(delay * 2, maxDelayMs);
    }
  }
}
