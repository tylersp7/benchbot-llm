import { createMocks } from "node-mocks-http";
import handler from "../../../../pages/api/admin/jobs";
import { authenticateApiRequest } from "../../../../lib/server/auth";
import { queryJobs } from "../../../../lib/server/job-ledger";
import { requireAccess } from "../../../../lib/server/authz";

jest.mock("../../../../lib/server/auth", () => ({
  authenticateApiRequest: jest.fn(),
}));

jest.mock("../../../../lib/server/authz", () => ({
  requireAccess: jest.fn(),
  logAudit: jest.fn(),
}));

jest.mock("../../../../lib/server/job-ledger", () => ({
  queryJobs: jest.fn(),
}));

const mockAuth = authenticateApiRequest as jest.Mock;
const mockQueryJobs = queryJobs as jest.Mock;
const mockRequireAccess = requireAccess as jest.Mock;

const invoke = async (
  options: { method?: string; query?: Record<string, unknown> } = {}
) => {
  const { req, res } = createMocks({
    method: options.method ?? "GET",
    query: options.query ?? {},
  });
  await handler(req, res);
  return res;
};

describe("/api/admin/jobs", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRequireAccess.mockResolvedValue(undefined);
  });

  it("rejects unsupported methods", async () => {
    const res = await invoke({ method: "POST" });
    expect(res._getStatusCode()).toBe(405);
    expect(res.getHeader("Allow")).toBe("GET");
  });

  it("requires admin authentication", async () => {
    mockAuth.mockImplementation(() => {
      throw { status: 403, message: "Forbidden" };
    });

    const res = await invoke();
    expect(res._getStatusCode()).toBe(403);
    expect(JSON.parse(res._getData())).toEqual({ error: "Forbidden" });
  });

  it("returns filtered job list for admins", async () => {
    mockAuth.mockResolvedValue({
      orgId: "org_123",
      userId: "user_9",
      role: "ADMIN",
    });

    mockQueryJobs.mockResolvedValue([
      {
        id: "job_1",
        kind: "report_export",
        status: "error",
        refId: "report:r1",
        errorMessage: "boom",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ]);

    const res = await invoke({
      query: { kind: "report_export", status: "error,success", limit: "12" },
    });

    expect(mockQueryJobs).toHaveBeenCalledWith("org_123", {
      kind: "report_export",
      status: ["error", "success"],
      limit: 12,
    });
    const [accessContext, resource, action] =
      mockRequireAccess.mock.calls[0] ?? [];
    expect(accessContext).toEqual(
      expect.objectContaining({ orgId: "org_123", role: "ADMIN" })
    );
    expect(resource).toBe("admin.jobs");
    expect(action).toBe("read");

    expect(res._getStatusCode()).toBe(200);
    const payload = JSON.parse(res._getData());
    expect(Array.isArray(payload.jobs)).toBe(true);
    expect(payload.jobs[0]).toMatchObject({
      id: "job_1",
      status: "error",
      refId: "report:r1",
    });
  });

  it("returns 403 when policy denies access", async () => {
    mockAuth.mockResolvedValue({
      orgId: "org_123",
      userId: "user_9",
      role: "VIEWER",
    });
    mockRequireAccess.mockRejectedValueOnce({
      status: 403,
      message: "Forbidden",
    });

    const res = await invoke();
    expect(res._getStatusCode()).toBe(403);
    expect(JSON.parse(res._getData())).toEqual({ error: "Forbidden" });
  });
});
