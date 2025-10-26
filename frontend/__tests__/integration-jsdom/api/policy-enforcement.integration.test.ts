/**
 * Integration tests for policy-based authorization enforcement
 *
 * These tests verify that requireAccess() correctly enforces policies
 * across multiple API routes with different permission levels.
 */

import { createMocks } from "node-mocks-http";
import ingestHandler from "../../../pages/api/ingest/commit";
import jobsHandler from "../../../pages/api/jobs/recent";
import accuracyHandler from "../../../pages/api/forecast/accuracy";
import signalsHandler from "../../../pages/api/external/signals";

// Mock auth but allow authz to run normally
jest.mock("../../../lib/server/auth", () => ({
  authenticateApiRequest: jest.fn(),
  validateOrgScopedRequest: jest.fn(),
}));

// Mock database operations
jest.mock("../../../lib/ingest/orchestrator", () => ({
  ingestForecastReport: jest.fn(async () => ({ recordsProcessed: 100 })),
}));

jest.mock("../../../lib/db/job-ledger", () => ({
  listJobs: jest.fn(async () => []),
}));

jest.mock("../../../lib/ingest/accuracy", () => ({
  processForecastAccuracy: jest.fn(async () => ({ samplesProcessed: 10 })),
}));

jest.mock("../../../lib/external/signals-db", () => ({
  saveExternalSignals: jest.fn(async () => ({ success: true })),
}));

// Mock authz with real implementation but mock database
const mockQuery = jest.fn();
jest.mock("../../../lib/db/client", () => ({
  withPgClient: jest.fn(async (cb: any) => cb({ query: mockQuery })),
}));

import { authenticateApiRequest } from "../../../lib/server/auth";
import { clearPolicyCache } from "../../../lib/server/authz";

const mockAuth = authenticateApiRequest as jest.Mock;

