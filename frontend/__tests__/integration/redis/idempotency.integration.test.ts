/**
 * Integration tests for Redis idempotency
 *
 * Tests that duplicate requests return cached results without re-execution.
 */

import { createMocks } from "node-mocks-http";
import type { NextApiRequest, NextApiResponse } from "next";
import {
  executeWithIdempotency,
  withIdempotencyHandler,
  generateIdempotencyKey,
  checkIdempotency,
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
const mockIsRedisAvailable =
  configModule.isRedisAvailable as jest.MockedFunction<
    typeof configModule.isRedisAvailable
  >;
const mockGetIdempotencyTtl =
  configModule.getIdempotencyTtl as jest.MockedFunction<
    typeof configModule.getIdempotencyTtl
  >;

describe("Redis Idempotency Integration", () => {
  const TEST_ORG_ID = "org_test_123";
  const TEST_USER_ID = "user_test_456";

  beforeEach(() => {
    jest.clearAllMocks();
    mockIsRedisAvailable.mockReturnValue(true);
    mockGetIdempotencyTtl.mockReturnValue(1800); // 30 minutes
  });

  describe("Duplicate Request Prevention", () => {
    it("executes handler on first request", async () => {
      mockRedisGet.mockResolvedValue({
        data: null,
        cached: false,
        latencyMs: 1,
      });
      mockRedisSet.mockResolvedValue({ success: true, latencyMs: 1 });

      const handler = jest
        .fn()
        .mockResolvedValue({ answer: "computed result" });

      const result = await executeWithIdempotency(
        "POST",
        "/api/ai/ask-analyst",
        { question: "What is my ROAS?" },
        handler,
        { orgId: TEST_ORG_ID, userId: TEST_USER_ID }
      );

      expect(handler).toHaveBeenCalledTimes(1);
      expect(result.data).toEqual({ answer: "computed result" });
      expect(result.cached).toBe(false);
    });

    it("returns cached result on duplicate request", async () => {
      // Simulate cached result
      mockRedisGet.mockResolvedValue({
        data: {
          result: { answer: "cached result" },
          status: 200,
          createdAt: new Date().toISOString(),
          expiresAt: new Date(Date.now() + 1800000).toISOString(),
        },
        cached: true,
        latencyMs: 1,
      });

      const handler = jest.fn().mockResolvedValue({ answer: "new result" });

      const result = await executeWithIdempotency(
        "POST",
        "/api/ai/ask-analyst",
        { question: "What is my ROAS?" },
        handler,
        { orgId: TEST_ORG_ID, userId: TEST_USER_ID }
      );

      expect(handler).not.toHaveBeenCalled();
      expect(result.data).toEqual({ answer: "cached result" });
      expect(result.cached).toBe(true);
    });

    it("caches result after execution", async () => {
      mockRedisGet.mockResolvedValue({
        data: null,
        cached: false,
        latencyMs: 1,
      });
      mockRedisSet.mockResolvedValue({ success: true, latencyMs: 1 });

      const handler = jest.fn().mockResolvedValue({ answer: "computed" });

      await executeWithIdempotency(
        "POST",
        "/api/ai/ask-analyst",
        { question: "test" },
        handler,
        { orgId: TEST_ORG_ID }
      );

      // Wait for async cache write
      await new Promise(resolve => setTimeout(resolve, 10));

      expect(mockRedisSet).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          result: { answer: "computed" },
          status: 200,
        }),
        1800
      );
    });
  });

  describe("Request Hashing", () => {
    it("same request generates same key", () => {
      const body = { question: "What is my ROAS?", mode: "advanced" };

      const key1 = generateIdempotencyKey("POST", "/api/ai/ask-analyst", body, {
        orgId: TEST_ORG_ID,
      });
      const key2 = generateIdempotencyKey("POST", "/api/ai/ask-analyst", body, {
        orgId: TEST_ORG_ID,
      });

      expect(key1).toBe(key2);
    });

    it("different body generates different key", () => {
      const key1 = generateIdempotencyKey(
        "POST",
        "/api/ai/ask-analyst",
        { question: "What is my ROAS?" },
        { orgId: TEST_ORG_ID }
      );
      const key2 = generateIdempotencyKey(
        "POST",
        "/api/ai/ask-analyst",
        { question: "What is my CTR?" },
        { orgId: TEST_ORG_ID }
      );

      expect(key1).not.toBe(key2);
    });

    it("different org generates different key", () => {
      const body = { question: "What is my ROAS?" };

      const key1 = generateIdempotencyKey("POST", "/api/ai/ask-analyst", body, {
        orgId: "org_a",
      });
      const key2 = generateIdempotencyKey("POST", "/api/ai/ask-analyst", body, {
        orgId: "org_b",
      });

      expect(key1).not.toBe(key2);
    });

    it("object key order does not affect hash", () => {
      const key1 = generateIdempotencyKey(
        "POST",
        "/api/ai",
        { a: 1, b: 2, c: 3 },
        { orgId: TEST_ORG_ID }
      );
      const key2 = generateIdempotencyKey(
        "POST",
        "/api/ai",
        { c: 3, a: 1, b: 2 },
        { orgId: TEST_ORG_ID }
      );

      expect(key1).toBe(key2);
    });
  });

  describe("checkIdempotency", () => {
    it("returns exists=false when no cached result", async () => {
      mockRedisGet.mockResolvedValue({
        data: null,
        cached: false,
        latencyMs: 1,
      });

      const result = await checkIdempotency("POST", "/api/ai/ask-analyst", {
        question: "test",
      });

      expect(result.exists).toBe(false);
      expect(result.data).toBeUndefined();
    });

    it("returns exists=true with data when cached", async () => {
      mockRedisGet.mockResolvedValue({
        data: {
          result: { answer: "cached" },
          status: 200,
          createdAt: new Date().toISOString(),
          expiresAt: new Date(Date.now() + 1800000).toISOString(),
        },
        cached: true,
        latencyMs: 1,
      });

      const result = await checkIdempotency("POST", "/api/ai/ask-analyst", {
        question: "test",
      });

      expect(result.exists).toBe(true);
      expect(result.data).toEqual({ answer: "cached" });
    });
  });

  describe("withIdempotencyHandler HOF", () => {
    it("executes handler on first POST request", async () => {
      mockRedisGet.mockResolvedValue({
        data: null,
        cached: false,
        latencyMs: 1,
      });
      mockRedisSet.mockResolvedValue({ success: true, latencyMs: 1 });

      const handler = jest.fn(
        async (req: NextApiRequest, res: NextApiResponse) => {
          res.status(200).json({ ok: true, answer: "computed" });
        }
      );

      const wrappedHandler = withIdempotencyHandler({
        getOrgId: () => TEST_ORG_ID,
        getUserId: () => TEST_USER_ID,
      })(handler);

      const { req, res } = createMocks({
        method: "POST",
        url: "/api/ai/ask-analyst",
        body: { question: "test" },
      });

      await wrappedHandler(
        req as unknown as NextApiRequest,
        res as unknown as NextApiResponse
      );

      expect(handler).toHaveBeenCalled();
      expect(res._getStatusCode()).toBe(200);

      const headers = res._getHeaders();
      expect(headers["x-idempotency-cached"]).toBe("false");
    });

    it("returns cached result on duplicate POST", async () => {
      mockRedisGet.mockResolvedValue({
        data: {
          result: { ok: true, answer: "cached" },
          status: 200,
          createdAt: new Date().toISOString(),
          expiresAt: new Date(Date.now() + 1800000).toISOString(),
        },
        cached: true,
        latencyMs: 1,
      });

      const handler = jest.fn(
        async (req: NextApiRequest, res: NextApiResponse) => {
          res.status(200).json({ ok: true, answer: "new" });
        }
      );

      const wrappedHandler = withIdempotencyHandler({
        getOrgId: () => TEST_ORG_ID,
        getUserId: () => TEST_USER_ID,
      })(handler);

      const { req, res } = createMocks({
        method: "POST",
        url: "/api/ai/ask-analyst",
        body: { question: "test" },
      });

      await wrappedHandler(
        req as unknown as NextApiRequest,
        res as unknown as NextApiResponse
      );

      expect(handler).not.toHaveBeenCalled();
      expect(res._getStatusCode()).toBe(200);

      const response = JSON.parse(res._getData());
      expect(response.answer).toBe("cached");

      const headers = res._getHeaders();
      expect(headers["x-idempotency-cached"]).toBe("true");
    });

    it("skips idempotency for GET requests", async () => {
      const handler = jest.fn(
        async (req: NextApiRequest, res: NextApiResponse) => {
          res.status(200).json({ ok: true });
        }
      );

      const wrappedHandler = withIdempotencyHandler({
        getOrgId: () => TEST_ORG_ID,
      })(handler);

      const { req, res } = createMocks({
        method: "GET",
        url: "/api/data",
      });

      await wrappedHandler(
        req as unknown as NextApiRequest,
        res as unknown as NextApiResponse
      );

      expect(handler).toHaveBeenCalled();
      expect(mockRedisGet).not.toHaveBeenCalled();
    });

    it("uses hashFields to filter body", async () => {
      const keys: string[] = [];
      mockRedisGet.mockImplementation(async (key: string) => {
        keys.push(key);
        return { data: null, cached: false, latencyMs: 1 };
      });
      mockRedisSet.mockResolvedValue({ success: true, latencyMs: 1 });

      const handler = jest.fn(
        async (req: NextApiRequest, res: NextApiResponse) => {
          res.status(200).json({ ok: true });
        }
      );

      const wrappedHandler = withIdempotencyHandler({
        getOrgId: () => TEST_ORG_ID,
        hashFields: ["question"], // Only hash 'question', ignore 'timestamp'
      })(handler);

      // Two requests with same question but different timestamp
      const { req: req1, res: res1 } = createMocks({
        method: "POST",
        url: "/api/ai",
        body: { question: "test", timestamp: 1 },
      });

      const { req: req2, res: res2 } = createMocks({
        method: "POST",
        url: "/api/ai",
        body: { question: "test", timestamp: 2 },
      });

      await wrappedHandler(
        req1 as unknown as NextApiRequest,
        res1 as unknown as NextApiResponse
      );
      await wrappedHandler(
        req2 as unknown as NextApiRequest,
        res2 as unknown as NextApiResponse
      );

      // Both should generate the same key (timestamp ignored)
      expect(keys[0]).toBe(keys[1]);
    });
  });

  describe("Graceful Degradation", () => {
    it("executes handler when Redis unavailable", async () => {
      mockIsRedisAvailable.mockReturnValue(false);

      const handler = jest.fn().mockResolvedValue({ answer: "computed" });

      const result = await executeWithIdempotency(
        "POST",
        "/api/ai/ask-analyst",
        { question: "test" },
        handler
      );

      expect(handler).toHaveBeenCalled();
      expect(result.data).toEqual({ answer: "computed" });
      expect(result.cached).toBe(false);
      expect(mockRedisGet).not.toHaveBeenCalled();
    });

    it("HOF passes through when Redis unavailable", async () => {
      mockIsRedisAvailable.mockReturnValue(false);

      const handler = jest.fn(
        async (req: NextApiRequest, res: NextApiResponse) => {
          res.status(200).json({ ok: true });
        }
      );

      const wrappedHandler = withIdempotencyHandler({
        getOrgId: () => TEST_ORG_ID,
      })(handler);

      const { req, res } = createMocks({
        method: "POST",
        url: "/api/ai",
        body: { question: "test" },
      });

      await wrappedHandler(
        req as unknown as NextApiRequest,
        res as unknown as NextApiResponse
      );

      expect(handler).toHaveBeenCalled();
      expect(mockRedisGet).not.toHaveBeenCalled();
    });
  });

  describe("TTL Expiration", () => {
    it("uses configured TTL for endpoint", async () => {
      mockRedisGet.mockResolvedValue({
        data: null,
        cached: false,
        latencyMs: 1,
      });
      mockRedisSet.mockResolvedValue({ success: true, latencyMs: 1 });
      mockGetIdempotencyTtl.mockReturnValue(3600); // 1 hour

      const handler = jest.fn().mockResolvedValue({ result: "ok" });

      await executeWithIdempotency(
        "POST",
        "/api/export/csv",
        { reportId: "123" },
        handler
      );

      await new Promise(resolve => setTimeout(resolve, 10));

      expect(mockRedisSet).toHaveBeenCalledWith(
        expect.any(String),
        expect.any(Object),
        3600
      );
    });

    it("allows custom TTL override", async () => {
      mockRedisGet.mockResolvedValue({
        data: null,
        cached: false,
        latencyMs: 1,
      });
      mockRedisSet.mockResolvedValue({ success: true, latencyMs: 1 });

      const handler = jest.fn().mockResolvedValue({ result: "ok" });

      await executeWithIdempotency(
        "POST",
        "/api/test",
        { data: "test" },
        handler,
        { ttl: 7200 } // 2 hour custom TTL
      );

      await new Promise(resolve => setTimeout(resolve, 10));

      expect(mockRedisSet).toHaveBeenCalledWith(
        expect.any(String),
        expect.any(Object),
        7200
      );
    });
  });
});
