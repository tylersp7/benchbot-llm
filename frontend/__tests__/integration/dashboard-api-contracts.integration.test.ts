/**
 * Dashboard API Contract Tests
 *
 * Tests API contracts (method validation, auth, response structure)
 * for geo-insights and predictive-insights endpoints.
 *
 * Business logic is tested in unit tests:
 * - lib/server/geo-signal-enrichment.ts -> __tests__/unit/lib/geo-signal-enrichment.test.ts
 * - lib/server/predictive-recommendations.ts -> __tests__/unit/lib/predictive-recommendations.test.ts
 */

import { createMocks } from "node-mocks-http";
import type { NextApiRequest, NextApiResponse } from "next";

// Mock auth module
jest.mock("@/lib/server/auth", () => ({
  authenticateApiRequest: jest.fn(),
}));

// Mock database client to prevent actual DB calls
jest.mock("@/lib/server/db", () => ({
  withPgClient: jest.fn(async callback => {
    const mockClient = {
      query: jest.fn(() => ({ rows: [] })),
    };
    return callback(mockClient);
  }),
}));

// Mock Redis cache - bypass caching but return correct structure
jest.mock("@/lib/redis", () => ({
  cacheGetOrCompute: jest.fn(
    async (
      _orgId: string,
      _category: string,
      _keyParts: Record<string, unknown>,
      computeFn: () => Promise<unknown>
    ) => ({
      cached: false,
      data: await computeFn(),
    })
  ),
}));

// Mock logger to prevent console noise
jest.mock("@/lib/logger", () => ({
  createLogger: () => ({
    setContext: jest.fn(),
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  }),
  toError: (e: unknown) => (e instanceof Error ? e : new Error(String(e))),
}));

describe("Dashboard API Contract Tests", () => {
  const mockAuth = require("@/lib/server/auth");

  beforeEach(() => {
    jest.clearAllMocks();
    // Default: authenticated user
    mockAuth.authenticateApiRequest.mockResolvedValue({
      userId: "test-user-id",
      orgId: "test-org-id",
      orgRole: "ADMIN",
    });
  });

  describe("Geo Insights API - /api/dashboard/geo-insights", () => {
    let handler: typeof import("@/pages/api/dashboard/geo-insights").default;

    beforeAll(async () => {
      handler = (await import("@/pages/api/dashboard/geo-insights")).default;
    });

    it("should reject non-GET requests with 405", async () => {
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "POST",
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(405);
      const response = JSON.parse(res._getData());
      expect(response.ok).toBe(false);
      expect(response.error).toBe("Method not allowed");
    });

    it("should reject PUT requests with 405", async () => {
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "PUT",
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(405);
    });

    it("should reject DELETE requests with 405", async () => {
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "DELETE",
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(405);
    });

    it("should return 401 when auth fails", async () => {
      mockAuth.authenticateApiRequest.mockRejectedValueOnce({
        status: 401,
        message: "Unauthorized",
      });

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(401);
      const response = JSON.parse(res._getData());
      expect(response.ok).toBe(false);
    });

    it("should return 200 with empty data when no geo metrics exist", async () => {
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const response = JSON.parse(res._getData());
      expect(response.ok).toBe(true);
      expect(response.data).toHaveProperty("regions");
      expect(response.data.regions).toEqual([]);
      expect(response.data).toHaveProperty("summary");
    });
  });

  describe("Predictive Insights API - /api/dashboard/predictive-insights", () => {
    let handler: typeof import("@/pages/api/dashboard/predictive-insights").default;

    beforeAll(async () => {
      handler = (await import("@/pages/api/dashboard/predictive-insights"))
        .default;
    });

    it("should reject non-GET requests with 405", async () => {
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "POST",
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(405);
      const response = JSON.parse(res._getData());
      expect(response.ok).toBe(false);
      expect(response.error).toBe("Method not allowed");
    });

    it("should reject PUT requests with 405", async () => {
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "PUT",
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(405);
    });

    it("should reject DELETE requests with 405", async () => {
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "DELETE",
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(405);
    });

    it("should return 401 when auth fails", async () => {
      mockAuth.authenticateApiRequest.mockRejectedValueOnce({
        status: 401,
        message: "Unauthorized",
      });

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(401);
      const response = JSON.parse(res._getData());
      expect(response.ok).toBe(false);
    });

    it("should return 200 with valid structure when no external data exists", async () => {
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const response = JSON.parse(res._getData());
      expect(response.ok).toBe(true);
      expect(response.data).toHaveProperty("recommendations");
      expect(Array.isArray(response.data.recommendations)).toBe(true);
      // Note: Seasonal patterns are still generated even without external signals
      expect(response.data).toHaveProperty("summary");
      expect(response.data).toHaveProperty("seasonal");
      expect(response.data._meta?.hasExternalSignals).toBe(false);
    });

    it("should accept limit query parameter", async () => {
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
        query: { limit: "3" },
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const response = JSON.parse(res._getData());
      expect(response.ok).toBe(true);
    });

    it("should accept industry query parameter", async () => {
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
        query: { industry: "ecommerce" },
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const response = JSON.parse(res._getData());
      expect(response.ok).toBe(true);
    });
  });

  describe("API Response Structure", () => {
    it("geo-insights response should have required fields", async () => {
      const handler = (await import("@/pages/api/dashboard/geo-insights"))
        .default;

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
      });

      await handler(req, res);

      const response = JSON.parse(res._getData());
      expect(response).toHaveProperty("ok");
      expect(typeof response.ok).toBe("boolean");

      if (response.ok) {
        expect(response.data).toHaveProperty("regions");
        expect(response.data).toHaveProperty("summary");
        expect(response.data).toHaveProperty("topInsights");
        expect(response.data.summary).toHaveProperty("regionsWithSignals");
        expect(response.data.summary).toHaveProperty("totalRegions");
        expect(response.data.summary).toHaveProperty("dominantTrend");
        expect(response.data.summary).toHaveProperty("keyInsight");
      }
    });

    it("predictive-insights response should have required fields", async () => {
      const handler = (
        await import("@/pages/api/dashboard/predictive-insights")
      ).default;

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
      });

      await handler(req, res);

      const response = JSON.parse(res._getData());
      expect(response).toHaveProperty("ok");
      expect(typeof response.ok).toBe("boolean");

      if (response.ok) {
        expect(response.data).toHaveProperty("recommendations");
        expect(response.data).toHaveProperty("summary");
        expect(response.data).toHaveProperty("seasonal");
        expect(response.data.summary).toHaveProperty("outlook");
        expect(response.data.summary).toHaveProperty("opportunityCount");
        expect(response.data.summary).toHaveProperty("riskCount");
        expect(response.data.summary).toHaveProperty("preparationCount");
      }
    });
  });
});
