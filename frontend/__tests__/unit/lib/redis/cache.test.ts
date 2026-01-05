/**
 * Tests for Redis Cache Primitives
 */

import {
  cacheGet,
  cacheSet,
  cacheGetOrCompute,
  invalidateOrgCache,
  checkCacheStatus,
} from "../../../../lib/redis/cache";
import * as clientModule from "../../../../lib/redis/client";
import * as configModule from "../../../../lib/redis/config";
import * as cacheVersionModule from "../../../../lib/redis/cache-version";

// Mock dependencies
jest.mock("../../../../lib/redis/client");
jest.mock("../../../../lib/redis/config");
jest.mock("../../../../lib/redis/cache-version");

const mockRedisGet = clientModule.redisGet as jest.MockedFunction<
  typeof clientModule.redisGet
>;
const mockRedisSet = clientModule.redisSet as jest.MockedFunction<
  typeof clientModule.redisSet
>;
const mockIsRedisAvailable =
  configModule.isRedisAvailable as jest.MockedFunction<
    typeof configModule.isRedisAvailable
  >;
const mockGetNamespaceConfig =
  configModule.getNamespaceConfig as jest.MockedFunction<
    typeof configModule.getNamespaceConfig
  >;
const mockGetCacheVersion =
  cacheVersionModule.getCacheVersion as jest.MockedFunction<
    typeof cacheVersionModule.getCacheVersion
  >;
const mockBumpCacheVersion =
  cacheVersionModule.bumpCacheVersion as jest.MockedFunction<
    typeof cacheVersionModule.bumpCacheVersion
  >;

describe("Redis Cache Primitives", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsRedisAvailable.mockReturnValue(true);
    mockGetNamespaceConfig.mockReturnValue({ ttl: 60 });
    mockGetCacheVersion.mockResolvedValue(1);
  });

  describe("cacheGet", () => {
    it("returns null when Redis is unavailable", async () => {
      mockIsRedisAvailable.mockReturnValue(false);

      const result = await cacheGet<string>("org_123", "dashboard", {});

      expect(result.data).toBeNull();
      expect(result.cached).toBe(false);
      expect(mockRedisGet).not.toHaveBeenCalled();
    });

    it("returns cached data on hit", async () => {
      mockRedisGet.mockResolvedValue({
        data: { value: "cached-data" },
        cached: true,
        latencyMs: 2,
      });

      const result = await cacheGet<{ value: string }>(
        "org_123",
        "dashboard",
        {}
      );

      expect(result.data).toEqual({ value: "cached-data" });
      expect(result.cached).toBe(true);
      expect(mockRedisGet).toHaveBeenCalled();
    });

    it("returns null on cache miss", async () => {
      mockRedisGet.mockResolvedValue({
        data: null,
        cached: false,
        latencyMs: 1,
      });

      const result = await cacheGet<string>("org_123", "dashboard", {});

      expect(result.data).toBeNull();
      expect(result.cached).toBe(false);
    });

    it("includes cache version in key when enabled", async () => {
      mockRedisGet.mockResolvedValue({
        data: null,
        cached: false,
        latencyMs: 1,
      });

      await cacheGet<string>(
        "org_123",
        "dashboard",
        {},
        { useCacheVersion: true }
      );

      expect(mockGetCacheVersion).toHaveBeenCalledWith("org_123");
    });

    it("skips cache version when disabled", async () => {
      mockRedisGet.mockResolvedValue({
        data: null,
        cached: false,
        latencyMs: 1,
      });

      await cacheGet<string>(
        "org_123",
        "dashboard",
        {},
        { useCacheVersion: false }
      );

      expect(mockGetCacheVersion).not.toHaveBeenCalled();
    });
  });

  describe("cacheSet", () => {
    it("succeeds silently when Redis is unavailable", async () => {
      mockIsRedisAvailable.mockReturnValue(false);

      const result = await cacheSet("org_123", "dashboard", {}, "data");

      expect(result.success).toBe(true);
      expect(mockRedisSet).not.toHaveBeenCalled();
    });

    it("stores data with correct TTL", async () => {
      mockRedisSet.mockResolvedValue({ success: true, latencyMs: 1 });
      mockGetNamespaceConfig.mockReturnValue({ ttl: 120 });

      await cacheSet("org_123", "dashboard", {}, "data");

      expect(mockRedisSet).toHaveBeenCalledWith(
        expect.any(String),
        "data",
        120
      );
    });

    it("uses custom TTL when provided", async () => {
      mockRedisSet.mockResolvedValue({ success: true, latencyMs: 1 });

      await cacheSet("org_123", "dashboard", {}, "data", { ttl: 300 });

      expect(mockRedisSet).toHaveBeenCalledWith(
        expect.any(String),
        "data",
        300
      );
    });
  });

  describe("cacheGetOrCompute", () => {
    it("returns cached data without computing", async () => {
      mockRedisGet.mockResolvedValue({
        data: { cached: true },
        cached: true,
        latencyMs: 2,
      });

      const compute = jest.fn().mockResolvedValue({ computed: true });

      const result = await cacheGetOrCompute(
        "org_123",
        "dashboard",
        {},
        compute
      );

      expect(result.data).toEqual({ cached: true });
      expect(result.cached).toBe(true);
      expect(compute).not.toHaveBeenCalled();
    });

    it("computes and caches on miss", async () => {
      mockRedisGet.mockResolvedValue({
        data: null,
        cached: false,
        latencyMs: 1,
      });
      mockRedisSet.mockResolvedValue({ success: true, latencyMs: 1 });

      const compute = jest.fn().mockResolvedValue({ computed: true });

      const result = await cacheGetOrCompute(
        "org_123",
        "dashboard",
        {},
        compute
      );

      expect(result.data).toEqual({ computed: true });
      expect(result.cached).toBe(false);
      expect(compute).toHaveBeenCalled();
      // cacheSet is called asynchronously (fire and forget)
      await new Promise(resolve => setTimeout(resolve, 10));
      expect(mockRedisSet).toHaveBeenCalled();
    });

    it("returns computed data when Redis unavailable", async () => {
      mockIsRedisAvailable.mockReturnValue(false);

      const compute = jest.fn().mockResolvedValue({ computed: true });

      const result = await cacheGetOrCompute(
        "org_123",
        "dashboard",
        {},
        compute
      );

      expect(result.data).toEqual({ computed: true });
      expect(result.cached).toBe(false);
      expect(compute).toHaveBeenCalled();
    });
  });

  describe("invalidateOrgCache", () => {
    it("bumps cache version", async () => {
      mockBumpCacheVersion.mockResolvedValue(2);

      const result = await invalidateOrgCache("org_123");

      expect(result).toBe(true);
      expect(mockBumpCacheVersion).toHaveBeenCalledWith("org_123");
    });

    it("returns false when bump fails", async () => {
      mockBumpCacheVersion.mockResolvedValue(null);

      const result = await invalidateOrgCache("org_123");

      expect(result).toBe(false);
    });
  });

  describe("checkCacheStatus", () => {
    it("returns unavailable when Redis is down", async () => {
      mockIsRedisAvailable.mockReturnValue(false);

      const result = await checkCacheStatus("org_123", "dashboard", {});

      expect(result.available).toBe(false);
      expect(result.cacheVersion).toBeNull();
    });

    it("returns cache status when available", async () => {
      mockGetCacheVersion.mockResolvedValue(5);
      mockRedisGet.mockResolvedValue({
        data: "test",
        cached: true,
        latencyMs: 1,
      });

      const result = await checkCacheStatus("org_123", "dashboard", {});

      expect(result.available).toBe(true);
      expect(result.cacheVersion).toBe(5);
      expect(result.hasValue).toBe(true);
    });
  });
});

