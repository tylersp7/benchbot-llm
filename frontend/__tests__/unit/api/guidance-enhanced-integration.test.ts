/**
 * Integration Tests for Enhanced Guidance API
 *
 * Tests the complete flow from request to response including:
 * - Authentication and authorization
 * - Response format validation
 * - Query parameter handling
 *
 * Note: Tests that require different mock data per test are in separate files
 * to avoid Jest module caching issues.
 */

import { createMocks } from "node-mocks-http";
import type { NextApiRequest, NextApiResponse } from "next";

// Mock database client with default "ready" data
const mockQuery = jest.fn().mockImplementation((sql: string) => {
  if (sql.includes("normalized_metrics_unified")) {
    return Promise.resolve({
      rows: [{ leads: 10, conversions: 5, clicks: 200, spend: 500 }],
    });
  }
  if (sql.includes("reliability_warnings")) {
    return Promise.resolve({ rows: [] });
  }
  if (sql.includes("forecast_accuracy_samples")) {
    return Promise.resolve({
      rows: [{ avg_smape: 15, avg_coverage: 85, sample_count: 50 }],
    });
  }
  if (sql.includes("WITH recent AS")) {
    return Promise.resolve({
      rows: [{ recent_smape: 14, older_smape: 16, smape_change: -12.5 }],
    });
  }
  return Promise.resolve({ rows: [] });
});

jest.mock("@/lib/server/db", () => ({
  withPgClient: jest.fn(callback =>
    callback({
      query: mockQuery,
    })
  ),
}));

// Mock authentication
const mockAuthResponse = {
  userId: "user_123",
  orgId: "org_test",
  role: "ADMIN" as const,
};

jest.mock("@/lib/server/auth", () => ({
  authenticateApiRequest: jest.fn().mockResolvedValue(mockAuthResponse),
}));

jest.mock("@/lib/server/authz", () => ({
  requireAccess: jest.fn().mockResolvedValue(undefined),
}));

jest.mock("@/lib/server/ab-testing", () => ({
  addObservation: jest.fn().mockResolvedValue(undefined),
}));

jest.mock("@/lib/guidance-experiment", () => ({
  assignGuidanceVariant: jest.fn().mockReturnValue("control"),
  isExperimentActive: jest.fn().mockReturnValue(true),
  GUIDANCE_EXPERIMENT_KEY: "zero-lead-guidance-v1",
}));

import { authenticateApiRequest } from "@/lib/server/auth";
import { requireAccess } from "@/lib/server/authz";
import { assignGuidanceVariant } from "@/lib/guidance-experiment";

