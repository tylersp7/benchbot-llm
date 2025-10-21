/**
 * Worker Lock System for BenchBot
 *
 * REASONING:
 * Provides lightweight in-memory locking mechanism to prevent concurrent
 * execution of the same job or operation. Critical for preventing race
 * conditions in serverless environments where multiple function instances
 * may attempt to process the same work item.
 *
 * DESIGN DECISIONS:
 * - In-memory locks (not distributed) - suitable for single-process scenarios
 * - Set-based storage for O(1) lock acquisition and release
 * - Automatic cleanup via try/finally in withLock helper
 * - Test helper for clean slate between test runs
 *
 * LIMITATIONS:
 * - NOT distributed - locks only work within a single Node.js process
 * - NOT persistent - locks are lost on process restart
 * - For distributed locking, consider Redis or database-based solutions
 *
 * USE CASES:
 * - Preventing duplicate job processing in queue workers
 * - Ensuring exclusive access to shared resources
 * - Rate limiting per-resource operations
 * - Idempotent operation enforcement
 *
 * @example
 * // Manual lock management
 * const acquired = await acquireLock('report_123');
 * if (!acquired) {
 *   console.log('Another worker is processing this report');
 *   return;
 * }
 * try {
 *   await processReport('report_123');
 * } finally {
 *   releaseLock('report_123');
 * }
 *
 * @example
 * // Automatic lock management with withLock
 * const { acquired, result } = await withLock('report_123', async () => {
 *   return await processReport('report_123');
 * });
 * if (!acquired) {
 *   console.log('Lock was held by another worker');
 * } else {
 *   console.log('Processing complete:', result);
 * }
 */

const activeLocks = new Set<string>();

/**
 * Acquire a lightweight in-memory lock for a given key.
 * Returns true if the lock was acquired, false if it is already held.
 */
export const acquireLock = async (key: string): Promise<boolean> => {
  if (activeLocks.has(key)) {
    return false;
  }
  activeLocks.add(key);
  return true;
};

/**
 * Release a previously acquired lock.
 */
export const releaseLock = (key: string): void => {
  activeLocks.delete(key);
};

/**
 * Reset helper for unit tests so we can avoid cross-test pollution.
 */
export const __resetLocksForTest = (): void => {
  activeLocks.clear();
};

/**
 * Execute a function with automatic lock acquisition and release
 *
 * @param key - Lock identifier (e.g., job ID, resource name)
 * @param fn - Async function to execute if lock is acquired
 * @returns Object with acquired status and optional result
 *
 * @example
 * const { acquired, result } = await withLock('job_123', async () => {
 *   await processJob('job_123');
 *   return { status: 'success', duration: 1234 };
 * });
 *
 * if (acquired) {
 *   console.log('Job processed:', result);
 * } else {
 *   console.log('Job is already being processed');
 * }
 */
export const withLock = async <T>(
  key: string,
  fn: () => Promise<T>
): Promise<{ acquired: boolean; result?: T }> => {
  const acquired = await acquireLock(key);
  if (!acquired) {
    return { acquired: false };
  }
  try {
    const result = await fn();
    return { acquired: true, result };
  } finally {
    releaseLock(key);
  }
};

