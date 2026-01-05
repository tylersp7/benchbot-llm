/**
 * Integration Tests for Dashboard Enhancements
 * Tests Goal Progress, Smart Alerts, and Cohort Benchmarking API endpoints
 *
 * @see lib/server/goal-progress.ts
 * @see lib/server/smart-alerts.ts
 * @see lib/server/cohort-benchmarking.ts
 */

import { createMocks } from "node-mocks-http";
import type { NextApiRequest, NextApiResponse } from "next";

// Mock auth module - this is used by all API handlers
jest.mock("@/lib/server/auth", () => ({
  authenticateApiRequest: jest.fn(async () => ({
    userId: "test-user-id",
    orgId: "test-org-id",
    orgRole: "ADMIN",
    isOrgAdmin: true,
  })),
  requireRole: jest.fn(async () => ({
    userId: "test-user-id",
    orgId: "test-org-id",
    orgRole: "ADMIN",
    isOrgAdmin: true,
  })),
}));

// Mock PostgreSQL database client with comprehensive query handling
jest.mock("@/lib/server/db", () => ({
  withPgClient: jest.fn(
    async (callback: (client: unknown) => Promise<unknown>) => {
      const mockClient = {
        query: jest.fn((sql: string) => {
          // Goal Progress API queries
          if (sql.includes("user_onboarding_answers")) {
            return {
              rows: [
                {
                  goals: ["leads", "revenue"],
                  primary_goal: "leads",
                },
              ],
            };
          }
          if (sql.includes("goal_targets")) {
            return {
              rows: [
                { goal: "leads", target_value: 100 },
                { goal: "revenue", target_value: 10000 },
              ],
            };
          }
          if (sql.includes("normalized_metrics_unified")) {
            return {
              rows: [
                {
                  spend: 1000,
                  impressions: 50000,
                  clicks: 2500,
                  conversions: 100,
                  revenue: 5000,
                },
              ],
            };
          }

          // Smart Alerts API queries
          if (
            sql.includes("onboarding_profiles") ||
            sql.includes("onboarding_answers")
          ) {
            return {
              rows: [
                {
                  industry: "ecommerce",
                  goals: ["leads", "revenue"],
                  primary_goal: "leads",
                },
              ],
            };
          }
          if (sql.includes("dashboard_configs")) {
            return {
              rows: [
                {
                  industry: "ecommerce",
                  mode: "essentials",
                },
              ],
            };
          }

          // Cohort Benchmarks API queries
          if (
            sql.includes("daily_metrics") ||
            sql.includes("unified_metrics")
          ) {
            return {
              rows: [
                {
                  ctr: 2.5,
                  cpc: 0.45,
                  cpa: 12.5,
                  roas: 4.2,
                  cvr: 4.0,
                },
              ],
            };
          }

          // Default empty response
          return { rows: [] };
        }),
      };
      return callback(mockClient);
    }
  ),
}));

// Mock Clerk auth (backup)
jest.mock("@clerk/nextjs/server", () => ({
  getAuth: jest.fn(() => ({
    userId: "test-user-id",
    orgId: "test-org-id",
  })),
}));

describe("Dashboard Enhancements Integration Tests", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("Goal Progress API", () => {
    it("should return goal progress data for authenticated user", async () => {
      const goalProgressHandler = (
        await import("@/pages/api/dashboard/goal-progress")
      ).default;

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
        headers: {
          "content-type": "application/json",
        },
      });

      await goalProgressHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const response = JSON.parse(res._getData());
      expect(response.ok).toBe(true);
      expect(response.data).toHaveProperty("goals");
      expect(Array.isArray(response.data.goals)).toBe(true);
    });

    it("should reject non-GET requests", async () => {
      const goalProgressHandler = (
        await import("@/pages/api/dashboard/goal-progress")
      ).default;

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "POST",
      });

      await goalProgressHandler(req, res);

      expect(res._getStatusCode()).toBe(405);
    });
  });

  describe("Smart Alerts API", () => {
    it("should return alerts for authenticated user", async () => {
      const smartAlertsHandler = (
        await import("@/pages/api/dashboard/smart-alerts")
      ).default;

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
        headers: {
          "content-type": "application/json",
        },
      });

      await smartAlertsHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const response = JSON.parse(res._getData());
      expect(response.ok).toBe(true);
      expect(response.data).toHaveProperty("alerts");
      expect(response.data).toHaveProperty("summary");
      expect(Array.isArray(response.data.alerts)).toBe(true);
    });

    it("should reject non-GET requests", async () => {
      const smartAlertsHandler = (
        await import("@/pages/api/dashboard/smart-alerts")
      ).default;

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "DELETE",
      });

      await smartAlertsHandler(req, res);

      expect(res._getStatusCode()).toBe(405);
    });
  });

  describe("Cohort Benchmarks API", () => {
    it("should return benchmark data for authenticated user", async () => {
      const cohortBenchmarksHandler = (
        await import("@/pages/api/dashboard/cohort-benchmarks")
      ).default;

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
        headers: {
          "content-type": "application/json",
        },
      });

      await cohortBenchmarksHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const response = JSON.parse(res._getData());
      expect(response.ok).toBe(true);
      expect(response.data).toHaveProperty("industry");
      expect(response.data).toHaveProperty("metrics");
      expect(response.data).toHaveProperty("overallPerformance");
    });

    it("should return industry from onboarding data", async () => {
      // Override the db mock for this test to return specific industry
      const { withPgClient } = await import("@/lib/server/db");
      (withPgClient as jest.Mock)
        .mockImplementationOnce(async callback => {
          const mockClient = {
            query: jest.fn(() => ({
              rows: [{ industry: "saas" }],
            })),
          };
          return callback(mockClient);
        })
        .mockImplementationOnce(async callback => {
          const mockClient = {
            query: jest.fn(() => ({
              rows: [
                {
                  spend: 1000,
                  impressions: 50000,
                  clicks: 2500,
                  conversions: 100,
                  revenue: 5000,
                },
              ],
            })),
          };
          return callback(mockClient);
        });

      const cohortBenchmarksHandler = (
        await import("@/pages/api/dashboard/cohort-benchmarks")
      ).default;

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
      });

      await cohortBenchmarksHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const response = JSON.parse(res._getData());
      expect(response.ok).toBe(true);
      // 'saas' maps to 'saas' category in mapIndustryToCategory
      expect(response.data.industry).toBe("saas");
    });

    it("should reject non-GET requests", async () => {
      const cohortBenchmarksHandler = (
        await import("@/pages/api/dashboard/cohort-benchmarks")
      ).default;

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "PUT",
      });

      await cohortBenchmarksHandler(req, res);

      expect(res._getStatusCode()).toBe(405);
    });
  });

  describe("Cross-Feature Integration", () => {
    it("should handle auth failure gracefully", async () => {
      // Mock auth to throw an error
      const { authenticateApiRequest } = await import("@/lib/server/auth");
      (authenticateApiRequest as jest.Mock).mockRejectedValueOnce({
        status: 401,
        message: "Unauthorized",
      });

      const goalProgressHandler = (
        await import("@/pages/api/dashboard/goal-progress")
      ).default;

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
      });

      await goalProgressHandler(req, res);

      // Should return 401 since auth error is properly handled
      // The handler detects auth errors by status code and returns appropriate HTTP status
      expect(res._getStatusCode()).toBe(401);
      const response = JSON.parse(res._getData());
      expect(response.ok).toBe(false);
      expect(response.error).toBeDefined();
    });
  });
});
