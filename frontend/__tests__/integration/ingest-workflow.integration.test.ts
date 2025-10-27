/**
 * E2E tests for complete ingest workflow
 *
 * These tests verify the entire data ingestion flow from authentication
 * through to successful data processing and audit logging.
 */

import { createMocks } from "node-mocks-http";
import type { MockResponse } from "node-mocks-http";
import ingestHandler from "../../pages/api/ingest/commit";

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

// Mock database operations
jest.mock("../../lib/ingest/orchestrator", () => ({
  ingestForecastReport: jest.fn(),
}));

// Mock database client for policy checks
const mockQuery = jest.fn();
jest.mock("../../lib/server/db", () => ({
  withPgClient: jest.fn(async (cb: any) => cb({ query: mockQuery })),
}));

import type { NextApiRequest, NextApiResponse } from "next";
import { authenticateApiRequest } from "../../lib/server/auth";
import {
  requireAccess,
  logAudit,
  clearPolicyCache,
} from "../../lib/server/authz";
import { ingestForecastReport } from "../../lib/ingest/orchestrator";

const mockAuth = authenticateApiRequest as jest.Mock;
const mockRequireAccess = requireAccess as jest.Mock;
const mockLogAudit = logAudit as jest.Mock;
const mockIngest = ingestForecastReport as jest.Mock;