describe("Policy Enforcement Integration", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearPolicyCache(); // Clear policy cache between tests
    mockQuery.mockResolvedValue({ rowCount: 0, rows: [] });
  });

  describe("Role-based access control", () => {
    it("VIEWER role can read jobs", async () => {
      mockAuth.mockResolvedValue({
        userId: "user_viewer",
        orgId: "org_test",
        role: "VIEWER",
      });

      // Mock policy allows VIEWER to read jobs (fallback)
      mockQuery.mockResolvedValueOnce({ rowCount: 0, rows: [] });

      const { req, res } = createMocks({
        method: "GET",
      });

      await jobsHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
    });

    it("VIEWER role cannot ingest data (requires ANALYST+)", async () => {
      mockAuth.mockResolvedValue({
        userId: "user_viewer",
        orgId: "org_test",
        role: "VIEWER",
      });

      // No policy row exists, and VIEWER is not in fallback roles
      mockQuery.mockResolvedValueOnce({ rowCount: 0, rows: [] });

      const { req, res } = createMocks({
        method: "POST",
        body: { uploadId: "upload_123" },
      });

      await ingestHandler(req, res);

      // Should be forbidden because VIEWER not in fallback roles for ingest.write
      expect(res._getStatusCode()).toBe(403);
    });

    it("ANALYST role can ingest data", async () => {
      mockAuth.mockResolvedValue({
        userId: "user_analyst",
        orgId: "org_test",
        role: "ANALYST",
      });

      // No policy row, but ANALYST is in fallback roles
      mockQuery.mockResolvedValueOnce({ rowCount: 0, rows: [] }); // requireAccess
      mockQuery.mockResolvedValueOnce({ rowCount: 1 }); // logAudit

      const { req, res } = createMocks({
        method: "POST",
        body: { uploadId: "upload_456" },
      });

      await ingestHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
    });

    it("ADMIN role can process forecast accuracy", async () => {
      mockAuth.mockResolvedValue({
        userId: "user_admin",
        orgId: "org_test",
        role: "ADMIN",
      });

      // No policy row, but ADMIN is in fallback roles
      mockQuery.mockResolvedValueOnce({ rowCount: 0, rows: [] }); // requireAccess
      mockQuery.mockResolvedValueOnce({ rowCount: 1 }); // logAudit

      const { req, res } = createMocks({
        method: "POST",
      });

      await accuracyHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
    });

    it("VIEWER role cannot process forecast accuracy (requires ADMIN+)", async () => {
      mockAuth.mockResolvedValue({
        userId: "user_viewer",
        orgId: "org_test",
        role: "VIEWER",
      });

      const { req, res } = createMocks({
        method: "POST",
      });

      await accuracyHandler(req, res);

      // Should fail at authentication level (wrong role)
      expect(res._getStatusCode()).toBe(403);
    });
  });

  describe("Explicit policy enforcement", () => {
    it("allows access when policy explicitly permits", async () => {
      mockAuth.mockResolvedValue({
        userId: "user_custom",
        orgId: "org_test",
        role: "CUSTOM_ROLE",
      });

      // Mock policy row that allows access
      mockQuery.mockResolvedValueOnce({
        rowCount: 1,
        rows: [{ allowed: true, resource: "ingest", action: "write" }],
      });
      mockQuery.mockResolvedValueOnce({ rowCount: 1 }); // logAudit

      const { req, res } = createMocks({
        method: "POST",
        body: { uploadId: "upload_789" },
      });

      await ingestHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
    });

    it("denies access when policy explicitly denies", async () => {
      mockAuth.mockResolvedValue({
        userId: "user_blocked",
        orgId: "org_test",
        role: "ADMIN",
      });

      // Mock policy row that denies access
      mockQuery.mockResolvedValueOnce({
        rowCount: 1,
        rows: [{ allowed: false, resource: "ingest", action: "write" }],
      });

      const { req, res } = createMocks({
        method: "POST",
        body: { uploadId: "upload_999" },
      });

      await ingestHandler(req, res);

      expect(res._getStatusCode()).toBe(403);
    });
  });

  describe("Cross-route consistency", () => {
    it("enforces policies consistently across different routes", async () => {
      mockAuth.mockResolvedValue({
        userId: "user_analyst",
        orgId: "org_multi",
        role: "ANALYST",
      });

      // Mock all database calls for both handlers
      mockQuery.mockResolvedValueOnce({ rowCount: 0, rows: [] }); // requireAccess for ingest
      mockQuery.mockResolvedValueOnce({ rowCount: 1 }); // logAudit for ingest
      mockQuery.mockResolvedValueOnce({ rowCount: 0, rows: [] }); // requireAccess for signals
      mockQuery.mockResolvedValueOnce({ rowCount: 1 }); // logAudit for signals

      // Test ingest
      const { req: req1, res: res1 } = createMocks({
        method: "POST",
        body: { uploadId: "upload_multi_1" },
      });
      await ingestHandler(req1, res1);
      expect(res1._getStatusCode()).toBe(200);

      // Test external signals
      const { req: req2, res: res2 } = createMocks({
        method: "POST",
        body: {
          source: "gtrends",
          weekEnd: "2025-01-26",
          signals: [{ metric: "search_volume", label: "Test", value: 0.5 }],
        },
      });
      await signalsHandler(req2, res2);
      expect(res2._getStatusCode()).toBe(200);
    });
  });

  describe("Fallback Roles", () => {
    it("should allow access if the user role is in fallbackRoles when the database is down", async () => {
      mockAuth.mockResolvedValue({
        userId: "user_analyst",
        orgId: "org_test",
        role: "ANALYST",
      });

      // Mock a database failure
      mockQuery.mockRejectedValueOnce(new Error("Database is down"));

      const { req, res } = createMocks({
        method: "POST",
        body: { uploadId: "upload_123" },
      });

      await ingestHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
    });

    it("should deny access if the user role is not in fallbackRoles when the database is down", async () => {
      mockAuth.mockResolvedValue({
        userId: "user_viewer",
        orgId: "org_test",
        role: "VIEWER",
      });

      // Mock a database failure
      mockQuery.mockRejectedValueOnce(new Error("Database is down"));

      const { req, res } = createMocks({
        method: "POST",
        body: { uploadId: "upload_123" },
      });

      await ingestHandler(req, res);

      expect(res._getStatusCode()).toBe(403);
    });
  });
});
