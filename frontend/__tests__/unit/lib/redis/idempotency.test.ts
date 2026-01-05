/**
 * Tests for Idempotency Module
 */

import {
  executeWithIdempotency,
  checkIdempotency,
  setIdempotencyHeaders,
  hasIdempotencyConfig,
  getConfiguredIdempotencyEndpoints,
  generateIdempotencyKey,
} from "../../../../lib/redis/idempotency";
import * as clientModule from "../../../../lib/redis/client";
import * as configModule from "../../../../lib/redis/config";

// Mock dependencies
jest.mock("../../../../lib/redis/client");
jest.mock("../../../../lib/redis/config");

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

describe("Idempotency", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsRedisAvailable.mockReturnValue(true);
    mockGetIdempotencyTtl.mockReturnValue(1800); // 30 minutes
  });

  describe("executeWithIdempotency", () => {
    it("executes handler on first request", async () => {
      mockRedisGet.mockResolvedValue({
        data: null,
        cached: false,
        latencyMs: 1,
      });
      mockRedisSet.mockResolvedValue({ success: true, latencyMs: 1 });

      const handler = jest.fn().mockResolvedValue({ result: "computed" });

      const result = await executeWithIdempotency(
        "POST",
        "/api/ai/ask-analyst",
        { question: "test" },
        handler
      );

      expect(handler).toHaveBeenCalled();
      expect(result.data).toEqual({ result: "computed" });
      expect(result.cached).toBe(false);
    });

    it("returns cached result on duplicate request", async () => {
      mockRedisGet.mockResolvedValue({
        data: {
          result: { result: "cached" },
          status: 200,
          createdAt: new Date().toISOString(),
          expiresAt: new Date(Date.now() + 1800000).toISOString(),
        },
        cached: true,
        latencyMs: 1,
      });

      const handler = jest.fn().mockResolvedValue({ result: "computed" });

      const result = await executeWithIdempotency(
        "POST",
        "/api/ai/ask-analyst",
        { question: "test" },
        handler
      );

      expect(handler).not.toHaveBeenCalled();
      expect(result.data).toEqual({ result: "cached" });
      expect(result.cached).toBe(true);
    });

    it("caches result after execution", async () => {
      mockRedisGet.mockResolvedValue({
        data: null,
        cached: false,
        latencyMs: 1,
      });
      mockRedisSet.mockResolvedValue({ success: true, latencyMs: 1 });

      const handler = jest.fn().mockResolvedValue({ result: "computed" });

      await executeWithIdempotency(
        "POST",
        "/api/ai/ask-analyst",
        { question: "test" },
        handler
      );

      // Wait for async cache write
      await new Promise(resolve => setTimeout(resolve, 10));

      expect(mockRedisSet).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          result: { result: "computed" },
          status: 200,
        }),
        1800
      );
    });

    it("executes without caching when Redis unavailable", async () => {
      mockIsRedisAvailable.mockReturnValue(false);

      const handler = jest.fn().mockResolvedValue({ result: "computed" });

      const result = await executeWithIdempotency(
        "POST",
        "/api/ai/ask-analyst",
        { question: "test" },
        handler
      );

      expect(handler).toHaveBeenCalled();
      expect(result.data).toEqual({ result: "computed" });
      expect(result.cached).toBe(false);
      expect(mockRedisGet).not.toHaveBeenCalled();
    });

    it("uses custom TTL when provided", async () => {
      mockRedisGet.mockResolvedValue({
        data: null,
        cached: false,
        latencyMs: 1,
      });
      mockRedisSet.mockResolvedValue({ success: true, latencyMs: 1 });

      const handler = jest.fn().mockResolvedValue({ result: "computed" });

      await executeWithIdempotency(
        "POST",
        "/api/ai/ask-analyst",
        { question: "test" },
        handler,
        { ttl: 3600 }
      );

      await new Promise(resolve => setTimeout(resolve, 10));

      expect(mockRedisSet).toHaveBeenCalledWith(
        expect.any(String),
        expect.any(Object),
        3600
      );
    });

    it("includes orgId in hash when provided", async () => {
      const keys: string[] = [];
      mockRedisGet.mockImplementation(async (key: string) => {
        keys.push(key);
        return { data: null, cached: false, latencyMs: 1 };
      });
      mockRedisSet.mockResolvedValue({ success: true, latencyMs: 1 });

      const handler = jest.fn().mockResolvedValue({ result: "computed" });

      await executeWithIdempotency(
        "POST",
        "/api/ai/ask-analyst",
        { question: "test" },
        handler,
        { orgId: "org_123" }
      );

      await executeWithIdempotency(
        "POST",
        "/api/ai/ask-analyst",
        { question: "test" },
        handler,
        { orgId: "org_456" }
      );

      // Different orgs should generate different keys
      expect(keys[0]).not.toBe(keys[1]);
    });

    it("executes handler on Redis error (fail-open)", async () => {
      mockRedisGet.mockRejectedValue(new Error("Connection failed"));

      const handler = jest.fn().mockResolvedValue({ result: "computed" });

      const result = await executeWithIdempotency(
        "POST",
        "/api/ai/ask-analyst",
        { question: "test" },
        handler
      );

      expect(handler).toHaveBeenCalled();
      expect(result.data).toEqual({ result: "computed" });
      expect(result.cached).toBe(false);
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
          result: { answer: "cached response" },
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
      expect(result.data).toEqual({ answer: "cached response" });
    });

    it("returns exists=false when Redis unavailable", async () => {
      mockIsRedisAvailable.mockReturnValue(false);

      const result = await checkIdempotency("POST", "/api/ai/ask-analyst", {
        question: "test",
      });

      expect(result.exists).toBe(false);
      expect(mockRedisGet).not.toHaveBeenCalled();
    });
  });

  describe("setIdempotencyHeaders", () => {
    it("sets idempotency headers", () => {
      const mockRes = {
        setHeader: jest.fn(),
      } as any;

      setIdempotencyHeaders(mockRes, {
        key: "benchbot:test:idempotency:abc123",
        cached: true,
      });

      expect(mockRes.setHeader).toHaveBeenCalledWith(
        "X-Idempotency-Key",
        "benchbot:test:idempotency:abc123"
      );
      expect(mockRes.setHeader).toHaveBeenCalledWith(
        "X-Idempotency-Cached",
        "true"
      );
    });

    it("sets cached=false when not cached", () => {
      const mockRes = {
        setHeader: jest.fn(),
      } as any;

      setIdempotencyHeaders(mockRes, {
        key: "benchbot:test:idempotency:abc123",
        cached: false,
      });

      expect(mockRes.setHeader).toHaveBeenCalledWith(
        "X-Idempotency-Cached",
        "false"
      );
    });
  });

  describe("hasIdempotencyConfig", () => {
    it("returns true for configured endpoints", () => {
      mockGetIdempotencyTtl.mockReturnValue(1800);

      expect(hasIdempotencyConfig("api/ai/ask-analyst")).toBe(true);
    });

    it("returns false for unconfigured endpoints", () => {
      mockGetIdempotencyTtl.mockReturnValue(null);

      expect(hasIdempotencyConfig("api/unknown")).toBe(false);
    });
  });

  describe("getConfiguredIdempotencyEndpoints", () => {
    it("returns list of configured endpoints", () => {
      const endpoints = getConfiguredIdempotencyEndpoints();
      expect(Array.isArray(endpoints)).toBe(true);
    });
  });

  describe("generateIdempotencyKey", () => {
    it("generates consistent keys for same input", () => {
      const key1 = generateIdempotencyKey("POST", "/api/ai/ask-analyst", {
        question: "test",
      });
      const key2 = generateIdempotencyKey("POST", "/api/ai/ask-analyst", {
        question: "test",
      });

      expect(key1).toBe(key2);
    });

    it("generates different keys for different bodies", () => {
      const key1 = generateIdempotencyKey("POST", "/api/ai/ask-analyst", {
        question: "test1",
      });
      const key2 = generateIdempotencyKey("POST", "/api/ai/ask-analyst", {
        question: "test2",
      });

      expect(key1).not.toBe(key2);
    });

    it("generates different keys for different methods", () => {
      const key1 = generateIdempotencyKey("POST", "/api/ai/ask-analyst", {
        question: "test",
      });
      const key2 = generateIdempotencyKey("PUT", "/api/ai/ask-analyst", {
        question: "test",
      });

      expect(key1).not.toBe(key2);
    });

    it("generates different keys with different orgId", () => {
      const key1 = generateIdempotencyKey(
        "POST",
        "/api/ai",
        { q: "test" },
        { orgId: "org_1" }
      );
      const key2 = generateIdempotencyKey(
        "POST",
        "/api/ai",
        { q: "test" },
        { orgId: "org_2" }
      );

      expect(key1).not.toBe(key2);
    });

    it("generates different keys with different userId", () => {
      const key1 = generateIdempotencyKey(
        "POST",
        "/api/ai",
        { q: "test" },
        { userId: "user_1" }
      );
      const key2 = generateIdempotencyKey(
        "POST",
        "/api/ai",
        { q: "test" },
        { userId: "user_2" }
      );

      expect(key1).not.toBe(key2);
    });

    it("normalizes path by removing leading slash", () => {
      const key1 = generateIdempotencyKey("POST", "/api/ai/ask-analyst", {
        q: "test",
      });
      const key2 = generateIdempotencyKey("POST", "api/ai/ask-analyst", {
        q: "test",
      });

      expect(key1).toBe(key2);
    });

    it("normalizes path by removing query string", () => {
      const key1 = generateIdempotencyKey("POST", "/api/ai?foo=bar", {
        q: "test",
      });
      const key2 = generateIdempotencyKey("POST", "/api/ai", { q: "test" });

      expect(key1).toBe(key2);
    });
  });
});

