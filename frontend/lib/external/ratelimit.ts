/**
 * Token Bucket Rate Limiter
 *
 * STATUS: ACTIVE (Core Utility)
 * This module is a core utility used by all external adapters
 * to enforce rate limiting and respect vendor API quotas.
 *
 * PURPOSE:
 * Implements a token bucket algorithm for rate limiting external
 * API calls. Prevents exceeding vendor rate limits which could
 * result in blocked requests or account suspension.
 *
 * ALGORITHM:
 * - Token bucket with configurable capacity and refill rate
 * - Tokens refill continuously at the specified QPS rate
 * - Consumers await throttle() before making API calls
 * - If no tokens available, waits for refill
 *
 * USAGE:
 * ```typescript
 * // Before making an API call:
 * await throttle("external:semrush", 1); // 1 QPS rate limit
 * const response = await fetch(url);
 * ```
 *
 * BUCKET NAMING CONVENTION:
 * - external:{source} - For external vendor APIs
 * - Example: "external:semrush", "external:ahrefs", "external:bls"
 *
 * PARAMETERS:
 * - bucket: Identifier for the shared rate limit bucket
 * - qps: Queries per second (default: 3). Values <= 0 disable throttling.
 *
 * FEATURES:
 * - Per-source buckets (different sources don't share limits)
 * - Continuous token refill (not step-based)
 * - Minimum wait of 10ms to prevent busy loops
 * - Reset function for testing
 *
 * USED BY:
 * - All external adapters (ahrefs, bls, census, fred, gtrends, moz, semrush, similarweb, wikipedia)
 *
 * @module lib/external/ratelimit
 * @status active
 * @mode utility
 */

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

type BucketState = {
  tokens: number;
  capacity: number;
  rate: number;
  lastRefill: number;
};

const buckets = new Map<string, BucketState>();

const now = () => Date.now();

const clampRate = (qps: number): number => {
  if (!Number.isFinite(qps) || qps <= 0) {
    return 0;
  }
  return qps;
};

const refillTokens = (state: BucketState, timestamp: number) => {
  const elapsedMs = timestamp - state.lastRefill;
  if (elapsedMs <= 0) {
    return;
  }

  const refill = (elapsedMs / 1000) * state.rate;
  state.tokens = Math.min(state.capacity, state.tokens + refill);
  state.lastRefill = timestamp;
};

/**
 * Throttle execution to the provided queries-per-second rate.
 *
 * @param bucket Identifier for the shared rate limit bucket
 * @param qps    Queries per second (default: 3). Values <= 0 disable throttling.
 */
export async function throttle(bucket: string, qps = 3): Promise<void> {
  const rate = clampRate(qps);
  if (!bucket || rate <= 0) {
    return;
  }

  let state = buckets.get(bucket);
  if (!state) {
    const timestamp = now();
    const capacity = Math.max(rate, 1);
    state = {
      tokens: capacity,
      capacity,
      rate,
      lastRefill: timestamp,
    };
    buckets.set(bucket, state);
  }

  // Attempt to acquire a token; wait if none are available.
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const timestamp = now();
    refillTokens(state, timestamp);

    if (state.tokens >= 1) {
      state.tokens -= 1;
      buckets.set(bucket, state);
      return;
    }

    const shortfall = 1 - state.tokens;
    const waitSeconds = shortfall / state.rate;
    const waitMs = Math.max(waitSeconds * 1000, 10);
    await wait(waitMs);
  }
}

/**
 * Reset token buckets (useful for tests).
 */
export function resetThrottle(bucket?: string): void {
  if (bucket) {
    buckets.delete(bucket);
    return;
  }
  buckets.clear();
}
