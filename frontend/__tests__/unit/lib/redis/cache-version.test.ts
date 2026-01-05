/**
 * Tests for Cache Version Management
 */

import {
  getCacheVersion,
  bumpCacheVersion,
  resetCacheVersion,
  getCacheVersions,
  invalidateOrgCache,
  clearMemoryVersions,
  getMemoryVersions,
} from "../../../../lib/redis/cache-version";

// Mock the dependencies
jest.mock("../../../../lib/redis/client", () => ({
  redisGet: jest.fn(),
  redisSet: jest.fn(),
  redisIncr: jest.fn(),
}));

jest.mock("../../../../lib/redis/config", () => ({
  REDIS_CONFIG: {
    enabled: true,
    keyPrefix: "benchbot:test",
    logging: { enabled: false },
  },
  isRedisAvailable: jest.fn(),
}));

import { redisGet, redisSet, redisIncr } from "../../../../lib/redis/client";
import { isRedisAvailable } from "../../../../lib/redis/config";

describe("Cache Version", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearMemoryVersions();
    (isRedisAvailable as jest.Mock).mockReturnValue(true);
  });

  describe("getCacheVersion", () => {
    it("returns version from Redis when available", async () => {
      (redisGet as jest.Mock).mockResolvedValueOnce({
        data: 5,
        cached: true,
      });

      const version = await getCacheVersion("org_123");

      expect(version).toBe(5);
    });

    it("initializes to 1 when key does not exist", async () => {
      (redisGet as jest.Mock).mockResolvedValueOnce({
        data: null,
        cached: false,
      });
      (redisSet as jest.Mock).mockResolvedValueOnce({ success: true });

      const version = await getCacheVersion("org_123");

      expect(version).toBe(1);
      expect(redisSet).toHaveBeenCalled();
    });

    it("uses memory fallback when Redis unavailable", async () => {
      (isRedisAvailable as jest.Mock).mockReturnValue(false);

      const version = await getCacheVersion("org_123");

      expect(version).toBe(1);
      expect(redisGet).not.toHaveBeenCalled();
    });

    it("returns consistent memory version", async () => {
      (isRedisAvailable as jest.Mock).mockReturnValue(false);

      // Set a specific version
      await bumpCacheVersion("org_123");
      await bumpCacheVersion("org_123");
      await bumpCacheVersion("org_123");

      const version = await getCacheVersion("org_123");

      expect(version).toBe(4); // 1 + 3 bumps
    });
  });

  describe("bumpCacheVersion", () => {
    it("increments version in Redis", async () => {
      (redisIncr as jest.Mock).mockResolvedValueOnce({
        value: 6,
        latencyMs: 5,
      });

      const newVersion = await bumpCacheVersion("org_123");

      expect(newVersion).toBe(6);
    });

    it("initializes and returns 2 on INCR failure", async () => {
      (redisIncr as jest.Mock).mockResolvedValueOnce({
        value: null,
        error: "Key not found",
      });
      (redisSet as jest.Mock).mockResolvedValueOnce({ success: true });

      const newVersion = await bumpCacheVersion("org_123");

      expect(newVersion).toBe(2);
    });

    it("uses memory fallback when Redis unavailable", async () => {
      (isRedisAvailable as jest.Mock).mockReturnValue(false);

      const version1 = await bumpCacheVersion("org_123");
      const version2 = await bumpCacheVersion("org_123");

      expect(version1).toBe(2);
      expect(version2).toBe(3);
      expect(redisIncr).not.toHaveBeenCalled();
    });
  });

  describe("resetCacheVersion", () => {
    it("sets specific version in Redis", async () => {
      (redisSet as jest.Mock).mockResolvedValueOnce({ success: true });

      const success = await resetCacheVersion("org_123", 10);

      expect(success).toBe(true);
      expect(redisSet).toHaveBeenCalledWith(
        expect.any(String),
        10,
        expect.any(Number)
      );
    });

    it("defaults to version 1", async () => {
      (redisSet as jest.Mock).mockResolvedValueOnce({ success: true });

      await resetCacheVersion("org_123");

      expect(redisSet).toHaveBeenCalledWith(
        expect.any(String),
        1,
        expect.any(Number)
      );
    });

    it("updates memory version when Redis unavailable", async () => {
      (isRedisAvailable as jest.Mock).mockReturnValue(false);

      const success = await resetCacheVersion("org_123", 5);
      const version = await getCacheVersion("org_123");

      expect(success).toBe(true);
      expect(version).toBe(5);
    });
  });

  describe("getCacheVersions", () => {
    it("fetches multiple versions in parallel", async () => {
      (redisGet as jest.Mock)
        .mockResolvedValueOnce({ data: 1 })
        .mockResolvedValueOnce({ data: 2 })
        .mockResolvedValueOnce({ data: 3 });

      const versions = await getCacheVersions(["org_1", "org_2", "org_3"]);

      expect(versions.size).toBe(3);
      expect(versions.get("org_1")).toBe(1);
      expect(versions.get("org_2")).toBe(2);
      expect(versions.get("org_3")).toBe(3);
    });
  });

  describe("invalidateOrgCache", () => {
    it("bumps cache version", async () => {
      (redisIncr as jest.Mock).mockResolvedValueOnce({
        value: 5,
        latencyMs: 5,
      });

      const success = await invalidateOrgCache("org_123");

      expect(success).toBe(true);
      expect(redisIncr).toHaveBeenCalled();
    });

    it("returns false on failure", async () => {
      (redisIncr as jest.Mock).mockResolvedValueOnce({
        value: null,
        error: "Error",
      });
      (redisSet as jest.Mock).mockResolvedValueOnce({ success: false });

      const success = await invalidateOrgCache("org_123");

      expect(success).toBe(false);
    });
  });

  describe("memory version utilities", () => {
    it("clearMemoryVersions removes all versions", async () => {
      (isRedisAvailable as jest.Mock).mockReturnValue(false);

      await bumpCacheVersion("org_1");
      await bumpCacheVersion("org_2");

      expect(getMemoryVersions().size).toBe(2);

      clearMemoryVersions();

      expect(getMemoryVersions().size).toBe(0);
    });

    it("getMemoryVersions returns copy of map", async () => {
      (isRedisAvailable as jest.Mock).mockReturnValue(false);

      await bumpCacheVersion("org_1");

      const versions = getMemoryVersions();
      versions.set("org_2", 99); // Modify the copy

      const freshVersions = getMemoryVersions();
      expect(freshVersions.has("org_2")).toBe(false); // Original unmodified
    });
  });
});
