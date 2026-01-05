/**
 * Integration tests for Redis cache invalidation
 *
 * Tests that cache version bumping properly invalidates cached entries.
 */

import {
  cacheGetOrCompute,
  getCacheVersion,
  bumpCacheVersion,
  invalidateOrgCache,
} from "../../../lib/redis";
import * as clientModule from "../../../lib/redis/client";
import * as configModule from "../../../lib/redis/config";

// Mock Redis client
jest.mock("../../../lib/redis/client");
jest.mock("../../../lib/redis/config");

const mockRedisGet = clientModule.redisGet as jest.MockedFunction<
  typeof clientModule.redisGet
>;
const mockRedisSet = clientModule.redisSet as jest.MockedFunction<
  typeof clientModule.redisSet
>;
const mockRedisIncr = clientModule.redisIncr as jest.MockedFunction<
  typeof clientModule.redisIncr
>;
const mockIsRedisAvailable =
  configModule.isRedisAvailable as jest.MockedFunction<
    typeof configModule.isRedisAvailable
  >;
const mockGetNamespaceConfig =
  configModule.getNamespaceConfig as jest.MockedFunction<
    typeof configModule.getNamespaceConfig
  >;

describe("Redis Cache Invalidation Integration", () => {
  const TEST_ORG_ID = "org_test_123";

  beforeEach(() => {
    jest.clearAllMocks();
    mockIsRedisAvailable.mockReturnValue(true);
    mockGetNamespaceConfig.mockReturnValue({
      ttl: 60,
      description: "Test namespace",
    });
  });

  describe("Cache Version Flow", () => {
    it("returns cache miss after version bump", async () => {
      // Simulate initial cache version
      let currentVersion = 1;

      mockRedisGet.mockImplementation(async (key: string) => {
        // Version key returns current version
        if (key.includes("cache_version")) {
          return { data: currentVersion, cached: true, latencyMs: 1 };
        }
        // Cache key with old version returns null (miss)
        if (key.includes(`cv=${currentVersion - 1}`)) {
          return { data: null, cached: false, latencyMs: 1 };
        }
        // Cache key with current version returns data
        if (key.includes(`cv=${currentVersion}`)) {
          return { data: { result: "cached" }, cached: true, latencyMs: 1 };
        }
        return { data: null, cached: false, latencyMs: 1 };
      });

      mockRedisSet.mockResolvedValue({ success: true, latencyMs: 1 });
      mockRedisIncr.mockImplementation(async () => {
        currentVersion++;
        return { value: currentVersion, latencyMs: 1 };
      });

      // First call - compute and cache
      const computeFn = jest.fn().mockResolvedValue({ result: "computed" });

      const result1 = await cacheGetOrCompute(
        TEST_ORG_ID,
        "dashboard",
        { metric: "test" },
        computeFn
      );

      // Should have computed (or returned cached if key matched)
      expect(result1.data).toBeDefined();

      // Bump version (invalidate cache)
      await bumpCacheVersion(TEST_ORG_ID);
      expect(currentVersion).toBe(2);

      // Second call - should miss cache due to version change
      mockRedisGet.mockImplementation(async (key: string) => {
        if (key.includes("cache_version")) {
          return { data: currentVersion, cached: true, latencyMs: 1 };
        }
        // Old cache entries no longer match new version
        return { data: null, cached: false, latencyMs: 1 };
      });

      const result2 = await cacheGetOrCompute(
        TEST_ORG_ID,
        "dashboard",
        { metric: "test" },
        computeFn
      );

      // Should have computed fresh due to version mismatch
      expect(result2.cached).toBe(false);
    });

    it("invalidateOrgCache bumps version", async () => {
      let version = 5;
      mockRedisIncr.mockImplementation(async () => {
        version++;
        return { value: version, latencyMs: 1 };
      });

      await invalidateOrgCache(TEST_ORG_ID);

      expect(mockRedisIncr).toHaveBeenCalled();
      expect(version).toBe(6);
    });

    it("getCacheVersion returns current version", async () => {
      mockRedisGet.mockResolvedValue({ data: 42, cached: true, latencyMs: 1 });

      const version = await getCacheVersion(TEST_ORG_ID);

      expect(version).toBe(42);
    });

    it("getCacheVersion returns 1 for new org (no version set)", async () => {
      mockRedisGet.mockResolvedValue({
        data: null,
        cached: false,
        latencyMs: 1,
      });

      const version = await getCacheVersion(TEST_ORG_ID);

      expect(version).toBe(1);
    });
  });

  describe("Cross-Org Isolation", () => {
    it("cache invalidation only affects target org", async () => {
      const ORG_A = "org_a";
      const ORG_B = "org_b";

      const versions: Record<string, number> = {
        [ORG_A]: 1,
        [ORG_B]: 1,
      };

      mockRedisGet.mockImplementation(async (key: string) => {
        if (key.includes(ORG_A) && key.includes("cache_version")) {
          return { data: versions[ORG_A], cached: true, latencyMs: 1 };
        }
        if (key.includes(ORG_B) && key.includes("cache_version")) {
          return { data: versions[ORG_B], cached: true, latencyMs: 1 };
        }
        return { data: null, cached: false, latencyMs: 1 };
      });

      mockRedisIncr.mockImplementation(async (key: string) => {
        if (key.includes(ORG_A)) {
          versions[ORG_A]++;
          return { value: versions[ORG_A], latencyMs: 1 };
        }
        if (key.includes(ORG_B)) {
          versions[ORG_B]++;
          return { value: versions[ORG_B], latencyMs: 1 };
        }
        return { value: 1, latencyMs: 1 };
      });

      // Invalidate only Org A
      await invalidateOrgCache(ORG_A);

      // Org A version should be bumped
      expect(versions[ORG_A]).toBe(2);

      // Org B version should remain unchanged
      expect(versions[ORG_B]).toBe(1);
    });
  });

  describe("Graceful Degradation", () => {
    it("continues without caching when Redis unavailable", async () => {
      mockIsRedisAvailable.mockReturnValue(false);

      const computeFn = jest.fn().mockResolvedValue({ result: "fresh" });

      const result = await cacheGetOrCompute(
        TEST_ORG_ID,
        "dashboard",
        { metric: "test" },
        computeFn
      );

      expect(result.data).toEqual({ result: "fresh" });
      expect(result.cached).toBe(false);
      expect(computeFn).toHaveBeenCalled();

      // Redis should not have been called
      expect(mockRedisGet).not.toHaveBeenCalled();
    });
  });
});
