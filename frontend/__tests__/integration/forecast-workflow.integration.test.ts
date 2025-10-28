/**
 * E2E tests for complete forecast accuracy workflow
 *
 * These tests verify the entire forecast accuracy processing flow from
 * authentication through to successful processing and audit logging.
 */

import { createMocks } from "node-mocks-http";
import accuracyHandler from "../../pages/api/forecast/accuracy";

// Mock auth
jest.mock("../../lib/server/auth", () => ({
  authenticateApiRequest: jest.fn(),
  validateOrgScopedRequest: jest.fn(),
}));

// Mock authz
jest.mock("../../lib/server/authz", () => ({
  requireAccess: jest.fn(),
  logAudit: jest.fn(),
  clearPolicyCache: jest.fn(),
}));

// Mock forecast accuracy processing
jest.mock("../../lib/ingest/accuracy", () => ({
  processForecastAccuracy: jest.fn(),
}));

import { authenticateApiRequest } from "../../lib/server/auth";
import {
  requireAccess,
  logAudit,
  clearPolicyCache,
} from "../../lib/server/authz";
import { processForecastAccuracy } from "../../lib/ingest/accuracy";

const mockAuth = authenticateApiRequest as jest.Mock;
const mockRequireAccess = requireAccess as jest.Mock;
const mockLogAudit = logAudit as jest.Mock;
const mockProcessAccuracy = processForecastAccuracy as jest.Mock;

