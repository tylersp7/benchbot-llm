import { createMocks } from "node-mocks-http";
import handler from "../../../pages/api/jobs/[id]";
import { resolveOrgContext, handleOrgContextError } from "../../../lib/db/tenancy";
import { getJobById } from "../../../lib/db/job-ledger";

jest.mock("../../../lib/db/tenancy", () => ({
  resolveOrgContext: jest.fn(),
  handleOrgContextError: jest.fn((error: any, res: any) => {
    res.status(error.status ?? 500).json({ error: error.message ?? "error" });
  }),
}));

const mockQuery = jest.fn();

jest.mock("../../../lib/db/client", () => {
  const query = jest.fn();
  return {
    withPgClient: jest.fn(async (cb: any) => cb({ query })),
    __query: query,
  };
});

jest.mock("../../../lib/db/job-ledger", () => ({
  getJobById: jest.fn(),
}));

jest.mock(
  "@/lib/db/tenancy",
  () => require("../../../lib/db/tenancy"),
  { virtual: true }
);
jest.mock(
  "@/lib/db/job-ledger",
  () => require("../../../lib/db/job-ledger"),
  { virtual: true }
);
jest.mock(
  "@/lib/db/client",
  () => require("../../../lib/db/client"),
  { virtual: true }
);

const mockResolveOrgContext = resolveOrgContext as jest.Mock;
const mockHandleOrgContextError = handleOrgContextError as jest.Mock;
const mockGetJob = getJobById as jest.Mock;
const clientModule = jest.requireMock("../../../lib/db/client") as {
  withPgClient: jest.Mock;
  __query: jest.Mock;
};
const internalQuery = clientModule.__query;

const invoke = async (options: { method?: string; query?: Record<string, unknown> } = {}) => {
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
    mockResolveOrgContext.mockReturnValue({ orgId: "org_1", userId: "user_9" });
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

  it("propagates tenancy errors", async () => {
    mockResolveOrgContext.mockImplementation(() => {
      throw { status: 401, message: "Unauthorized" };
    });

    const res = await invoke();
    expect(mockHandleOrgContextError).toHaveBeenCalled();
    expect(res._getStatusCode()).toBe(401);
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
