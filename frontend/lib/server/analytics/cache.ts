import crypto from "crypto";
import { GenerateReportResponse } from "./types";

// Request caching implementation
interface CacheEntry {
  result: GenerateReportResponse;
  timestamp: number;
  hash: string;
}

// Export cache for test cleanup (only accessible in test environment)
// Tests can import and clear this cache to prevent cross-test pollution
export const requestCache = new Map<string, CacheEntry>();
const cache = requestCache; // Internal alias for backward compatibility
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes cache TTL

export function getCacheKey(
  fileContent: string,
  clientName: string,
  analystNotes?: string
): string {
  const hash = crypto
    .createHash("sha256")
    .update(fileContent)
    .update(clientName)
    .update(analystNotes || "")
    .digest("hex");
  return hash;
}

export function getCachedResult(key: string): GenerateReportResponse | null {
  const entry = cache.get(key);
  if (!entry) return null;

  const now = Date.now();
  if (now - entry.timestamp > CACHE_TTL) {
    cache.delete(key);
    return null;
  }

  return entry.result;
}

export function setCachedResult(
  key: string,
  result: GenerateReportResponse
): void {
  // Limit cache size to prevent memory issues
  if (cache.size > 100) {
    const firstKey = cache.keys().next().value;
    if (firstKey) cache.delete(firstKey);
  }

  cache.set(key, {
    result,
    timestamp: Date.now(),
    hash: key,
  });
}

// Clean up old cache entries periodically
// This interval will run as long as the module is loaded
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of cache.entries()) {
    if (now - entry.timestamp > CACHE_TTL) {
      cache.delete(key);
    }
  }
}, CACHE_TTL);