describe("Forecast Accuracy Workflow E2E", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearPolicyCache();
  });

  describe("Successful forecast workflow", () => {
    it("completes full workflow: auth → authz → process → audit", async () => {
      // 1. Setup: Configure all mocks for success path
      mockAuth.mockResolvedValueOnce({
        userId: "user_admin",
        orgId: "org_analytics",
        role: "ADMIN",
      });

      mockRequireAccess.mockResolvedValueOnce(undefined);

      mockProcessAccuracy.mockResolvedValueOnce({
        samplesProcessed: 25,
        runId: "run_e2e_001",
        metrics: {
          avgSmape: 18.5,
          avgCoverage: 82.3,
          samplesComplete: 25,
          samplesFailed: 0,
        },
      });

      mockLogAudit.mockResolvedValueOnce(undefined);

      // 2. Execute: Make request
      const { req, res } = createMocks({
        method: "POST",
      });

      await accuracyHandler(req, res);

      // 3. Verify: Full workflow executed correctly
      expect(res._getStatusCode()).toBe(200);

      // Authentication called with ADMIN role requirement
      expect(mockAuth).toHaveBeenCalledWith(req, ["ADMIN", "OWNER"]);

      // Authorization called with correct resource/action
      expect(mockRequireAccess).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: "user_admin",
          orgId: "org_analytics",
          role: "ADMIN",
        }),
        "forecast",
        "write",
        expect.any(Object) // Options object with fallbackRoles
      );

      // Forecast accuracy processing executed
      expect(mockProcessAccuracy).toHaveBeenCalled();

      // Audit log created with metadata
      expect(mockLogAudit).toHaveBeenCalledWith({
        orgId: "org_analytics",
        userId: "user_admin",
        action: "forecast.accuracy.process",
        resource: "forecast",
        meta: {
          samplesProcessed: 25,
        },
      });

      // Response includes results
      const response = JSON.parse(res._getData());
      expect(response.samplesProcessed).toBe(25);
      expect(response.runId).toBe("run_e2e_001");
      expect(response.metrics).toBeDefined();
    });

    it("supports OWNER role", async () => {
      mockAuth.mockResolvedValueOnce({
        userId: "user_owner",
        orgId: "org_analytics",
        role: "OWNER",
      });

      mockRequireAccess.mockResolvedValueOnce(undefined);

      mockProcessAccuracy.mockResolvedValueOnce({
        samplesProcessed: 15,
        runId: "run_owner",
      });

      mockLogAudit.mockResolvedValueOnce(undefined);

      const { req, res } = createMocks({
        method: "POST",
      });

      await accuracyHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      expect(mockAuth).toHaveBeenCalledWith(req, ["ADMIN", "OWNER"]);
    });

    it("handles partial processing (some samples failed)", async () => {
      mockAuth.mockResolvedValueOnce({
        userId: "user_admin",
        orgId: "org_analytics",
        role: "ADMIN",
      });

      mockRequireAccess.mockResolvedValueOnce(undefined);

      mockProcessAccuracy.mockResolvedValueOnce({
        samplesProcessed: 18,
        samplesSkipped: 2,
        runId: "run_partial",
        warnings: [
          {
            severity: "warn",
            message: "Insufficient historical data for 2 samples",
          },
        ],
      });

      mockLogAudit.mockResolvedValueOnce(undefined);

      const { req, res } = createMocks({
        method: "POST",
      });

      await accuracyHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const response = JSON.parse(res._getData());
      expect(response.samplesProcessed).toBe(18);
      expect(response.samplesSkipped).toBe(2);
      expect(response.warnings).toHaveLength(1);

      // Audit log should still be created on partial success
      expect(mockLogAudit).toHaveBeenCalled();
    });
  });

  describe("Failed workflow scenarios", () => {
    it("fails at authentication step", async () => {
      mockAuth.mockRejectedValueOnce({
        status: 401,
        message: "Unauthorized",
      });

      const { req, res } = createMocks({
        method: "POST",
      });

      await accuracyHandler(req, res);

      expect(res._getStatusCode()).toBe(401);
      expect(JSON.parse(res._getData())).toEqual({ error: "Unauthorized" });

      // Subsequent steps should not execute
      expect(mockRequireAccess).not.toHaveBeenCalled();
      expect(mockProcessAccuracy).not.toHaveBeenCalled();
      expect(mockLogAudit).not.toHaveBeenCalled();
    });

    it("fails at authorization step (insufficient role)", async () => {
      mockAuth.mockResolvedValueOnce({
        userId: "user_analyst",
        orgId: "org_analytics",
        role: "ANALYST", // Not ADMIN/OWNER!
      });

      mockRequireAccess.mockRejectedValueOnce({
        status: 403,
        message: "Forbidden: Requires ADMIN role",
      });

      const { req, res } = createMocks({
        method: "POST",
      });

      await accuracyHandler(req, res);

      expect(res._getStatusCode()).toBe(403);
      expect(JSON.parse(res._getData())).toEqual({
        error: "Forbidden: Requires ADMIN role",
      });

      // Authentication succeeded but authorization failed
      expect(mockAuth).toHaveBeenCalled();
      expect(mockRequireAccess).toHaveBeenCalled();

      // Subsequent steps should not execute
      expect(mockProcessAccuracy).not.toHaveBeenCalled();
      expect(mockLogAudit).not.toHaveBeenCalled();
    });

    it("fails at processing step", async () => {
      mockAuth.mockResolvedValueOnce({
        userId: "user_admin",
        orgId: "org_analytics",
        role: "ADMIN",
      });

      mockRequireAccess.mockResolvedValueOnce(undefined);

      mockProcessAccuracy.mockRejectedValueOnce(
        new Error("No forecast runs available for accuracy computation")
      );

      const { req, res } = createMocks({
        method: "POST",
      });

      await accuracyHandler(req, res);

      expect(res._getStatusCode()).toBe(500);
      expect(JSON.parse(res._getData())).toEqual({
        error: "Forecast accuracy job failed",
      });

      // All steps before processing succeeded
      expect(mockAuth).toHaveBeenCalled();
      expect(mockRequireAccess).toHaveBeenCalled();
      expect(mockProcessAccuracy).toHaveBeenCalled();

      // Audit should not be logged on failure
      expect(mockLogAudit).not.toHaveBeenCalled();
    });

    it("rejects VIEWER role at authentication", async () => {
      mockAuth.mockRejectedValueOnce({
        status: 403,
        message: "Forbidden: Requires ADMIN or OWNER role",
      });

      const { req, res } = createMocks({
        method: "POST",
      });

      await accuracyHandler(req, res);

      expect(res._getStatusCode()).toBe(403);

      // Should fail before authorization check
      expect(mockAuth).toHaveBeenCalled();
      expect(mockRequireAccess).not.toHaveBeenCalled();
      expect(mockProcessAccuracy).not.toHaveBeenCalled();
      expect(mockLogAudit).not.toHaveBeenCalled();
    });
  });

  describe("Audit logging behavior", () => {
    it("logs audit with minimal metadata on success", async () => {
      mockAuth.mockResolvedValueOnce({
        userId: "user_admin",
        orgId: "org_analytics",
        role: "ADMIN",
      });

      mockRequireAccess.mockResolvedValueOnce(undefined);

      mockProcessAccuracy.mockResolvedValueOnce({
        samplesProcessed: 0, // No samples found
        runId: "run_empty",
      });

      mockLogAudit.mockResolvedValueOnce(undefined);

      const { req, res } = createMocks({
        method: "POST",
      });

      await accuracyHandler(req, res);

      expect(res._getStatusCode()).toBe(200);

      // Audit log should be created even with 0 samples
      expect(mockLogAudit).toHaveBeenCalledWith(
        expect.objectContaining({
          meta: {
            samplesProcessed: 0, // 0 is a valid value (no samples processed)
          },
        })
      );
    });

    it("does not log audit on processing failure", async () => {
      mockAuth.mockResolvedValueOnce({
        userId: "user_admin",
        orgId: "org_analytics",
        role: "ADMIN",
      });

      mockRequireAccess.mockResolvedValueOnce(undefined);

      mockProcessAccuracy.mockRejectedValueOnce(new Error("Database timeout"));

      const { req, res } = createMocks({
        method: "POST",
      });

      await accuracyHandler(req, res);

      expect(res._getStatusCode()).toBe(500);
      expect(mockLogAudit).not.toHaveBeenCalled();
    });
  });

  describe("Method validation", () => {
    it("rejects non-POST methods", async () => {
      const { req, res } = createMocks({
        method: "GET",
      });

      await accuracyHandler(req, res);

      expect(res._getStatusCode()).toBe(405);
      expect(res.getHeader("Allow")).toBe("POST");

      // No auth/authz should be attempted
      expect(mockAuth).not.toHaveBeenCalled();
      expect(mockRequireAccess).not.toHaveBeenCalled();
      expect(mockProcessAccuracy).not.toHaveBeenCalled();
      expect(mockLogAudit).not.toHaveBeenCalled();
    });
  });

  describe("Performance and reliability", () => {
    it("handles large batch processing", async () => {
      mockAuth.mockResolvedValueOnce({
        userId: "user_admin",
        orgId: "org_analytics",
        role: "ADMIN",
      });

      mockRequireAccess.mockResolvedValueOnce(undefined);

      mockProcessAccuracy.mockResolvedValueOnce({
        samplesProcessed: 500,
        runId: "run_large_batch",
        metrics: {
          avgSmape: 22.1,
          avgCoverage: 78.5,
          samplesComplete: 500,
          samplesFailed: 0,
        },
        processingTimeMs: 8500,
      });

      mockLogAudit.mockResolvedValueOnce(undefined);

      const { req, res } = createMocks({
        method: "POST",
      });

      const startTime = Date.now();
      await accuracyHandler(req, res);
      const duration = Date.now() - startTime;

      expect(res._getStatusCode()).toBe(200);
      expect(duration).toBeLessThan(10000); // Handler overhead should be minimal
    });

    it("maintains consistency across sequential runs", async () => {
      const runs = Array.from({ length: 3 }, (_, i) => {
        mockAuth.mockResolvedValueOnce({
          userId: "user_admin",
          orgId: "org_analytics",
          role: "ADMIN",
        });

        mockRequireAccess.mockResolvedValueOnce(undefined);

        mockProcessAccuracy.mockResolvedValueOnce({
          samplesProcessed: 10 + i * 5,
          runId: `run_sequential_${i}`,
        });

        mockLogAudit.mockResolvedValueOnce(undefined);

        return createMocks({
          method: "POST",
        });
      });

      // Run sequentially
      for (let i = 0; i < runs.length; i++) {
        const { req, res } = runs[i]!;
        await accuracyHandler(req, res);

        expect(res._getStatusCode()).toBe(200);
        const response = JSON.parse(res._getData());
        expect(response.samplesProcessed).toBe(10 + i * 5);
      }

      // All should be audited
      expect(mockLogAudit).toHaveBeenCalledTimes(3);
    });

    it("handles processing timeout gracefully", async () => {
      mockAuth.mockResolvedValueOnce({
        userId: "user_admin",
        orgId: "org_analytics",
        role: "ADMIN",
      });

      mockRequireAccess.mockResolvedValueOnce(undefined);

      mockProcessAccuracy.mockImplementation(async () => {
        await new Promise(resolve => setTimeout(resolve, 100));
        throw new Error("Processing timeout exceeded");
      });

      const { req, res } = createMocks({
        method: "POST",
      });

      await accuracyHandler(req, res);

      expect(res._getStatusCode()).toBe(500);
      expect(mockLogAudit).not.toHaveBeenCalled();
    });
  });

  describe("Role-based access control", () => {
    it("ADMIN role can process forecast accuracy", async () => {
      mockAuth.mockResolvedValueOnce({
        userId: "user_admin",
        orgId: "org_analytics",
        role: "ADMIN",
      });

      mockRequireAccess.mockResolvedValueOnce(undefined);

      mockProcessAccuracy.mockResolvedValueOnce({
        samplesProcessed: 20,
      });

      mockLogAudit.mockResolvedValueOnce(undefined);

      const { req, res } = createMocks({
        method: "POST",
      });

      await accuracyHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      expect(mockAuth).toHaveBeenCalledWith(req, ["ADMIN", "OWNER"]);
    });

    it("OWNER role can process forecast accuracy", async () => {
      mockAuth.mockResolvedValueOnce({
        userId: "user_owner",
        orgId: "org_analytics",
        role: "OWNER",
      });

      mockRequireAccess.mockResolvedValueOnce(undefined);

      mockProcessAccuracy.mockResolvedValueOnce({
        samplesProcessed: 30,
      });

      mockLogAudit.mockResolvedValueOnce(undefined);

      const { req, res } = createMocks({
        method: "POST",
      });

      await accuracyHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      expect(mockAuth).toHaveBeenCalledWith(req, ["ADMIN", "OWNER"]);
    });
  });
});