describe("Idempotency Hash Consistency", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsRedisAvailable.mockReturnValue(true);
    mockGetIdempotencyTtl.mockReturnValue(1800);
  });

  it("generates same hash regardless of object key order", async () => {
    const keys: string[] = [];
    mockRedisGet.mockImplementation(async (key: string) => {
      keys.push(key);
      return { data: null, cached: false, latencyMs: 1 };
    });
    mockRedisSet.mockResolvedValue({ success: true, latencyMs: 1 });

    const handler = jest.fn().mockResolvedValue({ result: "ok" });

    await executeWithIdempotency(
      "POST",
      "/api/test",
      { a: 1, b: 2, c: 3 },
      handler
    );

    await executeWithIdempotency(
      "POST",
      "/api/test",
      { c: 3, a: 1, b: 2 },
      handler
    );

    expect(keys[0]).toBe(keys[1]);
  });

  it("generates different hash for nested object differences", async () => {
    const keys: string[] = [];
    mockRedisGet.mockImplementation(async (key: string) => {
      keys.push(key);
      return { data: null, cached: false, latencyMs: 1 };
    });
    mockRedisSet.mockResolvedValue({ success: true, latencyMs: 1 });

    const handler = jest.fn().mockResolvedValue({ result: "ok" });

    await executeWithIdempotency(
      "POST",
      "/api/test",
      { nested: { value: 1 } },
      handler
    );

    await executeWithIdempotency(
      "POST",
      "/api/test",
      { nested: { value: 2 } },
      handler
    );

    expect(keys[0]).not.toBe(keys[1]);
  });
});
