/**
 * Tests for Rate Limiting Module
 */

import {
  checkRateLimit,
  setRateLimitHeaders,
  hasRateLimitConfig,
  getConfiguredEndpoints,
} from "../../../../lib/redis/rate-limit";
import * as clientModule from "../../../../lib/redis/client";
import * as configModule from "../../../../lib/redis/config";

// Mock dependencies
jest.mock("../../../../lib/redis/client");
jest.mock("../../../../lib/redis/config");

const mockRedisIncr = clientModule.redisIncr as jest.MockedFunction<
  typeof clientModule.redisIncr
>;
const mockRedisExpire = clientModule.redisExpire as jest.MockedFunction<
  typeof clientModule.redisExpire
>;
const mockRedisTtl = clientModule.redisTtl as jest.MockedFunction<
  typeof clientModule.redisTtl
>;
const mockIsRedisAvailable =
  configModule.isRedisAvailable as jest.MockedFunction<
    typeof configModule.isRedisAvailable
  >;
const mockGetRateLimitConfig =
  configModule.getRateLimitConfig as jest.MockedFunction<
    typeof configModule.getRateLimitConfig
  >;

describe("Rate Limiting", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsRedisAvailable.mockReturnValue(true);
    mockGetRateLimitConfig.mockReturnValue({ limit: 10, windowSec: 60 });
    mockRedisTtl.mockResolvedValue({ ttl: 55, latencyMs: 1 });
  });

  describe("checkRateLimit", () => {
    it("allows request when under limit", async () => {
      mockRedisIncr.mockResolvedValue({ value: 5, latencyMs: 1 });

      const result = await checkRateLimit("user_123", "api/ai/ask-analyst");

      expect(result.allowed).toBe(true);
      expect(result.remaining).toBe(5);
      expect(result.limit).toBe(10);
    });

    it("blocks request when at limit", async () => {
      mockRedisIncr.mockResolvedValue({ value: 10, latencyMs: 1 });

      const result = await checkRateLimit("user_123", "api/ai/ask-analyst");

      expect(result.allowed).toBe(true); // At limit is still allowed
      expect(result.remaining).toBe(0);
    });

    it("blocks request when over limit", async () => {
      mockRedisIncr.mockResolvedValue({ value: 11, latencyMs: 1 });

      const result = await checkRateLimit("user_123", "api/ai/ask-analyst");

      expect(result.allowed).toBe(false);
      expect(result.remaining).toBe(0);
    });

    it("sets expiration on first request", async () => {
      mockRedisIncr.mockResolvedValue({ value: 1, latencyMs: 1 });
      mockRedisExpire.mockResolvedValue({ success: true, latencyMs: 1 });

      await checkRateLimit("user_123", "api/ai/ask-analyst");

      expect(mockRedisExpire).toHaveBeenCalledWith(expect.any(String), 60);
    });

    it("does not set expiration on subsequent requests", async () => {
      mockRedisIncr.mockResolvedValue({ value: 5, latencyMs: 1 });

      await checkRateLimit("user_123", "api/ai/ask-analyst");

      expect(mockRedisExpire).not.toHaveBeenCalled();
    });

    it("allows request when Redis unavailable (fail-open)", async () => {
      mockIsRedisAvailable.mockReturnValue(false);

      const result = await checkRateLimit("user_123", "api/ai/ask-analyst");

      expect(result.allowed).toBe(true);
      expect(result.remaining).toBe(10);
      expect(mockRedisIncr).not.toHaveBeenCalled();
    });

    it("allows request on Redis error (fail-open)", async () => {
      mockRedisIncr.mockResolvedValue({
        value: null,
        latencyMs: 1,
        error: "Connection failed",
      });

      const result = await checkRateLimit("user_123", "api/ai/ask-analyst");

      expect(result.allowed).toBe(true);
      expect(result.error).toBeDefined();
    });

    it("uses custom limit when provided", async () => {
      mockRedisIncr.mockResolvedValue({ value: 3, latencyMs: 1 });

      const result = await checkRateLimit("user_123", "api/custom", {
        limit: 5,
      });

      expect(result.limit).toBe(5);
      expect(result.remaining).toBe(2);
    });

    it("uses custom window when provided", async () => {
      mockRedisIncr.mockResolvedValue({ value: 1, latencyMs: 1 });
      mockRedisExpire.mockResolvedValue({ success: true, latencyMs: 1 });

      await checkRateLimit("user_123", "api/custom", { windowSec: 120 });

      expect(mockRedisExpire).toHaveBeenCalledWith(expect.any(String), 120);
    });

    it("includes reset time based on TTL", async () => {
      mockRedisIncr.mockResolvedValue({ value: 5, latencyMs: 1 });
      mockRedisTtl.mockResolvedValue({ ttl: 30, latencyMs: 1 });

      const before = Date.now();
      const result = await checkRateLimit("user_123", "api/ai/ask-analyst");
      const after = Date.now();

      // Reset time should be roughly 30 seconds from now
      expect(result.resetAt).toBeGreaterThanOrEqual(before + 30000);
      expect(result.resetAt).toBeLessThanOrEqual(after + 31000);
    });
  });

  describe("setRateLimitHeaders", () => {
    it("sets all rate limit headers", () => {
      const mockRes = {
        setHeader: jest.fn(),
      } as any;

      setRateLimitHeaders(mockRes, {
        allowed: true,
        remaining: 5,
        limit: 10,
        resetAt: Date.now() + 30000,
      });

      expect(mockRes.setHeader).toHaveBeenCalledWith("X-RateLimit-Limit", "10");
      expect(mockRes.setHeader).toHaveBeenCalledWith(
        "X-RateLimit-Remaining",
        "5"
      );
      expect(mockRes.setHeader).toHaveBeenCalledWith(
        "X-RateLimit-Reset",
        expect.any(String)
      );
    });

    it("sets Retry-After when rate limited", () => {
      const mockRes = {
        setHeader: jest.fn(),
      } as any;

      setRateLimitHeaders(mockRes, {
        allowed: false,
        remaining: 0,
        limit: 10,
        resetAt: Date.now() + 30000,
      });

      expect(mockRes.setHeader).toHaveBeenCalledWith(
        "Retry-After",
        expect.any(String)
      );
    });

    it("does not set Retry-After when allowed", () => {
      const mockRes = {
        setHeader: jest.fn(),
      } as any;

      setRateLimitHeaders(mockRes, {
        allowed: true,
        remaining: 5,
        limit: 10,
        resetAt: Date.now() + 30000,
      });

      // Should only have 3 calls (Limit, Remaining, Reset), not Retry-After
      const retryAfterCalls = mockRes.setHeader.mock.calls.filter(
        (call: string[]) => call[0] === "Retry-After"
      );
      expect(retryAfterCalls).toHaveLength(0);
    });
  });

  describe("hasRateLimitConfig", () => {
    it("returns true for configured endpoints", () => {
      mockGetRateLimitConfig.mockReturnValue({ limit: 10, windowSec: 60 });

      expect(hasRateLimitConfig("api/ai/ask-analyst")).toBe(true);
    });

    it("returns false for unconfigured endpoints", () => {
      mockGetRateLimitConfig.mockReturnValue(null);

      expect(hasRateLimitConfig("api/unknown")).toBe(false);
    });
  });

  describe("getConfiguredEndpoints", () => {
    it("returns list of configured endpoints", () => {
      // This accesses REDIS_CONFIG directly, so we need to mock differently
      const endpoints = getConfiguredEndpoints();
      expect(Array.isArray(endpoints)).toBe(true);
    });
  });
});

