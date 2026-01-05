/**
 * Integration tests for audit logging enforcement
 *
 * These tests verify that audit logs are correctly created for
 * sensitive operations across multiple API routes.
 */

import { createMocks } from "node-mocks-http";
import ingestHandler from "../../../pages/api/ingest/commit";
import signalsHandler from "../../../pages/api/external/signals";
import accuracyHandler from "../../../pages/api/forecast/accuracy";

// Mock auth
jest.mock("../../../lib/server/auth", () => ({
  authenticateApiRequest: jest.fn(),
  validateOrgScopedRequest: jest.fn(),
}));

// Mock authz
jest.mock("../../../lib/server/authz", () => ({
  requireAccess: jest.fn(),
  logAudit: jest.fn(),
}));

// Mock database operations
jest.mock("../../../lib/ingest/orchestrator", () => ({
  ingestForecastReport: jest.fn(async () => ({ inserted: 100, updated: 0 })),
}));

jest.mock("../../../lib/ingest/accuracy", () => ({
  processForecastAccuracy: jest.fn(async () => ({ processed: 10 })),
}));

jest.mock("../../../lib/external/signals-db", () => ({
  saveExternalSignals: jest.fn(async () => ({ success: true })),
}));

import { authenticateApiRequest } from "../../../lib/server/auth";
import { requireAccess, logAudit } from "../../../lib/server/authz";

const mockAuth = authenticateApiRequest as jest.Mock;
const mockRequireAccess = requireAccess as jest.Mock;
const mockLogAudit = logAudit as jest.Mock;

