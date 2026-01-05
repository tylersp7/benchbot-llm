/**
 * Integration tests for Redis rate limiting
 *
 * Tests that rate limiting properly returns 429 responses when limits are exceeded.
 */

import { createMocks } from "node-mocks-http";
import type { NextApiRequest, NextApiResponse } from "next";
import {
  checkRateLimit,
  sendRateLimitResponse,
  setRateLimitHeaders,
  withRateLimit,
} from "../../../lib/redis";
import * as clientModule from "../../../lib/redis/client";
import * as configModule from "../../../lib/redis/config";

// Mock Redis client
jest.mock("../../../lib/redis/client");
jest.mock("../../../lib/redis/config");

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

describe("Redis Rate Limiting Integration", () => {
  const TEST_USER_ID = "user_test_123";
  const TEST_ENDPOINT = "api/ai/ask-analyst";

  beforeEach(() => {
    jest.clearAllMocks();
    mockIsRedisAvailable.mockReturnValue(true);
    mockGetRateLimitConfig.mockReturnValue({ limit: 10, windowSec: 60 });
    mockRedisExpire.mockResolvedValue({ success: true, latencyMs: 1 });
    // redisTtl returns { ttl: number, latencyMs: number }
    mockRedisTtl.mockResolvedValue({ ttl: 60, latencyMs: 1 });
  });

  describe("Rate Limit Check", () => {
    it("allows requests under the limit", async () => {
      mockRedisIncr.mockResolvedValue({ value: 5, latencyMs: 1 });

      const result = await checkRateLimit(TEST_USER_ID, TEST_ENDPOINT);

      expect(result.allowed).toBe(true);
      expect(result.remaining).toBe(5); // 10 - 5 = 5
      expect(result.limit).toBe(10);
    });

    it("blocks requests over the limit", async () => {
      mockRedisIncr.mockResolvedValue({ value: 11, latencyMs: 1 });

      const result = await checkRateLimit(TEST_USER_ID, TEST_ENDPOINT);

      expect(result.allowed).toBe(false);
      expect(result.remaining).toBe(0);
    });

    it("blocks requests at exactly the limit + 1", async () => {
      mockRedisIncr.mockResolvedValue({ value: 11, latencyMs: 1 });

      const result = await checkRateLimit(TEST_USER_ID, TEST_ENDPOINT);

      expect(result.allowed).toBe(false);
    });

    it("allows requests at exactly the limit", async () => {
      mockRedisIncr.mockResolvedValue({ value: 10, latencyMs: 1 });

      const result = await checkRateLimit(TEST_USER_ID, TEST_ENDPOINT);

      expect(result.allowed).toBe(true);
      expect(result.remaining).toBe(0);
    });
  });

  describe("429 Response", () => {
    it("sendRateLimitResponse returns 429 with proper headers", async () => {
      const { req, res } = createMocks({
        method: "POST",
      });

      const rateLimitResult = {
        allowed: false,
        remaining: 0,
        limit: 10,
        resetAt: Date.now() + 30000,
        windowSec: 60,
      };

      sendRateLimitResponse(res as unknown as NextApiResponse, rateLimitResult);

      expect(res._getStatusCode()).toBe(429);

      const response = JSON.parse(res._getData());
      expect(response.error).toContain("Rate limit exceeded");
      expect(response.retryAfter).toBeDefined();
    });

    it("includes Retry-After header in seconds", async () => {
      const { req, res } = createMocks({
        method: "POST",
      });

      const resetAt = Date.now() + 30000; // 30 seconds from now
      const rateLimitResult = {
        allowed: false,
        remaining: 0,
        limit: 10,
        resetAt,
        windowSec: 60,
      };

      sendRateLimitResponse(res as unknown as NextApiResponse, rateLimitResult);

      const retryAfter = parseInt(
        res._getHeaders()["retry-after"] as string,
        10
      );
      expect(retryAfter).toBeGreaterThan(0);
      expect(retryAfter).toBeLessThanOrEqual(30);
    });
  });

  describe("Rate Limit Headers", () => {
    it("setRateLimitHeaders sets standard headers", async () => {
      const { req, res } = createMocks({
        method: "GET",
      });

      const rateLimitResult = {
        allowed: true,
        remaining: 7,
        limit: 10,
        resetAt: Date.now() + 45000,
        windowSec: 60,
      };

      setRateLimitHeaders(res as unknown as NextApiResponse, rateLimitResult);

      const headers = res._getHeaders();
      expect(headers["x-ratelimit-limit"]).toBe("10");
      expect(headers["x-ratelimit-remaining"]).toBe("7");
      expect(headers["x-ratelimit-reset"]).toBeDefined();
    });
  });

  describe("withRateLimit HOF", () => {
    it("allows request and calls handler when under limit", async () => {
      mockRedisIncr.mockResolvedValue({ value: 3, latencyMs: 1 });

      const handler = jest.fn(
        async (req: NextApiRequest, res: NextApiResponse) => {
          res.status(200).json({ ok: true });
        }
      );

      const wrappedHandler = withRateLimit({
        getUserId: () => TEST_USER_ID,
      })(handler);

      const { req, res } = createMocks({
        method: "POST",
        url: "/api/ai/ask-analyst",
      });

      await wrappedHandler(
        req as unknown as NextApiRequest,
        res as unknown as NextApiResponse
      );

      expect(handler).toHaveBeenCalled();
      expect(res._getStatusCode()).toBe(200);
    });

    it("returns 429 without calling handler when over limit", async () => {
      mockRedisIncr.mockResolvedValue({ value: 15, latencyMs: 1 });

      const handler = jest.fn(
        async (req: NextApiRequest, res: NextApiResponse) => {
          res.status(200).json({ ok: true });
        }
      );

      const wrappedHandler = withRateLimit({
        getUserId: () => TEST_USER_ID,
      })(handler);

      const { req, res } = createMocks({
        method: "POST",
        url: "/api/ai/ask-analyst",
      });

      await wrappedHandler(
        req as unknown as NextApiRequest,
        res as unknown as NextApiResponse
      );

      expect(handler).not.toHaveBeenCalled();
      expect(res._getStatusCode()).toBe(429);
    });
  });

  describe("Endpoint-Specific Limits", () => {
    it("applies different limits per endpoint pattern", async () => {
      // AI endpoint: 10 req/60s
      mockGetRateLimitConfig.mockImplementation((endpoint: string) => {
        if (endpoint.startsWith("api/ai")) {
          return { limit: 10, windowSec: 60 };
        }
        if (endpoint.startsWith("api/export")) {
          return { limit: 5, windowSec: 60 };
        }
        return null;
      });

      mockRedisIncr.mockResolvedValue({ value: 7, latencyMs: 1 });

      const aiResult = await checkRateLimit(TEST_USER_ID, "api/ai/ask-analyst");
      expect(aiResult.limit).toBe(10);
      expect(aiResult.remaining).toBe(3);

      const exportResult = await checkRateLimit(TEST_USER_ID, "api/export/csv");
      expect(exportResult.limit).toBe(5);
      expect(exportResult.remaining).toBe(0); // 7 > 5, so no remaining
    });
  });

  describe("Graceful Degradation", () => {
    it("allows all requests when Redis unavailable", async () => {
      mockIsRedisAvailable.mockReturnValue(false);

      const result = await checkRateLimit(TEST_USER_ID, TEST_ENDPOINT);

      expect(result.allowed).toBe(true);
      expect(mockRedisIncr).not.toHaveBeenCalled();
    });

    it("HOF passes through when Redis unavailable", async () => {
      mockIsRedisAvailable.mockReturnValue(false);

      const handler = jest.fn(
        async (req: NextApiRequest, res: NextApiResponse) => {
          res.status(200).json({ ok: true });
        }
      );

      const wrappedHandler = withRateLimit({
        getUserId: () => TEST_USER_ID,
      })(handler);

      const { req, res } = createMocks({
        method: "POST",
        url: "/api/ai/ask-analyst",
      });

      await wrappedHandler(
        req as unknown as NextApiRequest,
        res as unknown as NextApiResponse
      );

      expect(handler).toHaveBeenCalled();
      expect(res._getStatusCode()).toBe(200);
    });
  });

  describe("Per-User Isolation", () => {
    it("rate limits are per-user", async () => {
      const userCounts: Record<string, number> = {
        user_a: 0,
        user_b: 0,
      };

      mockRedisIncr.mockImplementation(async (key: string) => {
        if (key.includes("user_a")) {
          userCounts.user_a++;
          return { value: userCounts.user_a, latencyMs: 1 };
        }
        if (key.includes("user_b")) {
          userCounts.user_b++;
          return { value: userCounts.user_b, latencyMs: 1 };
        }
        return { value: 1, latencyMs: 1 };
      });

      // User A makes 8 requests
      for (let i = 0; i < 8; i++) {
        await checkRateLimit("user_a", TEST_ENDPOINT);
      }

      // User B makes 3 requests
      for (let i = 0; i < 3; i++) {
        await checkRateLimit("user_b", TEST_ENDPOINT);
      }

      // User A at 8, User B at 3
      expect(userCounts.user_a).toBe(8);
      expect(userCounts.user_b).toBe(3);

      // User A's next request (9th) should still be allowed
      const resultA = await checkRateLimit("user_a", TEST_ENDPOINT);
      expect(resultA.allowed).toBe(true);

      // User B's next request (4th) should be allowed
      const resultB = await checkRateLimit("user_b", TEST_ENDPOINT);
      expect(resultB.allowed).toBe(true);
    });
  });
});
