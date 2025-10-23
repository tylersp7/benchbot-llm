/**
 * Simple token bucket rate limiter for external vendor calls.
 *
 * Each bucket is identified by name (e.g., "external:semrush"). Tokens refill
 * over time at the requested queries-per-second rate. Consumers `await throttle`
 * before issuing a network call to ensure we stay within vendor quotas.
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