describe("Enhanced Guidance API Integration", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("Authentication Flow", () => {
    it("should require authentication", async () => {
      (authenticateApiRequest as jest.Mock).mockRejectedValueOnce({
        status: 401,
        message: "Unauthorized",
      });

      const handler = (await import("@/pages/api/guidance/enhanced")).default;
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(401);
      expect(JSON.parse(res._getData())).toEqual({ error: "Unauthorized" });
    });

    it("should require proper authorization", async () => {
      (requireAccess as jest.Mock).mockRejectedValueOnce({
        status: 403,
        message: "Forbidden",
      });

      const handler = (await import("@/pages/api/guidance/enhanced")).default;
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(403);
    });

    it("should allow authenticated users with proper roles", async () => {
      const handler = (await import("@/pages/api/guidance/enhanced")).default;
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
        query: { metric: "leads" },
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(200);
      expect(authenticateApiRequest).toHaveBeenCalledWith(req, [
        "VIEWER",
        "ANALYST",
        "ADMIN",
        "OWNER",
      ]);
    });
  });

  describe("Response Structure", () => {
    it("should return complete response structure", async () => {
      const handler = (await import("@/pages/api/guidance/enhanced")).default;
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
        query: { metric: "leads" },
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const response = JSON.parse(res._getData());

      // Verify top-level structure
      expect(response).toHaveProperty("guidance");
      expect(response).toHaveProperty("actions");
      expect(response).toHaveProperty("accuracyContext");
      expect(response).toHaveProperty("experimentVariant");
      expect(response).toHaveProperty("metadata");

      // Verify metadata structure
      expect(response.metadata).toHaveProperty("generatedAt");
      expect(response.metadata).toHaveProperty("confidenceAdjusted");
      expect(response.metadata).toHaveProperty("metric");
      expect(response.metadata).toHaveProperty("windowDays");
      expect(response.metadata).toHaveProperty("experimentActive");
    });

    it("should include experiment variant in response", async () => {
      (assignGuidanceVariant as jest.Mock).mockReturnValue("actionable");

      const handler = (await import("@/pages/api/guidance/enhanced")).default;
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
      });

      await handler(req, res);

      const response = JSON.parse(res._getData());
      expect(response.experimentVariant).toBe("actionable");
    });
  });

  describe("Query Parameters", () => {
    it("should use default metric when not specified", async () => {
      const handler = (await import("@/pages/api/guidance/enhanced")).default;
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
        query: {},
      });

      await handler(req, res);

      const response = JSON.parse(res._getData());
      expect(response.metadata.metric).toBe("leads");
    });

    it("should accept valid metrics", async () => {
      const handler = (await import("@/pages/api/guidance/enhanced")).default;

      for (const metric of ["leads", "conversions", "revenue"]) {
        const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
          method: "GET",
          query: { metric },
        });

        await handler(req, res);

        const response = JSON.parse(res._getData());
        expect(response.metadata.metric).toBe(metric);
      }
    });

    it("should fall back to leads for invalid metric", async () => {
      const handler = (await import("@/pages/api/guidance/enhanced")).default;
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
        query: { metric: "invalid_metric" },
      });

      await handler(req, res);

      const response = JSON.parse(res._getData());
      expect(response.metadata.metric).toBe("leads");
    });

    it("should apply windowDays bounds", async () => {
      const handler = (await import("@/pages/api/guidance/enhanced")).default;

      // Test minimum bound
      const { req: req1, res: res1 } = createMocks<
        NextApiRequest,
        NextApiResponse
      >({
        method: "GET",
        query: { windowDays: "1" },
      });
      await handler(req1, res1);
      const response1 = JSON.parse(res1._getData());
      expect(response1.metadata.windowDays).toBeGreaterThanOrEqual(7);

      // Test maximum bound
      const { req: req2, res: res2 } = createMocks<
        NextApiRequest,
        NextApiResponse
      >({
        method: "GET",
        query: { windowDays: "9999" },
      });
      await handler(req2, res2);
      const response2 = JSON.parse(res2._getData());
      expect(response2.metadata.windowDays).toBeLessThanOrEqual(365);
    });
  });

  describe("A/B Testing Integration", () => {
    it("should not record observation when experiment is inactive", async () => {
      const { isExperimentActive } = await import("@/lib/guidance-experiment");
      (isExperimentActive as jest.Mock).mockReturnValue(false);

      const { addObservation } = await import("@/lib/server/ab-testing");

      const handler = (await import("@/pages/api/guidance/enhanced")).default;
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
      });

      await handler(req, res);

      expect(addObservation).not.toHaveBeenCalled();
    });

    it("should assign deterministic variant based on org ID", async () => {
      const handler = (await import("@/pages/api/guidance/enhanced")).default;
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
      });

      await handler(req, res);

      expect(assignGuidanceVariant).toHaveBeenCalledWith("org_test");
    });
  });

  describe("Data Fetching", () => {
    it("should fetch KPIs, warnings, and accuracy in parallel", async () => {
      const handler = (await import("@/pages/api/guidance/enhanced")).default;
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
        query: { includeAccuracy: "true" },
      });

      await handler(req, res);

      // Verify all three data sources were queried
      const queryCalls = mockQuery.mock.calls.map(([sql]: [string]) => sql);

      expect(
        queryCalls.some((sql: string) =>
          sql.includes("normalized_metrics_unified")
        )
      ).toBe(true);
      expect(
        queryCalls.some((sql: string) => sql.includes("reliability_warnings"))
      ).toBe(true);
      expect(
        queryCalls.some((sql: string) =>
          sql.includes("forecast_accuracy_samples")
        )
      ).toBe(true);
    });

    it("should handle database errors gracefully", async () => {
      mockQuery.mockRejectedValueOnce(new Error("Database connection failed"));

      const handler = (await import("@/pages/api/guidance/enhanced")).default;
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(500);
      expect(JSON.parse(res._getData())).toEqual({
        error: "Failed to generate guidance",
      });
    });
  });

  describe("Guidance Generation", () => {
    it("should return null guidance when data is ready", async () => {
      // Default mock setup returns sufficient data (leads: 10, conversions: 5, etc.)
      const handler = (await import("@/pages/api/guidance/enhanced")).default;
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
      });

      await handler(req, res);

      const response = JSON.parse(res._getData());
      expect(response.guidance).toBeNull();
      expect(response.actions).toHaveLength(0);
    });
  });
});
