/**
 * Tests for Redis Client Wrapper
 */

import {
  redisGet,
  redisSet,
  redisDel,
  redisIncr,
  redisExpire,
  redisTtl,
  redisExists,
  redisSetNx,
  redisHealthCheck,
} from "../../../../lib/redis/client";

// Mock the config module to control availability
jest.mock("../../../../lib/redis/config", () => ({
  REDIS_CONFIG: {
    enabled: true,
    keyPrefix: "benchbot:test",
    defaultTtl: 60,
    env: "test",
    logging: {
      enabled: false,
      level: "error",
    },
  },
  isRedisAvailable: jest.fn(),
}));

import { isRedisAvailable } from "../../../../lib/redis/config";

// Mock fetch
const mockFetch = jest.fn();
global.fetch = mockFetch;

describe("Redis Client", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (isRedisAvailable as jest.Mock).mockReturnValue(true);
    process.env.KV_REST_API_URL = "https://test.upstash.io";
    process.env.KV_REST_API_TOKEN = "test-token";
  });

  afterEach(() => {
    delete process.env.KV_REST_API_URL;
    delete process.env.KV_REST_API_TOKEN;
  });

  describe("redisGet", () => {
    it("returns null when Redis is unavailable", async () => {
      (isRedisAvailable as jest.Mock).mockReturnValue(false);

      const result = await redisGet("test-key");

      expect(result).toEqual({ data: null, cached: false, latencyMs: 0 });
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it("returns cached data on hit", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ result: JSON.stringify({ foo: "bar" }) }),
      });

      const result = await redisGet<{ foo: string }>("test-key");

      expect(result.data).toEqual({ foo: "bar" });
      expect(result.cached).toBe(true);
      expect(result.latencyMs).toBeGreaterThanOrEqual(0);
    });

    it("returns null on cache miss", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ result: null }),
      });

      const result = await redisGet("missing-key");

      expect(result.data).toBeNull();
      expect(result.cached).toBe(false);
    });

    it("returns null on 404", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 404,
      });

      const result = await redisGet("missing-key");

      expect(result.data).toBeNull();
      expect(result.cached).toBe(false);
    });

    it("handles errors gracefully", async () => {
      mockFetch.mockRejectedValueOnce(new Error("Network error"));

      const result = await redisGet("test-key");

      expect(result.data).toBeNull();
      expect(result.cached).toBe(false);
      expect(result.error).toBe("Network error");
    });
  });

  describe("redisSet", () => {
    it("returns success when Redis is unavailable", async () => {
      (isRedisAvailable as jest.Mock).mockReturnValue(false);

      const result = await redisSet("test-key", { foo: "bar" }, 60);

      expect(result.success).toBe(true);
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it("sets value with TTL", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ result: "OK" }),
      });

      const result = await redisSet("test-key", { foo: "bar" }, 60);

      expect(result.success).toBe(true);
      // Upstash REST API uses URL path format: /set/:key/:value/EX/:seconds
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringMatching(/\/set\/test-key\/.*\/EX\/60$/),
        expect.objectContaining({
          method: "POST",
        })
      );
    });

    it("handles errors gracefully", async () => {
      mockFetch.mockRejectedValueOnce(new Error("Write failed"));

      const result = await redisSet("test-key", { foo: "bar" }, 60);

      expect(result.success).toBe(false);
      expect(result.error).toBe("Write failed");
    });
  });

  describe("redisDel", () => {
    it("returns success when Redis is unavailable", async () => {
      (isRedisAvailable as jest.Mock).mockReturnValue(false);

      const result = await redisDel("test-key");

      expect(result.success).toBe(true);
    });

    it("deletes key successfully", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ result: 1 }),
      });

      const result = await redisDel("test-key");

      expect(result.success).toBe(true);
    });

    it("handles errors gracefully", async () => {
      mockFetch.mockRejectedValueOnce(new Error("Delete failed"));

      const result = await redisDel("test-key");

      expect(result.success).toBe(false);
      expect(result.error).toBe("Delete failed");
    });
  });

  describe("redisIncr", () => {
    it("returns null when Redis is unavailable", async () => {
      (isRedisAvailable as jest.Mock).mockReturnValue(false);

      const result = await redisIncr("counter");

      expect(result.value).toBeNull();
    });

    it("increments counter successfully", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ result: 5 }),
      });

      const result = await redisIncr("counter");

      expect(result.value).toBe(5);
    });

    it("handles errors gracefully", async () => {
      mockFetch.mockRejectedValueOnce(new Error("Incr failed"));

      const result = await redisIncr("counter");

      expect(result.value).toBeNull();
      expect(result.error).toBe("Incr failed");
    });
  });

  describe("redisExpire", () => {
    it("returns success when Redis is unavailable", async () => {
      (isRedisAvailable as jest.Mock).mockReturnValue(false);

      const result = await redisExpire("test-key", 60);

      expect(result.success).toBe(true);
    });

    it("sets expiration successfully", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ result: 1 }),
      });

      const result = await redisExpire("test-key", 60);

      expect(result.success).toBe(true);
    });
  });

  describe("redisTtl", () => {
    it("returns -2 when Redis is unavailable", async () => {
      (isRedisAvailable as jest.Mock).mockReturnValue(false);

      const result = await redisTtl("test-key");

      expect(result.ttl).toBe(-2);
    });

    it("returns TTL for key", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ result: 300 }),
      });

      const result = await redisTtl("test-key");

      expect(result.ttl).toBe(300);
    });
  });

  describe("redisExists", () => {
    it("returns false when Redis is unavailable", async () => {
      (isRedisAvailable as jest.Mock).mockReturnValue(false);

      const result = await redisExists("test-key");

      expect(result.exists).toBe(false);
    });

    it("returns true when key exists", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ result: 1 }),
      });

      const result = await redisExists("test-key");

      expect(result.exists).toBe(true);
    });

    it("returns false when key does not exist", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ result: 0 }),
      });

      const result = await redisExists("missing-key");

      expect(result.exists).toBe(false);
    });
  });

  describe("redisSetNx", () => {
    it("returns true when Redis is unavailable", async () => {
      (isRedisAvailable as jest.Mock).mockReturnValue(false);

      const result = await redisSetNx("test-key", "value", 60);

      expect(result.set).toBe(true);
    });

    it("returns true when key was set", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ result: "OK" }),
      });

      const result = await redisSetNx("test-key", "value", 60);

      expect(result.set).toBe(true);
    });

    it("returns false when key already exists", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ result: null }),
      });

      const result = await redisSetNx("existing-key", "value", 60);

      expect(result.set).toBe(false);
    });
  });

  describe("redisHealthCheck", () => {
    it("returns unavailable when Redis is disabled", async () => {
      (isRedisAvailable as jest.Mock).mockReturnValue(false);

      const result = await redisHealthCheck();

      expect(result.available).toBe(false);
      expect(result.error).toContain("disabled");
    });

    it("returns available on successful ping", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ result: "PONG" }),
      });

      const result = await redisHealthCheck();

      expect(result.available).toBe(true);
      expect(result.latencyMs).toBeGreaterThanOrEqual(0);
    });

    it("returns unavailable on ping failure", async () => {
      mockFetch.mockRejectedValueOnce(new Error("Connection refused"));

      const result = await redisHealthCheck();

      expect(result.available).toBe(false);
      expect(result.error).toBe("Connection refused");
    });
  });
});
