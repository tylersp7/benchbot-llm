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

jest.mock("../../../lib/server/job-ledger", () => ({
  getJobById: jest.fn(),
}));

// Mock the withPgClient for artifact loading
const mockQuery = jest.fn();
jest.mock("../../../lib/server/db", () => ({
  withPgClient: jest.fn(async (cb: any) => cb({ query: mockQuery })),
}));

const mockAuth = authenticateApiRequest as jest.Mock;
const mockRequireAccess = requireAccess as jest.Mock;
const mockGetJob = getJobById as jest.Mock;

describe("/api/jobs/[id]", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAuth.mockResolvedValue({
      userId: "user_123",
      orgId: "org_456",
      role: "VIEWER",
    });
    mockRequireAccess.mockResolvedValue(undefined);
    mockQuery.mockResolvedValue({ rowCount: 0, rows: [] });
  });

  it("rejects non-GET methods", async () => {
    const { req, res } = createMocks({
      method: "POST",
      query: { id: "job_123" },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(405);
    expect(res.getHeader("Allow")).toBe("GET");
  });

  it("requires authentication", async () => {
    mockAuth.mockRejectedValueOnce({ status: 401, message: "Unauthorized" });

    const { req, res } = createMocks({
      method: "GET",
      query: { id: "job_123" },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(401);
    expect(JSON.parse(res._getData())).toEqual({ error: "Unauthorized" });
  });

  it("requires policy access to job.read", async () => {
    mockRequireAccess.mockRejectedValueOnce({
      status: 403,
      message: "Forbidden",
    });

    const { req, res } = createMocks({
      method: "GET",
      query: { id: "job_123" },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(403);
    const [accessCtx, resource, action] = mockRequireAccess.mock.calls[0] ?? [];
    expect(accessCtx).toEqual(expect.objectContaining({ orgId: "org_456" }));
    expect(resource).toBe("job");
    expect(action).toBe("read");
  });

  it("validates job id is present", async () => {
    const { req, res } = createMocks({
      method: "GET",
      query: {},
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(400);
    expect(JSON.parse(res._getData())).toEqual({
      error: "Job id is required",
    });
  });

  it("handles array query parameter", async () => {
    mockGetJob.mockResolvedValueOnce(null);

    const { req, res } = createMocks({
      method: "GET",
      query: { id: ["job_123", "job_456"] }, // Array format
    });

    await handler(req, res);

    // Should use first element
    expect(mockGetJob).toHaveBeenCalledWith("job_123");
  });

  it("returns 404 when job not found", async () => {
    mockGetJob.mockResolvedValueOnce(null);

    const { req, res } = createMocks({
      method: "GET",
      query: { id: "job_nonexistent" },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(404);
    expect(JSON.parse(res._getData())).toEqual({ error: "Not found" });
  });

  it("returns 404 when job belongs to different org (cross-org protection)", async () => {
    mockGetJob.mockResolvedValueOnce({
      id: "job_123",
      orgId: "org_different",
      kind: "ingest",
      status: "success",
    });

    const { req, res } = createMocks({
      method: "GET",
      query: { id: "job_123" },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(404);
    expect(JSON.parse(res._getData())).toEqual({ error: "Not found" });
  });

  it("returns job without artifacts for non-report jobs", async () => {
    mockGetJob.mockResolvedValueOnce({
      id: "job_123",
      orgId: "org_456",
      kind: "ingest",
      status: "success",
      refId: "upload:789",
      createdAt: "2025-01-01T00:00:00Z",
      updatedAt: "2025-01-01T00:05:00Z",
    });

    const { req, res } = createMocks({
      method: "GET",
      query: { id: "job_123" },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const response = JSON.parse(res._getData());
    expect(response.job.id).toBe("job_123");
    expect(response.artifacts).toBeNull();
  });

  it("loads artifacts for report_export jobs", async () => {
    mockGetJob.mockResolvedValueOnce({
      id: "job_456",
      orgId: "org_456",
      kind: "report_export",
      status: "success",
      refId: "report:report_789",
      createdAt: "2025-01-01T00:00:00Z",
      updatedAt: "2025-01-01T00:05:00Z",
    });

    mockQuery.mockResolvedValueOnce({
      rowCount: 1,
      rows: [
        {
          id: "report_789",
          pdf_path: "/reports/report_789.pdf",
          xlsx_path: "/reports/report_789.xlsx",
          created_at: new Date("2025-01-01T00:00:00Z"),
        },
      ],
    });

    const { req, res } = createMocks({
      method: "GET",
      query: { id: "job_456" },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const response = JSON.parse(res._getData());
    expect(response.job.id).toBe("job_456");
    expect(response.artifacts).toEqual({
      id: "report_789",
      pdfPath: "/reports/report_789.pdf",
      xlsxPath: "/reports/report_789.xlsx",
      createdAt: "2025-01-01T00:00:00.000Z",
    });

    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining("SELECT id, pdf_path, xlsx_path, created_at"),
      ["report_789", "org_456"]
    );
  });

  it("handles missing artifacts gracefully", async () => {
    mockGetJob.mockResolvedValueOnce({
      id: "job_789",
      orgId: "org_456",
      kind: "report_export",
      status: "success",
      refId: "report:report_missing",
    });

    mockQuery.mockResolvedValueOnce({
      rowCount: 0,
      rows: [],
    });

    const { req, res } = createMocks({
      method: "GET",
      query: { id: "job_789" },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const response = JSON.parse(res._getData());
    expect(response.artifacts).toBeNull();
  });

  it("ignores invalid refId formats", async () => {
    mockGetJob.mockResolvedValueOnce({
      id: "job_999",
      orgId: "org_456",
      kind: "report_export",
      status: "success",
      refId: "invalid_format", // Missing "report:" prefix
    });

    const { req, res } = createMocks({
      method: "GET",
      query: { id: "job_999" },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const response = JSON.parse(res._getData());
    expect(response.artifacts).toBeNull();
    expect(mockQuery).not.toHaveBeenCalled();
  });
});