describe("Ingest Workflow E2E", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearPolicyCache();
  });

  describe("Successful ingest workflow", () => {
    it("completes full workflow: auth → authz → ingest → audit", async () => {
      // 1. Setup: Configure all mocks for success path
      mockAuth.mockResolvedValueOnce({
        userId: "user_analyst",
        orgId: "org_acme",
        role: "ANALYST",
      });

      mockRequireAccess.mockResolvedValueOnce(undefined); // Authorization succeeds

      mockIngest.mockResolvedValueOnce({
        recordsProcessed: 150,
        jobId: "job_123",
        warnings: [],
      });

      mockLogAudit.mockResolvedValueOnce(undefined);

      // 2. Execute: Make request
      const { req, res } = createMocks({
        method: "POST",
        body: {
          uploadId: "upload_e2e_001",
          clientSlug: "acme-corp",
        },
      });

      await ingestHandler(req, res);

      // 3. Verify: Full workflow executed correctly
      expect(res._getStatusCode()).toBe(200);

      // Authentication called with correct roles
      expect(mockAuth).toHaveBeenCalledWith(req, ["ANALYST", "ADMIN", "OWNER"]);

      // Authorization called with correct resource/action
      expect(mockRequireAccess).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: "user_analyst",
          orgId: "org_acme",
          role: "ANALYST",
        }),
        "ingest",
        "write",
        expect.objectContaining({
          fallbackRoles: ["ANALYST", "ADMIN", "OWNER"],
        })
      );

      // Ingest operation called with correct parameters
      expect(mockIngest).toHaveBeenCalledWith({
        orgId: "org_acme",
        uploadId: "upload_e2e_001",
        userId: "user_analyst",
        clientSlug: "acme-corp",
      });

      // Audit log created with complete metadata
      expect(mockLogAudit).toHaveBeenCalledWith({
        orgId: "org_acme",
        userId: "user_analyst",
        action: "ingest.commit",
        resource: "upload",
        refId: "upload_e2e_001",
        meta: {
          clientSlug: "acme-corp",
          recordsProcessed: 150,
        },
      });

      // Response includes results
      const response = JSON.parse(res._getData());
      expect(response.recordsProcessed).toBe(150);
      expect(response.jobId).toBe("job_123");
    });

    it("handles ingest with warnings", async () => {
      mockAuth.mockResolvedValueOnce({
        userId: "user_analyst",
        orgId: "org_acme",
        role: "ANALYST",
      });

      mockRequireAccess.mockResolvedValueOnce(undefined);

      mockIngest.mockResolvedValueOnce({
        recordsProcessed: 100,
        jobId: "job_124",
        warnings: [
          { severity: "warn", message: "Low sample size detected" },
          { severity: "info", message: "Missing optional field: campaign_id" },
        ],
      });

      mockLogAudit.mockResolvedValueOnce(undefined);

      const { req, res } = createMocks({
        method: "POST",
        body: { uploadId: "upload_warnings" },
      });

      await ingestHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const response = JSON.parse(res._getData());
      expect(response.warnings).toHaveLength(2);
      expect(mockLogAudit).toHaveBeenCalled();
    });

    it("supports ADMIN and OWNER roles", async () => {
      // Test with ADMIN
      mockAuth.mockResolvedValueOnce({
        userId: "user_admin",
        orgId: "org_acme",
        role: "ADMIN",
      });
      mockRequireAccess.mockResolvedValueOnce(undefined);
      mockIngest.mockResolvedValueOnce({
        recordsProcessed: 50,
        jobId: "job_125",
      });
      mockLogAudit.mockResolvedValueOnce(undefined);

      const { req: req1, res: res1 } = createMocks({
        method: "POST",
        body: { uploadId: "upload_admin" },
      });

      await ingestHandler(req1, res1);
      expect(res1._getStatusCode()).toBe(200);

      jest.clearAllMocks();

      // Test with OWNER
      mockAuth.mockResolvedValueOnce({
        userId: "user_owner",
        orgId: "org_acme",
        role: "OWNER",
      });
      mockRequireAccess.mockResolvedValueOnce(undefined);
      mockIngest.mockResolvedValueOnce({
        recordsProcessed: 75,
        jobId: "job_126",
      });
      mockLogAudit.mockResolvedValueOnce(undefined);

      const { req: req2, res: res2 } = createMocks({
        method: "POST",
        body: { uploadId: "upload_owner" },
      });

      await ingestHandler(req2, res2);
      expect(res2._getStatusCode()).toBe(200);
    });
  });

  describe("Failed workflow scenarios", () => {
    it("fails at authentication step", async () => {
      mockAuth.mockRejectedValueOnce({
        status: 401,
        message: "Invalid API key",
      });

      const { req, res } = createMocks({
        method: "POST",
        body: { uploadId: "upload_fail_auth" },
      });

      await ingestHandler(req, res);

      expect(res._getStatusCode()).toBe(401);
      expect(JSON.parse(res._getData())).toEqual({ error: "Invalid API key" });

      // Subsequent steps should not execute
      expect(mockRequireAccess).not.toHaveBeenCalled();
      expect(mockIngest).not.toHaveBeenCalled();
      expect(mockLogAudit).not.toHaveBeenCalled();
    });

    it("fails at authorization step (VIEWER role)", async () => {
      mockAuth.mockResolvedValueOnce({
        userId: "user_viewer",
        orgId: "org_acme",
        role: "VIEWER",
      });

      mockRequireAccess.mockRejectedValueOnce({
        status: 403,
        message: "Insufficient permissions",
      });

      const { req, res } = createMocks({
        method: "POST",
        body: { uploadId: "upload_fail_authz" },
      });

      await ingestHandler(req, res);

      expect(res._getStatusCode()).toBe(403);
      expect(JSON.parse(res._getData())).toEqual({
        error: "Insufficient permissions",
      });

      // Authentication succeeded but authorization failed
      expect(mockAuth).toHaveBeenCalled();
      expect(mockRequireAccess).toHaveBeenCalled();

      // Subsequent steps should not execute
      expect(mockIngest).not.toHaveBeenCalled();
      expect(mockLogAudit).not.toHaveBeenCalled();
    });

    it("fails at validation step (missing uploadId)", async () => {
      mockAuth.mockResolvedValueOnce({
        userId: "user_analyst",
        orgId: "org_acme",
        role: "ANALYST",
      });

      mockRequireAccess.mockResolvedValueOnce(undefined);

      const { req, res } = createMocks({
        method: "POST",
        body: {}, // Missing uploadId
      });

      await ingestHandler(req, res);

      expect(res._getStatusCode()).toBe(400);
      expect(JSON.parse(res._getData())).toEqual({
        error: "uploadId is required",
      });

      // Auth steps succeeded but validation failed
      expect(mockAuth).toHaveBeenCalled();
      expect(mockRequireAccess).toHaveBeenCalled();

      // Operation should not execute
      expect(mockIngest).not.toHaveBeenCalled();
      expect(mockLogAudit).not.toHaveBeenCalled();
    });

    it("fails at ingestion step", async () => {
      mockAuth.mockResolvedValueOnce({
        userId: "user_analyst",
        orgId: "org_acme",
        role: "ANALYST",
      });

      mockRequireAccess.mockResolvedValueOnce(undefined);

      mockIngest.mockRejectedValueOnce(
        new Error("Database connection timeout")
      );

      const { req, res } = createMocks({
        method: "POST",
        body: { uploadId: "upload_fail_ingest" },
      });

      await ingestHandler(req, res);

      expect(res._getStatusCode()).toBe(500);
      expect(JSON.parse(res._getData())).toEqual({
        error: "Ingestion pipeline failed",
      });

      // All steps before ingestion succeeded
      expect(mockAuth).toHaveBeenCalled();
      expect(mockRequireAccess).toHaveBeenCalled();
      expect(mockIngest).toHaveBeenCalled();

      // Audit should not be logged on failure
      expect(mockLogAudit).not.toHaveBeenCalled();
    });
  });

  describe("Cross-org isolation", () => {
    it("processes data only for authenticated org", async () => {
      mockAuth.mockResolvedValueOnce({
        userId: "user_analyst",
        orgId: "org_widgets",
        role: "ANALYST",
      });

      mockRequireAccess.mockResolvedValueOnce(undefined);

      mockIngest.mockResolvedValueOnce({
        recordsProcessed: 200,
        jobId: "job_widgets_001",
      });

      mockLogAudit.mockResolvedValueOnce(undefined);

      const { req, res } = createMocks({
        method: "POST",
        body: {
          uploadId: "upload_widgets",
          // Attempt to inject different orgId (should be ignored)
          orgId: "org_attacker",
        },
      });

      await ingestHandler(req, res);

      expect(res._getStatusCode()).toBe(200);

      // Verify ingestion used authenticated orgId, not body param
      expect(mockIngest).toHaveBeenCalledWith(
        expect.objectContaining({
          orgId: "org_widgets", // From auth, NOT from body!
        })
      );

      // Verify audit log used authenticated orgId
      expect(mockLogAudit).toHaveBeenCalledWith(
        expect.objectContaining({
          orgId: "org_widgets",
        })
      );
    });
  });

  describe("Method validation", () => {
    it("rejects non-POST methods", async () => {
      const { req, res } = createMocks({
        method: "GET",
      });

      await ingestHandler(req, res);

      expect(res._getStatusCode()).toBe(405);
      expect(res.getHeader("Allow")).toBe("POST");

      // No auth/authz should be attempted
      expect(mockAuth).not.toHaveBeenCalled();
      expect(mockRequireAccess).not.toHaveBeenCalled();
      expect(mockIngest).not.toHaveBeenCalled();
      expect(mockLogAudit).not.toHaveBeenCalled();
    });
  });

  describe("Performance and reliability", () => {
    it("handles large uploads efficiently", async () => {
      mockAuth.mockResolvedValueOnce({
        userId: "user_analyst",
        orgId: "org_acme",
        role: "ANALYST",
      });

      mockRequireAccess.mockResolvedValueOnce(undefined);

      mockIngest.mockResolvedValueOnce({
        recordsProcessed: 10000,
        jobId: "job_large",
        processingTimeMs: 2500,
      });

      mockLogAudit.mockResolvedValueOnce(undefined);

      const { req, res } = createMocks({
        method: "POST",
        body: { uploadId: "upload_large" },
      });

      const startTime = Date.now();
      await ingestHandler(req, res);
      const duration = Date.now() - startTime;

      expect(res._getStatusCode()).toBe(200);
      expect(duration).toBeLessThan(5000); // Handler overhead should be minimal
    });

    it("maintains consistency across concurrent requests", async () => {
      const requests: Array<{
        req: NextApiRequest;
        res: MockResponse<NextApiResponse>;
      }> = Array.from({ length: 5 }, (_, i) => {
        mockAuth.mockResolvedValueOnce({
          userId: `user_${i}`,
          orgId: "org_concurrent",
          role: "ANALYST",
        });

        mockRequireAccess.mockResolvedValueOnce(undefined);

        mockIngest.mockResolvedValueOnce({
          recordsProcessed: 50 + i,
          jobId: `job_concurrent_${i}`,
        });

        mockLogAudit.mockResolvedValueOnce(undefined);

        return createMocks<NextApiRequest, NextApiResponse>({
          method: "POST",
          body: { uploadId: `upload_concurrent_${i}` },
        });
      });

      const results = await Promise.all(
        requests.map(({ req, res }) => ingestHandler(req, res).then(() => res))
      );

      // All should succeed
      results.forEach((res, i) => {
        expect(res._getStatusCode()).toBe(200);
        const response = JSON.parse(res._getData());
        expect(response.recordsProcessed).toBe(50 + i);
      });

      // All should be audited
      expect(mockLogAudit).toHaveBeenCalledTimes(5);
    });
  });
});
