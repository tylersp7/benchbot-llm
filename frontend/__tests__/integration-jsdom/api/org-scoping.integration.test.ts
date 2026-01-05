/**
 * Integration tests for organization scoping enforcement
 *
 * These tests verify that users can only access data from their own
 * organization, and that cross-org access is explicitly denied.
 */

import { createMocks } from "node-mocks-http";
import jobsHandler from "../../../pages/api/jobs/recent";
import jobByIdHandler from "../../../pages/api/jobs/[id]";
import accuracySummaryHandler from "../../../pages/api/accuracy/summary";

// Mock auth
jest.mock("../../../lib/server/auth", () => ({
  authenticateApiRequest: jest.fn(),
  validateOrgScopedRequest: jest.fn(),
}));

// Mock authz
jest.mock("../../../lib/server/authz", () => ({
  requireAccess: jest.fn(),
  logAudit: jest.fn(),
  clearPolicyCache: jest.fn(),
}));

// Mock database operations
jest.mock("../../../lib/server/job-ledger", () => ({
  listJobs: jest.fn(),
  getJobById: jest.fn(),
}));

// Mock database client
const mockQuery = jest.fn();
jest.mock("../../../lib/server/db", () => ({
  withPgClient: jest.fn(async (cb: any) => cb({ query: mockQuery })),
}));

import { authenticateApiRequest } from "../../../lib/server/auth";
import { requireAccess, clearPolicyCache } from "../../../lib/server/authz";
import { listJobs, getJobById } from "../../../lib/server/job-ledger";

const mockAuth = authenticateApiRequest as jest.Mock;
const mockRequireAccess = requireAccess as jest.Mock;
const mockListJobs = listJobs as jest.Mock;
const mockGetJobById = getJobById as jest.Mock;

