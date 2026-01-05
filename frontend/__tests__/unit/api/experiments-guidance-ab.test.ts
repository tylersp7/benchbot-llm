/**
 * Tests for Guidance A/B Experiment Results API
 *
 * Tests the /api/experiments/guidance-ab endpoint including:
 * - Authentication and authorization (ADMIN/OWNER only)
 * - Response structure validation
 * - Experiment not found handling
 * - Statistical summary calculation
 */

import { createMocks } from "node-mocks-http";
import type { NextApiRequest, NextApiResponse } from "next";

// Mock ab-testing module
const mockFetchExperiments = jest.fn();
const mockFetchObservations = jest.fn();
const mockCalculateResults = jest.fn();

jest.mock("@/lib/server/ab-testing", () => ({
  fetchExperiments: (...args: unknown[]) => mockFetchExperiments(...args),
  fetchObservations: (...args: unknown[]) => mockFetchObservations(...args),
  calculateExperimentResults: (...args: unknown[]) =>
    mockCalculateResults(...args),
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

jest.mock("@/lib/guidance-experiment", () => ({
  GUIDANCE_EXPERIMENT_KEY: "zero-lead-guidance-v1",
}));

import { authenticateApiRequest } from "@/lib/server/auth";
import { requireAccess } from "@/lib/server/authz";

describe("Guidance A/B Experiment API", () => {
  beforeEach(() => {
    jest.clearAllMocks();

    // Default mock: experiment exists with some data
    mockFetchExperiments.mockResolvedValue([
      {
        id: "zero-lead-guidance-v1",
        name: "Zero Lead Guidance Messaging",
        status: "running",
        startDate: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(), // 7 days ago
      },
    ]);

    mockFetchObservations.mockResolvedValue([
      { variant: "control", visitors: 50, conversions: 10, date: "2025-12-29" },
      { variant: "control", visitors: 45, conversions: 8, date: "2025-12-30" },
      { variant: "variant", visitors: 48, conversions: 15, date: "2025-12-29" },
      { variant: "variant", visitors: 52, conversions: 18, date: "2025-12-30" },
    ]);

    mockCalculateResults.mockResolvedValue({
      controlConversionRate: 0.189,
      variantConversionRate: 0.33,
      relativeLift: 74.6,
      statistics: {
        pValue: 0.023,
        confidenceInterval: [0.05, 0.25],
        isSignificant: true,
        recommendedAction: "Variant is winning. Consider rolling out.",
      },
    });
  });

  describe("HTTP Method Enforcement", () => {
    it("should reject POST requests", async () => {
      const handler = (await import("@/pages/api/experiments/guidance-ab"))
        .default;
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "POST",
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(405);
      expect(res._getHeaders().allow).toBe("GET");
    });

    it("should reject PUT requests", async () => {
      const handler = (await import("@/pages/api/experiments/guidance-ab"))
        .default;
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "PUT",
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(405);
    });

    it("should reject DELETE requests", async () => {
      const handler = (await import("@/pages/api/experiments/guidance-ab"))
        .default;
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "DELETE",
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(405);
    });
  });

  describe("Authentication & Authorization", () => {
    it("should require authentication", async () => {
      (authenticateApiRequest as jest.Mock).mockRejectedValueOnce({
        status: 401,
        message: "Unauthorized",
      });

      const handler = (await import("@/pages/api/experiments/guidance-ab"))
        .default;
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(401);
      expect(JSON.parse(res._getData())).toEqual({ error: "Unauthorized" });
    });

    it("should require ADMIN or OWNER role", async () => {
      const handler = (await import("@/pages/api/experiments/guidance-ab"))
        .default;
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
      });

      await handler(req, res);

      expect(authenticateApiRequest).toHaveBeenCalledWith(req, [
        "ADMIN",
        "OWNER",
      ]);
    });

    it("should check experiments read access", async () => {
      const handler = (await import("@/pages/api/experiments/guidance-ab"))
        .default;
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
      });

      await handler(req, res);

      expect(requireAccess).toHaveBeenCalledWith(
        mockAuthResponse,
        "experiments",
        "read",
        { fallbackRoles: ["ADMIN", "OWNER"] }
      );
    });

    it("should reject forbidden access", async () => {
      (requireAccess as jest.Mock).mockRejectedValueOnce({
        status: 403,
        message: "Forbidden",
      });

      const handler = (await import("@/pages/api/experiments/guidance-ab"))
        .default;
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(403);
    });
  });

  describe("Response Structure", () => {
    it("should return complete response structure", async () => {
      const handler = (await import("@/pages/api/experiments/guidance-ab"))
        .default;
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const response = JSON.parse(res._getData());

      // Verify top-level structure
      expect(response).toHaveProperty("experiment");
      expect(response).toHaveProperty("results");
      expect(response).toHaveProperty("observations");
      expect(response).toHaveProperty("summary");

      // Verify summary structure
      expect(response.summary).toHaveProperty("totalObservations");
      expect(response.summary).toHaveProperty("controlObservations");
      expect(response.summary).toHaveProperty("variantObservations");
      expect(response.summary).toHaveProperty("daysRunning");
      expect(response.summary).toHaveProperty("isSignificant");
      expect(response.summary).toHaveProperty("recommendedAction");
    });

    it("should include experiment details", async () => {
      const handler = (await import("@/pages/api/experiments/guidance-ab"))
        .default;
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
      });

      await handler(req, res);

      const response = JSON.parse(res._getData());
      expect(response.experiment).not.toBeNull();
      expect(response.experiment.id).toBe("zero-lead-guidance-v1");
      expect(response.experiment.name).toBe("Zero Lead Guidance Messaging");
    });

    it("should include statistical results", async () => {
      const handler = (await import("@/pages/api/experiments/guidance-ab"))
        .default;
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
      });

      await handler(req, res);

      const response = JSON.parse(res._getData());
      expect(response.results).not.toBeNull();
      expect(response.results.controlConversionRate).toBeDefined();
      expect(response.results.variantConversionRate).toBeDefined();
      expect(response.results.statistics.pValue).toBeDefined();
    });
  });

  describe("Summary Calculation", () => {
    it("should calculate total observations correctly", async () => {
      const handler = (await import("@/pages/api/experiments/guidance-ab"))
        .default;
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
      });

      await handler(req, res);

      const response = JSON.parse(res._getData());
      expect(response.summary.totalObservations).toBe(4); // 4 observation records
    });

    it("should sum control visitors correctly", async () => {
      const handler = (await import("@/pages/api/experiments/guidance-ab"))
        .default;
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
      });

      await handler(req, res);

      const response = JSON.parse(res._getData());
      expect(response.summary.controlObservations).toBe(95); // 50 + 45
    });

    it("should sum variant visitors correctly", async () => {
      const handler = (await import("@/pages/api/experiments/guidance-ab"))
        .default;
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
      });

      await handler(req, res);

      const response = JSON.parse(res._getData());
      expect(response.summary.variantObservations).toBe(100); // 48 + 52
    });

    it("should calculate days running", async () => {
      const handler = (await import("@/pages/api/experiments/guidance-ab"))
        .default;
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
      });

      await handler(req, res);

      const response = JSON.parse(res._getData());
      expect(response.summary.daysRunning).toBeGreaterThanOrEqual(7);
    });

    it("should reflect significance from results", async () => {
      const handler = (await import("@/pages/api/experiments/guidance-ab"))
        .default;
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
      });

      await handler(req, res);

      const response = JSON.parse(res._getData());
      expect(response.summary.isSignificant).toBe(true);
      expect(response.summary.recommendedAction).toContain("winning");
    });
  });

  describe("Experiment Not Found", () => {
    it("should return empty response when experiment not found", async () => {
      mockFetchExperiments.mockResolvedValue([]); // No experiments

      const handler = (await import("@/pages/api/experiments/guidance-ab"))
        .default;
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const response = JSON.parse(res._getData());

      expect(response.experiment).toBeNull();
      expect(response.results).toBeNull();
      expect(response.observations).toHaveLength(0);
      expect(response.summary.totalObservations).toBe(0);
      expect(response.summary.recommendedAction).toContain("not found");
    });

    it("should find experiment by name", async () => {
      mockFetchExperiments.mockResolvedValue([
        {
          id: "different-id",
          name: "Zero Lead Guidance Messaging",
          status: "running",
          startDate: new Date().toISOString(),
        },
      ]);

      const handler = (await import("@/pages/api/experiments/guidance-ab"))
        .default;
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const response = JSON.parse(res._getData());
      expect(response.experiment).not.toBeNull();
    });

    it("should find experiment by ID", async () => {
      mockFetchExperiments.mockResolvedValue([
        {
          id: "zero-lead-guidance-v1",
          name: "Different Name",
          status: "running",
          startDate: new Date().toISOString(),
        },
      ]);

      const handler = (await import("@/pages/api/experiments/guidance-ab"))
        .default;
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const response = JSON.parse(res._getData());
      expect(response.experiment).not.toBeNull();
    });
  });

  describe("Error Handling", () => {
    it("should handle fetchExperiments errors gracefully", async () => {
      mockFetchExperiments.mockRejectedValue(new Error("Database error"));

      const handler = (await import("@/pages/api/experiments/guidance-ab"))
        .default;
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(500);
      expect(JSON.parse(res._getData())).toEqual({
        error: "Failed to fetch experiment results",
      });
    });

    it("should handle fetchObservations errors gracefully", async () => {
      mockFetchObservations.mockRejectedValue(new Error("Query failed"));

      const handler = (await import("@/pages/api/experiments/guidance-ab"))
        .default;
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(500);
    });

    it("should handle calculateResults errors gracefully", async () => {
      mockCalculateResults.mockRejectedValue(new Error("Calculation error"));

      const handler = (await import("@/pages/api/experiments/guidance-ab"))
        .default;
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(500);
    });
  });

  describe("Data Fetching", () => {
    it("should fetch experiments for correct org", async () => {
      const handler = (await import("@/pages/api/experiments/guidance-ab"))
        .default;
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
      });

      await handler(req, res);

      expect(mockFetchExperiments).toHaveBeenCalledWith("org_test", {
        status: undefined,
        limit: 50,
      });
    });

    it("should fetch observations and results in parallel", async () => {
      const handler = (await import("@/pages/api/experiments/guidance-ab"))
        .default;
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
      });

      await handler(req, res);

      // Both should be called with correct experiment ID
      expect(mockFetchObservations).toHaveBeenCalledWith(
        "org_test",
        "zero-lead-guidance-v1"
      );
      expect(mockCalculateResults).toHaveBeenCalledWith(
        "org_test",
        "zero-lead-guidance-v1"
      );
    });
  });
});