describe("Cache Key Parameters", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsRedisAvailable.mockReturnValue(true);
    mockGetNamespaceConfig.mockReturnValue({ ttl: 60 });
    mockGetCacheVersion.mockResolvedValue(1);
    mockRedisGet.mockResolvedValue({ data: null, cached: false, latencyMs: 1 });
  });

  it("generates different keys for different params", async () => {
    const keys: string[] = [];
    mockRedisGet.mockImplementation(async (key: string) => {
      keys.push(key);
      return { data: null, cached: false, latencyMs: 1 };
    });

    await cacheGet("org_123", "dashboard", { metric: "roas" });
    await cacheGet("org_123", "dashboard", { metric: "cpa" });

    expect(keys[0]).not.toBe(keys[1]);
  });

  it("generates same key for same params regardless of order", async () => {
    const keys: string[] = [];
    mockRedisGet.mockImplementation(async (key: string) => {
      keys.push(key);
      return { data: null, cached: false, latencyMs: 1 };
    });

    await cacheGet("org_123", "dashboard", { a: 1, b: 2 });
    await cacheGet("org_123", "dashboard", { b: 2, a: 1 });

    expect(keys[0]).toBe(keys[1]);
  });

  it("generates different keys for different orgs", async () => {
    const keys: string[] = [];
    mockRedisGet.mockImplementation(async (key: string) => {
      keys.push(key);
      return { data: null, cached: false, latencyMs: 1 };
    });

    await cacheGet("org_123", "dashboard", {});
    await cacheGet("org_456", "dashboard", {});

    expect(keys[0]).not.toBe(keys[1]);
    expect(keys[0]).toContain("org_123");
    expect(keys[1]).toContain("org_456");
  });

  it("generates different keys for different namespaces", async () => {
    const keys: string[] = [];
    mockRedisGet.mockImplementation(async (key: string) => {
      keys.push(key);
      return { data: null, cached: false, latencyMs: 1 };
    });

    await cacheGet("org_123", "dashboard", {});
    await cacheGet("org_123", "forecast", {});

    expect(keys[0]).not.toBe(keys[1]);
    expect(keys[0]).toContain("dashboard");
    expect(keys[1]).toContain("forecast");
  });
});