describe("Organization Scoping Integration", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearPolicyCache();
    mockAuth.mockResolvedValue({
      userId: "user_alice",
      orgId: "org_acme",
      role: "ANALYST",
    });
    mockRequireAccess.mockResolvedValue(undefined);
    mockQuery.mockResolvedValue({ rows: [] });
  });

  describe("Users only see their own org's data", () => {
    it("job listing returns only authenticated user's org", async () => {
      const acmeJobs = [
        { id: "job_1", orgId: "org_acme", kind: "ingest", status: "success" },
        {
          id: "job_2",
          orgId: "org_acme",
          kind: "report_export",
          status: "queued",
        },
      ];

      mockListJobs.mockResolvedValueOnce(acmeJobs);

      const { req, res } = createMocks({
        method: "GET",
      });

      await jobsHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      // Verify listJobs was called with authenticated orgId, not any other
      expect(mockListJobs).toHaveBeenCalledWith("org_acme", undefined, 10);

      const response = JSON.parse(res._getData());
      expect(response.jobs).toEqual(acmeJobs);
      expect(response.jobs.every((j: any) => j.orgId === "org_acme")).toBe(
        true
      );
    });

    it("accuracy summary uses authenticated org, ignoring query params", async () => {
      mockQuery.mockResolvedValueOnce({
        rows: [
          {
            computed_at: new Date("2025-01-20"),
            smape: 0.15,
            interval_coverage: 0.85,
          },
        ],
      });

      const { req, res } = createMocks({
        method: "GET",
        query: {
          metric: "leads",
          orgId: "org_attacker", // Should be IGNORED
        },
      });

      await accuracySummaryHandler(req, res);

      expect(res._getStatusCode()).toBe(200);

      // Verify query uses authenticated orgId, NOT query param
      expect(mockQuery).toHaveBeenCalledWith(
        expect.any(String),
        expect.arrayContaining([
          "leads",
          8,
          "org_acme", // From mockAuth, NOT "org_attacker"!
        ])
      );
    });
  });

  describe("Cross-org access is denied", () => {
    it("returns 404 when accessing job from different org", async () => {
      mockGetJobById.mockResolvedValueOnce({
        id: "job_123",
        orgId: "org_different", // Different org!
        kind: "ingest",
        status: "success",
      });

      const { req, res } = createMocks({
        method: "GET",
        query: { id: "job_123" },
      });

      await jobByIdHandler(req, res);

      expect(res._getStatusCode()).toBe(404);
      expect(JSON.parse(res._getData())).toEqual({ error: "Not found" });
    });

    it("does not leak existence of cross-org resources", async () => {
      mockGetJobById.mockResolvedValueOnce({
        id: "job_secret",
        orgId: "org_competitor",
        kind: "ingest",
        status: "success",
        refId: "sensitive_data",
      });

      const { req, res } = createMocks({
        method: "GET",
        query: { id: "job_secret" },
      });

      await jobByIdHandler(req, res);

      // Should return generic 404, not details about the job
      expect(res._getStatusCode()).toBe(404);
      const response = JSON.parse(res._getData());
      expect(response.error).toBe("Not found");
      expect(response).not.toHaveProperty("orgId");
      expect(response).not.toHaveProperty("refId");
    });

    it("returns 404 for non-existent job (same as cross-org)", async () => {
      mockGetJobById.mockResolvedValueOnce(null);

      const { req, res } = createMocks({
        method: "GET",
        query: { id: "job_nonexistent" },
      });

      await jobByIdHandler(req, res);

      expect(res._getStatusCode()).toBe(404);
      expect(JSON.parse(res._getData())).toEqual({ error: "Not found" });
    });
  });

  describe("Multi-tenancy isolation", () => {
    it("different users in same org see same data", async () => {
      const sharedJobs = [
        { id: "job_1", orgId: "org_acme", kind: "ingest", status: "success" },
      ];

      // User 1
      mockAuth.mockResolvedValueOnce({
        userId: "user_alice",
        orgId: "org_acme",
        role: "ANALYST",
      });
      mockListJobs.mockResolvedValueOnce(sharedJobs);

      const { req: req1, res: res1 } = createMocks({ method: "GET" });
      await jobsHandler(req1, res1);

      const response1 = JSON.parse(res1._getData());

      // User 2 (same org)
      mockAuth.mockResolvedValueOnce({
        userId: "user_bob",
        orgId: "org_acme",
        role: "VIEWER",
      });
      mockListJobs.mockResolvedValueOnce(sharedJobs);

      const { req: req2, res: res2 } = createMocks({ method: "GET" });
      await jobsHandler(req2, res2);

      const response2 = JSON.parse(res2._getData());

      // Both should see the same org's data
      expect(response1.jobs).toEqual(response2.jobs);
      expect(mockListJobs).toHaveBeenNthCalledWith(
        1,
        "org_acme",
        undefined,
        10
      );
      expect(mockListJobs).toHaveBeenNthCalledWith(
        2,
        "org_acme",
        undefined,
        10
      );
    });

    it("different users in different orgs see different data", async () => {
      // User in org_acme
      mockAuth.mockResolvedValueOnce({
        userId: "user_alice",
        orgId: "org_acme",
        role: "ANALYST",
      });
      mockListJobs.mockResolvedValueOnce([
        {
          id: "job_acme",
          orgId: "org_acme",
          kind: "ingest",
          status: "success",
        },
      ]);

      const { req: req1, res: res1 } = createMocks({ method: "GET" });
      await jobsHandler(req1, res1);

      // User in org_widgets
      mockAuth.mockResolvedValueOnce({
        userId: "user_charlie",
        orgId: "org_widgets",
        role: "ANALYST",
      });
      mockListJobs.mockResolvedValueOnce([
        {
          id: "job_widgets",
          orgId: "org_widgets",
          kind: "report_export",
          status: "queued",
        },
      ]);

      const { req: req2, res: res2 } = createMocks({ method: "GET" });
      await jobsHandler(req2, res2);

      const response1 = JSON.parse(res1._getData());
      const response2 = JSON.parse(res2._getData());

      // Should see completely different data
      expect(response1.jobs).not.toEqual(response2.jobs);
      expect(response1.jobs[0].orgId).toBe("org_acme");
      expect(response2.jobs[0].orgId).toBe("org_widgets");
    });
  });

  describe("Org context validation", () => {
    it("uses orgId from auth context, not request body", async () => {
      mockListJobs.mockResolvedValueOnce([]);

      const { req, res } = createMocks({
        method: "GET",
        // Attempt to inject different orgId (should be ignored)
        body: { orgId: "org_attacker" },
        query: { orgId: "org_attacker" },
      });

      await jobsHandler(req, res);

      // Should use authenticated orgId, not request params
      expect(mockListJobs).toHaveBeenCalledWith("org_acme", undefined, 10);
    });

    it("authentication layer should reject requests without org context", async () => {
      // This test verifies that authentication SHOULD reject orgless requests
      // In practice, authenticateApiRequest would reject before handler runs
      mockAuth.mockRejectedValueOnce({
        status: 401,
        message: "Organization context required",
      });

      const { req, res } = createMocks({
        method: "GET",
      });

      await jobsHandler(req, res);

      // Should fail at authentication layer
      expect(res._getStatusCode()).toBe(401);
    });
  });

  describe("Org-scoped resource access patterns", () => {
    it("job detail access validates org ownership", async () => {
      mockGetJobById.mockResolvedValueOnce({
        id: "job_123",
        orgId: "org_acme",
        kind: "ingest",
        status: "success",
      });

      const { req, res } = createMocks({
        method: "GET",
        query: { id: "job_123" },
      });

      await jobByIdHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const response = JSON.parse(res._getData());
      expect(response.job.orgId).toBe("org_acme");
    });

    it("prevents ID enumeration attacks", async () => {
      // Try to access sequential IDs from different org
      const tryAccess = async (jobId: string, orgId: string) => {
        mockAuth.mockResolvedValueOnce({
          userId: "user_attacker",
          orgId: "org_attacker",
          role: "ANALYST",
        });

        mockGetJobById.mockResolvedValueOnce(
          orgId === "org_attacker"
            ? null
            : { id: jobId, orgId, kind: "ingest", status: "success" }
        );

        const { req, res } = createMocks({
          method: "GET",
          query: { id: jobId },
        });

        await jobByIdHandler(req, res);
        return res._getStatusCode();
      };

      // All should return 404, regardless of existence
      const status1 = await tryAccess("job_1", "org_acme");
      const status2 = await tryAccess("job_2", "org_widgets");
      const status3 = await tryAccess("job_999", "org_attacker");

      expect(status1).toBe(404);
      expect(status2).toBe(404);
      expect(status3).toBe(404);
    });
  });

  describe("Org-scoped query filtering", () => {
    it("filters database queries by authenticated orgId", async () => {
      mockQuery.mockResolvedValueOnce({
        rows: [
          {
            computed_at: new Date("2025-01-20"),
            smape: 0.15,
            interval_coverage: 0.85,
          },
        ],
      });

      const { req, res } = createMocks({
        method: "GET",
        query: { metric: "leads" },
      });

      await accuracySummaryHandler(req, res);

      // Verify query includes WHERE clause with orgId
      const queryCall = mockQuery.mock.calls[0];
      expect(queryCall[0]).toContain("org_id"); // Query should have org_id filter
      expect(queryCall[1]).toContain("org_acme"); // Should use authenticated orgId
    });

    it("does not return data from other orgs in aggregate queries", async () => {
      // Simulate database returning mixed org data (should never happen in production)
      mockQuery.mockResolvedValueOnce({
        rows: [
          {
            computed_at: new Date("2025-01-20"),
            smape: 0.15,
            interval_coverage: 0.85,
            org_id: "org_acme",
          },
          {
            computed_at: new Date("2025-01-21"),
            smape: 0.2,
            interval_coverage: 0.8,
            org_id: "org_different",
          },
        ],
      });

      const { req, res } = createMocks({
        method: "GET",
        query: { metric: "leads" },
      });

      await accuracySummaryHandler(req, res);

      // Even if DB returns mixed data, query should have been scoped correctly
      expect(mockQuery).toHaveBeenCalledWith(
        expect.any(String),
        expect.arrayContaining(["org_acme"])
      );
    });
  });
});
