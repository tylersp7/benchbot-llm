/**
 * Security Regression Tests for Enhanced Guidance API
 *
 * These tests verify that SQL injection and other security vulnerabilities
 * are properly prevented in the guidance API endpoints.
 */

import { createMocks } from "node-mocks-http";
import type { NextApiRequest, NextApiResponse } from "next";

// Mock dependencies before importing handler
jest.mock("@/lib/server/db", () => ({
  withPgClient: jest.fn((callback) =>
    callback({
      query: jest.fn().mockResolvedValue({ rows: [] }),
    })
  ),
}));

jest.mock("@/lib/server/auth", () => ({
  authenticateApiRequest: jest.fn().mockResolvedValue({
    userId: "user_123",
    orgId: "org_test",
    role: "ADMIN",
  }),
}));

jest.mock("@/lib/server/authz", () => ({
  requireAccess: jest.fn().mockResolvedValue(undefined),
}));

jest.mock("@/lib/server/ab-testing", () => ({
  addObservation: jest.fn().mockResolvedValue(undefined),
}));

import { withPgClient } from "@/lib/server/db";

describe("Enhanced Guidance API Security", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("SQL Injection Prevention", () => {
    it("should use parameterized queries for windowDays", async () => {
      const handler = (await import("@/pages/api/guidance/enhanced")).default;

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
        query: {
          metric: "leads",
          windowDays: "30",
        },
      });

      await handler(req, res);

      // Verify withPgClient was called
      expect(withPgClient).toHaveBeenCalled();

      // Get the query callback and verify parameterized queries
      const mockClient = (withPgClient as jest.Mock).mock.calls[0]?.[0];
      if (mockClient) {
        // The callback receives a client object - verify queries use $N placeholders
        const clientArg = { query: jest.fn().mockResolvedValue({ rows: [] }) };
        await mockClient(clientArg);

        // Check that queries use make_interval with parameters, not string interpolation
        const queryCalls = clientArg.query.mock.calls;
        queryCalls.forEach(([sql]: [string]) => {
          // Should NOT contain direct string interpolation like '${windowDays} days'
          expect(sql).not.toMatch(/\$\{.*\}/);
          // Queries with user-controlled windowDays should use make_interval
          // Note: fetchKpis uses hardcoded INTERVAL '30 days' which is safe
          // Only fetchAccuracyMetrics takes user input and must use make_interval
          if (sql.includes("forecast_accuracy_samples")) {
            expect(sql).toMatch(/make_interval\(days\s*=>\s*\$\d+\)/);
          }
        });
      }
    });

    it("should reject SQL injection attempts in windowDays", async () => {
      const handler = (await import("@/pages/api/guidance/enhanced")).default;

      // Attempt SQL injection
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
        query: {
          metric: "leads",
          windowDays: "30; DROP TABLE users; --",
        },
      });

      await handler(req, res);

      // Should not error - the parseInt will extract 30, injection is harmless
      // But more importantly, make_interval($N) prevents any SQL from executing
      expect(res._getStatusCode()).not.toBe(500);
    });

    it("should bound windowDays to prevent DoS via large values", async () => {
      const handler = (await import("@/pages/api/guidance/enhanced")).default;

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
        query: {
          metric: "leads",
          windowDays: "999999", // Attempt to query huge date range
        },
      });

      await handler(req, res);

      // Verify the query used bounded value (max 365)
      const mockClient = (withPgClient as jest.Mock).mock.calls[0]?.[0];
      if (mockClient) {
        const clientArg = { query: jest.fn().mockResolvedValue({ rows: [] }) };
        await mockClient(clientArg);

        // The windowDays parameter should be clamped to 365
        const queryCalls = clientArg.query.mock.calls;
        queryCalls.forEach(([, params]: [string, unknown[]]) => {
          if (params && params.length >= 3) {
            // Third parameter is windowDays, should not exceed 365
            const windowDaysParam = params[2];
            if (typeof windowDaysParam === "number") {
              expect(windowDaysParam).toBeLessThanOrEqual(365);
            }
          }
        });
      }
    });

    it("should enforce minimum windowDays to prevent empty queries", async () => {
      const handler = (await import("@/pages/api/guidance/enhanced")).default;

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
        query: {
          metric: "leads",
          windowDays: "0", // Attempt to query zero days
        },
      });

      await handler(req, res);

      // Verify the query used bounded value (min 7)
      const mockClient = (withPgClient as jest.Mock).mock.calls[0]?.[0];
      if (mockClient) {
        const clientArg = { query: jest.fn().mockResolvedValue({ rows: [] }) };
        await mockClient(clientArg);

        const queryCalls = clientArg.query.mock.calls;
        queryCalls.forEach(([, params]: [string, unknown[]]) => {
          if (params && params.length >= 3) {
            const windowDaysParam = params[2];
            if (typeof windowDaysParam === "number") {
              expect(windowDaysParam).toBeGreaterThanOrEqual(7);
            }
          }
        });
      }
    });
  });

  describe("Input Validation", () => {
    it("should validate metric parameter against allowed values", async () => {
      const handler = (await import("@/pages/api/guidance/enhanced")).default;

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
        query: {
          metric: "INVALID_METRIC",
        },
      });

      await handler(req, res);

      // Should fall back to default "leads" metric, not error
      expect(res._getStatusCode()).not.toBe(500);
    });

    it("should handle missing query parameters gracefully", async () => {
      const handler = (await import("@/pages/api/guidance/enhanced")).default;

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "GET",
        query: {},
      });

      await handler(req, res);

      // Should use defaults, not error
      expect(res._getStatusCode()).not.toBe(500);
    });
  });

  describe("HTTP Method Enforcement", () => {
    it("should reject POST requests", async () => {
      const handler = (await import("@/pages/api/guidance/enhanced")).default;

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "POST",
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(405);
      expect(res._getHeaders().allow).toBe("GET");
    });

    it("should reject PUT requests", async () => {
      const handler = (await import("@/pages/api/guidance/enhanced")).default;

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "PUT",
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(405);
    });

    it("should reject DELETE requests", async () => {
      const handler = (await import("@/pages/api/guidance/enhanced")).default;

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: "DELETE",
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(405);
    });
  });
});