describe("Audit Logging Integration", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAuth.mockResolvedValue({
      userId: "user_analyst",
      orgId: "org_audit",
      role: "ANALYST",
    });
    mockRequireAccess.mockResolvedValue(undefined);
    mockLogAudit.mockResolvedValue(undefined);
  });

  describe("Successful operations create audit logs", () => {
    it("logs ingest operations with metadata", async () => {
      const { req, res } = createMocks({
        method: "POST",
        body: { uploadId: "upload_123", clientSlug: "client_a" },
      });

      await ingestHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      expect(mockLogAudit).toHaveBeenCalledTimes(1);
      expect(mockLogAudit).toHaveBeenCalledWith({
        orgId: "org_audit",
        userId: "user_analyst",
        action: "ingest.commit",
        resource: "upload",
        refId: "upload_123",
        meta: {
          clientSlug: "client_a",
          recordsInserted: 100,
          recordsUpdated: 0,
        },
      });
    });

    it("logs external signals ingestion with source metadata", async () => {
      const { req, res } = createMocks({
        method: "POST",
        body: {
          source: "gtrends",
          weekEnd: "2025-01-26",
          signals: [{ metric: "search_volume", label: "Test", value: 0.5 }],
          reportId: "report_456",
        },
      });

      await signalsHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      expect(mockLogAudit).toHaveBeenCalledTimes(1);
      expect(mockLogAudit).toHaveBeenCalledWith({
        orgId: "org_audit",
        userId: "user_analyst",
        action: "external.signals.ingest",
        resource: "external",
        refId: "gtrends:2025-01-26",
        meta: {
          source: "gtrends",
          signalsCount: 1,
          reportId: "report_456",
        },
      });
    });

    it("logs forecast accuracy processing", async () => {
      mockAuth.mockResolvedValue({
        userId: "user_admin",
        orgId: "org_audit",
        role: "ADMIN",
      });

      const { req, res } = createMocks({
        method: "POST",
      });

      await accuracyHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      expect(mockLogAudit).toHaveBeenCalledTimes(1);
      expect(mockLogAudit).toHaveBeenCalledWith({
        orgId: "org_audit",
        userId: "user_admin",
        action: "forecast.accuracy.process",
        resource: "forecast",
        meta: {
          samplesProcessed: 10,
        },
      });
    });
  });

  describe("Failed operations do NOT create audit logs", () => {
    it("does not log when authentication fails", async () => {
      mockAuth.mockRejectedValueOnce({ status: 401, message: "Unauthorized" });

      const { req, res } = createMocks({
        method: "POST",
        body: { uploadId: "upload_999" },
      });

      await ingestHandler(req, res);

      expect(res._getStatusCode()).toBe(401);
      expect(mockLogAudit).not.toHaveBeenCalled();
    });

    it("does not log when authorization fails", async () => {
      mockRequireAccess.mockRejectedValueOnce({
        status: 403,
        message: "Forbidden",
      });

      const { req, res } = createMocks({
        method: "POST",
        body: { uploadId: "upload_999" },
      });

      await ingestHandler(req, res);

      expect(res._getStatusCode()).toBe(403);
      expect(mockLogAudit).not.toHaveBeenCalled();
    });

    it("does not log when operation fails", async () => {
      const {
        ingestForecastReport,
      } = require("../../../lib/ingest/orchestrator");
      ingestForecastReport.mockRejectedValueOnce(new Error("Ingestion failed"));

      const { req, res } = createMocks({
        method: "POST",
        body: { uploadId: "upload_999" },
      });

      await ingestHandler(req, res);

      expect(res._getStatusCode()).toBe(500);
      expect(mockLogAudit).not.toHaveBeenCalled();
    });
  });

  describe("Audit log metadata completeness", () => {
    it("includes optional metadata when provided", async () => {
      const { req, res } = createMocks({
        method: "POST",
        body: {
          source: "wikipedia",
          weekEnd: "2025-01-26",
          signals: [
            { metric: "pageviews", label: "Brand", value: 100 },
            { metric: "search_volume", label: "Category", value: 200 },
          ],
          reportId: "report_789",
        },
      });

      await signalsHandler(req, res);

      expect(mockLogAudit).toHaveBeenCalledWith(
        expect.objectContaining({
          meta: expect.objectContaining({
            source: "wikipedia",
            signalsCount: 2,
            reportId: "report_789",
          }),
        })
      );
    });

    it("handles missing optional metadata", async () => {
      const { req, res } = createMocks({
        method: "POST",
        body: { uploadId: "upload_minimal" },
      });

      await ingestHandler(req, res);

      expect(mockLogAudit).toHaveBeenCalledWith(
        expect.objectContaining({
          meta: expect.objectContaining({
            clientSlug: null,
            recordsInserted: 100,
            recordsUpdated: 0,
          }),
        })
      );
    });

    it("always includes orgId and userId", async () => {
      const { req, res } = createMocks({
        method: "POST",
        body: { uploadId: "upload_123" },
      });

      await ingestHandler(req, res);

      expect(mockLogAudit).toHaveBeenCalledWith(
        expect.objectContaining({
          orgId: "org_audit",
          userId: "user_analyst",
        })
      );
    });
  });

  describe("Cross-route audit consistency", () => {
    it("uses consistent action naming patterns", async () => {
      // Test multiple routes
      const { req: req1, res: res1 } = createMocks({
        method: "POST",
        body: { uploadId: "upload_123" },
      });
      await ingestHandler(req1, res1);

      mockAuth.mockResolvedValue({
        userId: "user_admin",
        orgId: "org_audit",
        role: "ADMIN",
      });

      const { req: req2, res: res2 } = createMocks({
        method: "POST",
      });
      await accuracyHandler(req2, res2);

      const { req: req3, res: res3 } = createMocks({
        method: "POST",
        body: {
          source: "gtrends",
          weekEnd: "2025-01-26",
          signals: [{ metric: "search_volume", label: "Test", value: 0.5 }],
        },
      });
      await signalsHandler(req3, res3);

      // Verify consistent patterns
      const calls = mockLogAudit.mock.calls;
      expect(calls).toHaveLength(3);

      // All should have action in format "resource.action"
      calls.forEach(([entry]) => {
        expect(entry.action).toMatch(/^[a-z]+\.[a-z.]+$/);
        expect(entry.orgId).toBe("org_audit");
        expect(entry.userId).toBeDefined();
        expect(entry.resource).toBeDefined();
      });
    });

    it("includes refId for trackable operations", async () => {
      const { req, res } = createMocks({
        method: "POST",
        body: { uploadId: "upload_trackable" },
      });

      await ingestHandler(req, res);

      expect(mockLogAudit).toHaveBeenCalledWith(
        expect.objectContaining({
          refId: "upload_trackable",
        })
      );
    });
  });

  describe("Audit log timing", () => {
    it("logs after successful operation completion", async () => {
      const {
        ingestForecastReport,
      } = require("../../../lib/ingest/orchestrator");
      let operationCompleted = false;

      ingestForecastReport.mockImplementation(async () => {
        await new Promise(resolve => setTimeout(resolve, 10));
        operationCompleted = true;
        return { inserted: 100, updated: 0 };
      });

      const { req, res } = createMocks({
        method: "POST",
        body: { uploadId: "upload_timing" },
      });

      await ingestHandler(req, res);

      expect(operationCompleted).toBe(true);
      expect(mockLogAudit).toHaveBeenCalled();
    });

    it("does not log before operation completes", async () => {
      const {
        ingestForecastReport,
      } = require("../../../lib/ingest/orchestrator");

      ingestForecastReport.mockImplementation(async () => {
        expect(mockLogAudit).not.toHaveBeenCalled();
        return { inserted: 100, updated: 0 };
      });

      const { req, res } = createMocks({
        method: "POST",
        body: { uploadId: "upload_ordering" },
      });

      await ingestHandler(req, res);
    });
  });
});
