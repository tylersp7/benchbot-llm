import crypto from "crypto";
import { startOfWeek, endOfWeek, startOfMonth, endOfMonth } from "date-fns";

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

const normalizeDateKey = (value: Date): string => {
  const iso = value.toISOString();
  const [datePart] = iso.split("T");
  return datePart ?? iso;
};

export const buildSummaryCacheKey = (
  orgId: string,
  periodStart: Date,
  periodEnd: Date
): string =>
  `summary:${orgId}:${normalizeDateKey(periodStart)}:${normalizeDateKey(periodEnd)}`;

type SummaryInvalidateOptions = {
  includeWeek?: boolean;
  includeMonth?: boolean;
};

export async function invalidateSummaryCaches(
  orgId: string,
  periodStart: Date,
  periodEnd: Date,
  options: SummaryInvalidateOptions = {}
): Promise<void> {
  const { includeWeek = true, includeMonth = false } = options;
  const keys = new Set<string>();

  keys.add(buildSummaryCacheKey(orgId, periodStart, periodEnd));

  if (includeWeek) {
    const weekStart = startOfWeek(periodEnd, { weekStartsOn: 1 });
    const weekEnd = endOfWeek(periodEnd, { weekStartsOn: 1 });
    keys.add(buildSummaryCacheKey(orgId, weekStart, weekEnd));
  }

  if (includeMonth) {
    const monthStart = startOfMonth(periodEnd);
    const monthEnd = endOfMonth(periodEnd);
    keys.add(buildSummaryCacheKey(orgId, monthStart, monthEnd));
  }

  await Promise.all(Array.from(keys).map(invalidateCacheKey));
}
