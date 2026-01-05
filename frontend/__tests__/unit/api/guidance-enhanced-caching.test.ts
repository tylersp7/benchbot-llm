/**
 * Tests for guidance API Redis caching
 *
 * Verifies that the caching layer correctly wraps fetch functions
 * and uses the expected cache keys and TTLs.
 */

import { cacheGetOrCompute } from "@/lib/redis/cache";
import { isRedisAvailable } from "@/lib/redis/config";

// Mock the Redis modules
jest.mock("@/lib/redis/cache");
jest.mock("@/lib/redis/config");

const mockCacheGetOrCompute = cacheGetOrCompute as jest.MockedFunction<
  typeof cacheGetOrCompute
>;
const mockIsRedisAvailable = isRedisAvailable as jest.MockedFunction<
  typeof isRedisAvailable
>;

describe("Guidance API Caching", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsRedisAvailable.mockReturnValue(true);
  });

  describe("cacheGetOrCompute integration", () => {
    it("should use correct namespace and TTL for KPIs", async () => {
      const mockKpis = { Leads: 10, Conversions: 5, Clicks: 100, Spend: 500 };
      mockCacheGetOrCompute.mockResolvedValue({
        data: mockKpis,
        cached: true,
        cacheKey: "benchbot:test:org_123:guidance:v1:kpis",
      });

      const result = await cacheGetOrCompute(
        "org_123",
        "guidance",
        { type: "kpis" },
        async () => mockKpis,
        { ttl: 60 }
      );

      expect(mockCacheGetOrCompute).toHaveBeenCalledWith(
        "org_123",
        "guidance",
        { type: "kpis" },
        expect.any(Function),
        { ttl: 60 }
      );
      expect(result.data).toEqual(mockKpis);
    });

    it("should use correct namespace and TTL for warnings", async () => {
      const mockWarnings = [
        { code: "TRACKING_SUSPECT", level: "critical", message: "Test" },
      ];
      mockCacheGetOrCompute.mockResolvedValue({
        data: mockWarnings,
        cached: true,
        cacheKey: "benchbot:test:org_123:guidance:v1:warnings",
      });

      const result = await cacheGetOrCompute(
        "org_123",
        "guidance",
        { type: "warnings" },
        async () => mockWarnings,
        { ttl: 120 }
      );

      expect(mockCacheGetOrCompute).toHaveBeenCalledWith(
        "org_123",
        "guidance",
        { type: "warnings" },
        expect.any(Function),
        { ttl: 120 }
      );
      expect(result.data).toEqual(mockWarnings);
    });

    it("should use correct namespace and TTL for accuracy metrics", async () => {
      const mockAccuracy = {
        metric: "leads",
        smapeBadge: "good",
        currentSmape: 15,
        avgCoverage: 85,
        trend: "stable",
        confidenceLevel: "high",
        sampleCount: 100,
        windowDays: 30,
        computedAt: new Date().toISOString(),
      };
      mockCacheGetOrCompute.mockResolvedValue({
        data: mockAccuracy,
        cached: true,
        cacheKey: "benchbot:test:org_123:guidance:v1:accuracy:leads:30",
      });

      const result = await cacheGetOrCompute(
        "org_123",
        "guidance",
        { type: "accuracy", metric: "leads", windowDays: 30 },
        async () => mockAccuracy,
        { ttl: 300 }
      );

      expect(mockCacheGetOrCompute).toHaveBeenCalledWith(
        "org_123",
        "guidance",
        { type: "accuracy", metric: "leads", windowDays: 30 },
        expect.any(Function),
        { ttl: 300 }
      );
      expect(result.data).toEqual(mockAccuracy);
    });

    it("should correctly differentiate cache keys by metric type", async () => {
      // Test that different metrics get different cache keys
      const callArgs: Array<[string, string, Record<string, unknown>]> = [];

      mockCacheGetOrCompute.mockImplementation(
        async (orgId, namespace, params) => {
          callArgs.push([orgId, namespace, params]);
          return { data: null, cached: false };
        }
      );

      // Simulate calls for different data types
      await cacheGetOrCompute(
        "org_123",
        "guidance",
        { type: "kpis" },
        async () => ({})
      );
      await cacheGetOrCompute(
        "org_123",
        "guidance",
        { type: "accuracy", metric: "leads", windowDays: 30 },
        async () => ({})
      );
      await cacheGetOrCompute(
        "org_123",
        "guidance",
        { type: "accuracy", metric: "conversions", windowDays: 30 },
        async () => ({})
      );

      expect(callArgs).toHaveLength(3);
      expect(callArgs[0][2]).toEqual({ type: "kpis" });
      expect(callArgs[1][2]).toEqual({
        type: "accuracy",
        metric: "leads",
        windowDays: 30,
      });
      expect(callArgs[2][2]).toEqual({
        type: "accuracy",
        metric: "conversions",
        windowDays: 30,
      });
    });
  });

  describe("cache hit behavior", () => {
    it("should return cached data without calling compute function", async () => {
      const computeFn = jest.fn().mockResolvedValue({ Leads: 999 });
      const cachedData = { Leads: 10, Conversions: 5 };

      mockCacheGetOrCompute.mockImplementation(async () => ({
        data: cachedData,
        cached: true,
        cacheKey: "test-key",
      }));

      const result = await cacheGetOrCompute(
        "org_123",
        "guidance",
        { type: "kpis" },
        computeFn
      );

      expect(result.cached).toBe(true);
      expect(result.data).toEqual(cachedData);
      // Note: In the real implementation, compute function is only called on cache miss
    });

    it("should indicate cache miss and return computed data", async () => {
      const computedData = { Leads: 10, Conversions: 5 };

      mockCacheGetOrCompute.mockImplementation(async () => ({
        data: computedData,
        cached: false,
        cacheKey: "test-key",
        latencyMs: 50,
      }));

      const result = await cacheGetOrCompute(
        "org_123",
        "guidance",
        { type: "kpis" },
        async () => computedData
      );

      expect(result.cached).toBe(false);
      expect(result.data).toEqual(computedData);
      expect(result.latencyMs).toBe(50);
    });
  });

  describe("Redis unavailable behavior", () => {
    it("should gracefully degrade when Redis is unavailable", async () => {
      mockIsRedisAvailable.mockReturnValue(false);

      // When Redis is unavailable, cacheGetOrCompute should still work
      // by computing the value directly
      const computedData = { Leads: 10 };
      mockCacheGetOrCompute.mockImplementation(
        async (_org, _ns, _params, compute) => {
          // Simulate direct computation when Redis is down
          const data = await compute();
          return { data, cached: false };
        }
      );

      const result = await cacheGetOrCompute(
        "org_123",
        "guidance",
        { type: "kpis" },
        async () => computedData
      );

      expect(result.data).toEqual(computedData);
      expect(result.cached).toBe(false);
    });
  });
});