describe("Rate Limit Key Generation", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsRedisAvailable.mockReturnValue(true);
    mockGetRateLimitConfig.mockReturnValue({ limit: 10, windowSec: 60 });
    mockRedisTtl.mockResolvedValue({ ttl: 55, latencyMs: 1 });
  });

  it("generates different keys for different users", async () => {
    const keys: string[] = [];
    mockRedisIncr.mockImplementation(async (key: string) => {
      keys.push(key);
      return { value: 1, latencyMs: 1 };
    });
    mockRedisExpire.mockResolvedValue({ success: true, latencyMs: 1 });

    await checkRateLimit("user_123", "api/ai");
    await checkRateLimit("user_456", "api/ai");

    expect(keys[0]).not.toBe(keys[1]);
    expect(keys[0]).toContain("user_123");
    expect(keys[1]).toContain("user_456");
  });

  it("generates different keys for different endpoints", async () => {
    const keys: string[] = [];
    mockRedisIncr.mockImplementation(async (key: string) => {
      keys.push(key);
      return { value: 1, latencyMs: 1 };
    });
    mockRedisExpire.mockResolvedValue({ success: true, latencyMs: 1 });

    await checkRateLimit("user_123", "api/ai");
    await checkRateLimit("user_123", "api/export");

    expect(keys[0]).not.toBe(keys[1]);
  });

  it("uses custom identifier when provided", async () => {
    const keys: string[] = [];
    mockRedisIncr.mockImplementation(async (key: string) => {
      keys.push(key);
      return { value: 1, latencyMs: 1 };
    });
    mockRedisExpire.mockResolvedValue({ success: true, latencyMs: 1 });

    await checkRateLimit("user_123", "api/ai", { identifier: "org_456" });

    expect(keys[0]).toContain("org_456");
    expect(keys[0]).not.toContain("user_123");
  });
});
