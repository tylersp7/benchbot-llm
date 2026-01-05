import { createMocks } from "node-mocks-http";
import handler from "../../../../pages/api/admin/jobs/[id]/retry";
import { authenticateApiRequest } from "../../../../lib/server/auth";
import { requireAccess, logAudit } from "../../../../lib/server/authz";
import { getJobById } from "../../../../lib/server/job-ledger";
import { alertOps } from "../../../../lib/logger";

jest.mock("../../../../lib/server/auth", () => ({
  authenticateApiRequest: jest.fn(),
}));

jest.mock("../../../../lib/server/authz", () => ({
  requireAccess: jest.fn(),
  logAudit: jest.fn(),
}));

const mockQuery = jest.fn();

jest.mock("../../../../lib/server/db", () => {
  const query = jest.fn();
  return {
    withPgClient: jest.fn(async (cb: any) => cb({ query })),
    __query: query,
  };
});

jest.mock("../../../../lib/server/job-ledger", () => ({
  getJobById: jest.fn(),
}));

jest.mock("../../../../lib/logger", () => ({
  alertOps: jest.fn(),
}));

const mockAuth = authenticateApiRequest as jest.Mock;
const mockGetJob = getJobById as jest.Mock;
const clientModule = jest.requireMock("../../../../lib/server/db") as {
  withPgClient: jest.Mock;
  __query: jest.Mock;
};
const internalQuery = clientModule.__query;
const mockAlertOps = alertOps as jest.Mock;
const mockRequireAccess = requireAccess as jest.Mock;
const mockLogAudit = logAudit as jest.Mock;

const baseJob = {
  id: "job_1",
  orgId: "org_1",
  kind: "report_export",
  refId: "report:r1",
  status: "error",
  payload: { foo: "bar" },
  errorMessage: "boom",
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

const invoke = async (
  options: {
    method?: string;
    query?: Record<string, unknown>;
    body?: unknown;
  } = {}
) => {
  const { req, res } = createMocks({
    method: options.method ?? "POST",
    query: options.query ?? { id: "job_1" },
    body: options.body,
    headers: { "content-type": "application/json" },
  });
  await handler(req, res);
  return res;
};

describe("/api/admin/jobs/[id]/retry", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAuth.mockResolvedValue({
      orgId: "org_1",
      userId: "user_9",
      role: "ADMIN",
    });
    mockRequireAccess.mockResolvedValue(undefined);
    mockGetJob.mockResolvedValue(baseJob);
    internalQuery.mockReset();
  });

  it("rejects unsupported methods", async () => {
    const res = await invoke({ method: "GET" });
    expect(res._getStatusCode()).toBe(405);
    expect(res.getHeader("Allow")).toBe("POST");
  });

  it("requires authentication", async () => {
    mockAuth.mockImplementation(() => {
      throw { status: 401, message: "Unauthorized" };
    });
    const res = await invoke();
    expect(res._getStatusCode()).toBe(401);
    expect(JSON.parse(res._getData())).toEqual({ error: "Unauthorized" });
  });

  it("requires policy approval", async () => {
    mockRequireAccess.mockRejectedValueOnce({
      status: 403,
      message: "Forbidden",
    });
    const res = await invoke();
    expect(res._getStatusCode()).toBe(403);
    expect(JSON.parse(res._getData())).toEqual({ error: "Forbidden" });
  });

  it("validates presence of job id", async () => {
    const res = await invoke({ query: {} });
    expect(res._getStatusCode()).toBe(400);
  });

  it("returns 404 when job is not found", async () => {
    mockGetJob.mockResolvedValueOnce(null);
    const res = await invoke();
    expect(res._getStatusCode()).toBe(404);
  });

  it("returns 404 for cross-org access", async () => {
    mockGetJob.mockResolvedValueOnce({ ...baseJob, orgId: "org_other" });
    const res = await invoke();
    expect(res._getStatusCode()).toBe(404);
  });

  it("blocks retry when status is not eligible", async () => {
    mockGetJob.mockResolvedValueOnce({ ...baseJob, status: "running" });
    const res = await invoke();
    expect(res._getStatusCode()).toBe(409);
  });

  it("requeues an existing job by default", async () => {
    internalQuery.mockResolvedValueOnce({ rowCount: 1 });

    const res = await invoke();
    expect(res._getStatusCode()).toBe(200);
    const payload = JSON.parse(res._getData());
    expect(payload.jobId).toBe("job_1");

    const [sql, params] = internalQuery.mock.calls[0] as [string, unknown[]];
    expect(sql).toContain("UPDATE job_ledger");
    const [jobId, patch, orgId] = params as [string, string, string];
    expect(jobId).toBe("job_1");
    expect(orgId).toBe("org_1");
    expect(JSON.parse(patch)).toMatchObject({ strategy: "requeue" });
    expect(mockLogAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "job.retry",
        refId: "job_1",
        meta: expect.objectContaining({ strategy: "requeue" }),
      })
    );
  });

  it("clones the job when strategy=clone", async () => {
    internalQuery.mockResolvedValueOnce({
      rowCount: 1,
      rows: [{ id: "job_clone" }],
    });

    const res = await invoke({ body: { strategy: "clone" } });
    expect(res._getStatusCode()).toBe(200);
    const payload = JSON.parse(res._getData());
    expect(payload.jobId).toBe("job_clone");

    const [sql, params] = internalQuery.mock.calls[0] as [string, unknown[]];
    expect(sql).toContain("INSERT INTO job_ledger");
    const [sourceId, patch, orgId] = params as [string, string, string];
    expect(sourceId).toBe("job_1");
    expect(orgId).toBe("org_1");
    expect(JSON.parse(patch)).toMatchObject({ strategy: "clone" });
    expect(mockLogAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        refId: "job_clone",
        meta: expect.objectContaining({
          strategy: "clone",
          sourceJobId: "job_1",
        }),
      })
    );
  });

  it("emits alert and returns error when DB operation fails", async () => {
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    const error = new Error("db failure");
    internalQuery.mockRejectedValueOnce(error);

    const res = await invoke();
    expect(res._getStatusCode()).toBe(500);
    expect(mockAlertOps).toHaveBeenCalledWith(
      "Job retry failed",
      expect.objectContaining({ jobId: "job_1" })
    );
    errorSpy.mockRestore();
  });
});
