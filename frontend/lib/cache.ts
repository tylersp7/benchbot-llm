import crypto from "crypto";

type CacheEntry = {
  value: string;
  expiresAt: number;
};

const store = new Map<string, CacheEntry>();

const now = () => Date.now();

const cleanupIfExpired = (key: string, entry: CacheEntry) => {
  if (entry.expiresAt <= now()) {
    store.delete(key);
    return true;
  }
  return false;
};

export const cache = {
  async get(key: string): Promise<string | null> {
    const entry = store.get(key);
    if (!entry) return null;
    if (cleanupIfExpired(key, entry)) {
      return null;
    }
    return entry.value;
  },
  async set(key: string, value: string, ttlSeconds: number): Promise<void> {
    const ttl = Math.max(ttlSeconds, 1);
    store.set(key, { value, expiresAt: now() + ttl * 1000 });
  },
  async delete(key: string): Promise<void> {
    store.delete(key);
  },
  async clear(): Promise<void> {
    store.clear();
  },
};

const hashKey = (seed: string) =>
  "benchbot:" + crypto.createHash("sha1").update(seed).digest("hex");

export async function cachedJson<T>(
  keySeed: string,
  ttlSeconds: number,
  fn: () => Promise<T>
): Promise<T> {
  const key = hashKey(keySeed);
  const hit = await cache.get(key);
  if (hit) {
    return JSON.parse(hit) as T;
  }

  const value = await fn();
  await cache.set(key, JSON.stringify(value), ttlSeconds);
  return value;
}

export async function invalidateCacheKey(keySeed: string): Promise<void> {
  const key = hashKey(keySeed);
  await cache.delete(key);
}
