import { createMocks } from "node-mocks-http";
import handler from "../../../pages/api/jobs/[id]";
import { authenticateApiRequest } from "../../../lib/server/auth";
import { requireAccess } from "../../../lib/server/authz";
import { getJobById } from "../../../lib/server/job-ledger";

jest.mock("../../../lib/server/auth", () => ({
  authenticateApiRequest: jest.fn(),
}));

jest.mock("../../../lib/server/authz", () => ({
  requireAccess: jest.fn(),
}));

const mockQuery = jest.fn();

jest.mock("../../../lib/server/db", () => {
  const query = jest.fn();
  return {
    withPgClient: jest.fn(async (cb: any) => cb({ query })),
    __query: query,
  };
});

jest.mock("../../../lib/server/job-ledger", () => ({
  getJobById: jest.fn(),
}));

const mockAuth = authenticateApiRequest as jest.Mock;
const mockRequireAccess = requireAccess as jest.Mock;
const mockGetJob = getJobById as jest.Mock;
const clientModule = jest.requireMock("../../../lib/server/db") as {
  withPgClient: jest.Mock;
  __query: jest.Mock;
};
const internalQuery = clientModule.__query;

const invoke = async (
  options: { method?: string; query?: Record<string, unknown> } = {}
) => {
  const { req, res } = createMocks({
    method: options.method ?? "GET",
    query: options.query ?? { id: "job_1" },
  });
  await handler(req, res);
  return res;
};

describe("/api/jobs/[id]", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAuth.mockResolvedValue({
      orgId: "org_1",
      userId: "user_9",
      role: "VIEWER",
    });
    mockRequireAccess.mockResolvedValue(undefined);
    mockGetJob.mockResolvedValue({
      id: "job_1",
      orgId: "org_1",
      kind: "report_export",
      refId: "report:r1",
      status: "success",
      payload: {},
      errorMessage: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    internalQuery.mockReset();
  });

  it("rejects non-GET methods", async () => {
    const res = await invoke({ method: "POST" });
    expect(res._getStatusCode()).toBe(405);
    expect(res.getHeader("Allow")).toBe("GET");
  });

  it("returns 400 when id is missing", async () => {
    const res = await invoke({ query: {} });
    expect(res._getStatusCode()).toBe(400);
  });

  it("propagates authentication errors", async () => {
    mockAuth.mockRejectedValueOnce({ status: 401, message: "Unauthorized" });

    const res = await invoke();
    expect(res._getStatusCode()).toBe(401);
    expect(JSON.parse(res._getData())).toEqual({ error: "Unauthorized" });
  });

  it("propagates authorization errors", async () => {
    mockRequireAccess.mockRejectedValueOnce({
      status: 403,
      message: "Forbidden",
    });

    const res = await invoke();
    expect(res._getStatusCode()).toBe(403);
    expect(JSON.parse(res._getData())).toEqual({ error: "Forbidden" });
  });

  it("returns 404 when job is missing or cross-org", async () => {
    mockGetJob.mockResolvedValueOnce(null);
    let res = await invoke();
    expect(res._getStatusCode()).toBe(404);

    mockGetJob.mockResolvedValueOnce({ orgId: "org_other" });
    res = await invoke();
    expect(res._getStatusCode()).toBe(404);
  });

  it("returns job with artifacts for report exports", async () => {
    internalQuery.mockResolvedValueOnce({
      rowCount: 1,
      rows: [
        {
          id: "snapshot_1",
          pdf_path: "/files/report.pdf",
          xlsx_path: null,
          created_at: new Date("2025-02-01T00:00:00Z"),
        },
      ],
    });

    const res = await invoke();
    expect(res._getStatusCode()).toBe(200);
    const payload = JSON.parse(res._getData());
    expect(payload.job.id).toBe("job_1");
    expect(payload.artifacts).toEqual({
      id: "snapshot_1",
      pdfPath: "/files/report.pdf",
      xlsxPath: null,
      createdAt: "2025-02-01T00:00:00.000Z",
    });
  });

  it("returns null artifacts when report snapshot missing", async () => {
    internalQuery.mockResolvedValueOnce({ rowCount: 0, rows: [] });
    const res = await invoke();
    expect(res._getStatusCode()).toBe(200);
    const payload = JSON.parse(res._getData());
    expect(payload.artifacts).toBeNull();
  });
});
