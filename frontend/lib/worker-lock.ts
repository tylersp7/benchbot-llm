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

