/**
 * Tests for Redis Key Utilities
 */

import {
  buildKey,
  buildRateLimitKey,
  buildIdempotencyKey,
  buildLockKey,
  buildCacheVersionKey,
  parseKey,
  buildPattern,
  stableHash,
  hashRequest,
  shortKey,
} from "../../../../lib/redis/keys";
import { REDIS_CONFIG } from "../../../../lib/redis/config";

describe("Redis Keys", () => {
  describe("stableHash", () => {
    it("produces consistent hashes for same input", () => {
      const params = { metric: "roas", period: "30d" };
      const hash1 = stableHash(params);
      const hash2 = stableHash(params);

      expect(hash1).toBe(hash2);
    });

    it("produces same hash regardless of key order", () => {
      const params1 = { a: 1, b: 2, c: 3 };
      const params2 = { c: 3, a: 1, b: 2 };

      expect(stableHash(params1)).toBe(stableHash(params2));
    });

    it("produces different hashes for different values", () => {
      const hash1 = stableHash({ value: "a" });
      const hash2 = stableHash({ value: "b" });

      expect(hash1).not.toBe(hash2);
    });

    it("handles nested objects", () => {
      const params = {
        outer: { inner: { deep: "value" } },
        array: [1, 2, 3],
      };

      const hash = stableHash(params);
      expect(hash).toHaveLength(16); // SHA256 truncated to 16 chars
    });

    it("handles null and undefined", () => {
      const hash1 = stableHash({ value: null });
      const hash2 = stableHash({ value: undefined });

      // Both null and undefined produce hashes
      expect(hash1).toHaveLength(16);
      expect(hash2).toHaveLength(16);
    });
  });

  describe("buildKey", () => {
    it("builds basic key with required fields", () => {
      const key = buildKey({
        orgId: "org_123",
        namespace: "dashboard",
      });

      expect(key).toMatch(/^benchbot:[^:]+:org_123:dashboard:v1$/);
    });

    it("includes cache version when provided", () => {
      const key = buildKey({
        orgId: "org_123",
        namespace: "dashboard",
        cacheVersion: 5,
      });

      expect(key).toContain(":cv=5");
    });

    it("includes parameter hash when provided", () => {
      const key = buildKey({
        orgId: "org_123",
        namespace: "dashboard",
        params: { metric: "roas" },
      });

      // Key should end with a hash
      expect(key).toMatch(/:[a-f0-9]{16}$/);
    });

    it("uses custom version when provided", () => {
      const key = buildKey({
        orgId: "org_123",
        namespace: "dashboard",
        version: "v2",
      });

      expect(key).toContain(":v2");
    });

    it("builds complete key with all options", () => {
      const key = buildKey({
        orgId: "org_123",
        namespace: "forecast",
        version: "v2",
        cacheVersion: 10,
        params: { platform: "google_ads" },
      });

      expect(key).toMatch(
        new RegExp(
          `^${REDIS_CONFIG.keyPrefix}:org_123:forecast:v2:cv=10:[a-f0-9]{16}$`
        )
      );
    });
  });

  describe("buildRateLimitKey", () => {
    it("builds rate limit key", () => {
      const key = buildRateLimitKey("user_123", "/api/ai/ask-analyst");

      expect(key).toMatch(
        /^benchbot:[^:]+:ratelimit:user_123:api_ai_ask-analyst$/
      );
    });

    it("normalizes endpoint paths", () => {
      const key = buildRateLimitKey("user_123", "///api//forecast///");

      expect(key).not.toContain("//");
    });
  });

  describe("buildIdempotencyKey", () => {
    it("builds idempotency key", () => {
      const key = buildIdempotencyKey("abcd1234");

      expect(key).toMatch(/^benchbot:[^:]+:idempotency:abcd1234$/);
    });
  });

  describe("buildLockKey", () => {
    it("builds lock key", () => {
      const key = buildLockKey("sync_org_123");

      expect(key).toMatch(/^benchbot:[^:]+:lock:sync_org_123$/);
    });
  });

  describe("buildCacheVersionKey", () => {
    it("builds cache version key", () => {
      const key = buildCacheVersionKey("org_123");

      expect(key).toMatch(/^benchbot:[^:]+:org_123:cache_version$/);
    });
  });

  describe("parseKey", () => {
    it("parses basic key", () => {
      const key = `${REDIS_CONFIG.keyPrefix}:org_123:dashboard:v1`;
      const parsed = parseKey(key);

      expect(parsed).toEqual({
        orgId: "org_123",
        namespace: "dashboard",
        version: "v1",
      });
    });

    it("parses key with cache version", () => {
      const key = `${REDIS_CONFIG.keyPrefix}:org_123:dashboard:v1:cv=5`;
      const parsed = parseKey(key);

      expect(parsed).toMatchObject({
        orgId: "org_123",
        namespace: "dashboard",
        cacheVersion: 5,
      });
    });

    it("parses key with hash", () => {
      // Use valid hex characters only (no 'g')
      const key = `${REDIS_CONFIG.keyPrefix}:org_123:dashboard:v1:a1b2c3d4e5f67890`;
      const parsed = parseKey(key);

      expect(parsed).toMatchObject({
        orgId: "org_123",
        namespace: "dashboard",
        hash: "a1b2c3d4e5f67890",
      });
    });

    it("returns null for invalid keys", () => {
      expect(parseKey("invalid:key")).toBeNull();
      expect(parseKey("wrong:prefix:org:ns")).toBeNull();
    });
  });

  describe("buildPattern", () => {
    it("builds pattern with org and namespace", () => {
      const pattern = buildPattern({
        orgId: "org_123",
        namespace: "dashboard",
      });

      expect(pattern).toMatch(/^benchbot:[^:]+:org_123:dashboard:\*$/);
    });

    it("builds pattern with only org", () => {
      const pattern = buildPattern({
        orgId: "org_123",
      });

      expect(pattern).toMatch(/^benchbot:[^:]+:org_123:\*$/);
    });

    it("builds wildcard pattern with no options", () => {
      const pattern = buildPattern({});

      expect(pattern).toMatch(/^benchbot:[^:]+:\*$/);
    });
  });

  describe("hashRequest", () => {
    it("produces consistent hashes for same request", () => {
      const hash1 = hashRequest("POST", "/api/ai/ask", { prompt: "test" });
      const hash2 = hashRequest("POST", "/api/ai/ask", { prompt: "test" });

      expect(hash1).toBe(hash2);
    });

    it("produces different hashes for different methods", () => {
      const hash1 = hashRequest("GET", "/api/test", {});
      const hash2 = hashRequest("POST", "/api/test", {});

      expect(hash1).not.toBe(hash2);
    });

    it("produces different hashes for different bodies", () => {
      const hash1 = hashRequest("POST", "/api/test", { a: 1 });
      const hash2 = hashRequest("POST", "/api/test", { a: 2 });

      expect(hash1).not.toBe(hash2);
    });

    it("handles missing body", () => {
      const hash = hashRequest("GET", "/api/test");

      expect(hash).toHaveLength(16);
    });
  });

  describe("shortKey", () => {
    it("shortens valid keys", () => {
      const key = `${REDIS_CONFIG.keyPrefix}:org_1234567890:dashboard:v1:cv=5:abcdef1234567890`;
      const short = shortKey(key);

      expect(short).toContain("org_1234");
      expect(short).toContain("dashboard");
      expect(short).toContain("cv=5");
      expect(short.length).toBeLessThan(key.length);
    });

    it("returns original key if invalid", () => {
      const key = "invalid";
      expect(shortKey(key)).toBe(key);
    });
  });
});
