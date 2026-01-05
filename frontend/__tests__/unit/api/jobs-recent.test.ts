import { createMocks } from "node-mocks-http";
import handler from "../../../pages/api/jobs/recent";
import { authenticateApiRequest } from "../../../lib/server/auth";
import { requireAccess } from "../../../lib/server/authz";
import { listJobs } from "../../../lib/server/job-ledger";

jest.mock("../../../lib/server/auth", () => ({
  authenticateApiRequest: jest.fn(),
}));

jest.mock("../../../lib/server/authz", () => ({
  requireAccess: jest.fn(),
}));

jest.mock("../../../lib/server/job-ledger", () => ({
  listJobs: jest.fn(),
}));

const mockAuth = authenticateApiRequest as jest.Mock;
const mockRequireAccess = requireAccess as jest.Mock;
const mockListJobs = listJobs as jest.Mock;

describe("/api/jobs/recent", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAuth.mockResolvedValue({
      userId: "user_123",
      orgId: "org_456",
      role: "VIEWER",
    });
    mockRequireAccess.mockResolvedValue(undefined);
    mockListJobs.mockResolvedValue([]);
  });

  it("rejects non-GET methods", async () => {
    const { req, res } = createMocks({
      method: "POST",
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(405);
    expect(res.getHeader("Allow")).toBe("GET");
  });

  it("requires authentication", async () => {
    mockAuth.mockRejectedValueOnce({ status: 401, message: "Unauthorized" });

    const { req, res } = createMocks({
      method: "GET",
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
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(403);
    const [accessCtx, resource, action] = mockRequireAccess.mock.calls[0] ?? [];
    expect(accessCtx).toEqual(expect.objectContaining({ orgId: "org_456" }));
    expect(resource).toBe("job");
    expect(action).toBe("read");
  });

  it("uses default limit of 10 when not specified", async () => {
    const mockJobs = [
      { id: "job_1", kind: "ingest", status: "success" },
      { id: "job_2", kind: "report_export", status: "queued" },
    ];
    mockListJobs.mockResolvedValueOnce(mockJobs);

    const { req, res } = createMocks({
      method: "GET",
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    expect(mockListJobs).toHaveBeenCalledWith("org_456", undefined, 10);

    const response = JSON.parse(res._getData());
    expect(response.jobs).toEqual(mockJobs);
  });

  it("accepts custom limit parameter", async () => {
    mockListJobs.mockResolvedValueOnce([]);

    const { req, res } = createMocks({
      method: "GET",
      query: { limit: "5" },
    });

    await handler(req, res);

    expect(mockListJobs).toHaveBeenCalledWith("org_456", undefined, 5);
  });

  it("treats zero as invalid and uses default of 10", async () => {
    mockListJobs.mockResolvedValueOnce([]);

    const { req, res } = createMocks({
      method: "GET",
      query: { limit: "0" },
    });

    await handler(req, res);

    // Zero is falsy, so || 10 kicks in
    expect(mockListJobs).toHaveBeenCalledWith("org_456", undefined, 10);
  });

  it("enforces maximum limit of 25", async () => {
    mockListJobs.mockResolvedValueOnce([]);

    const { req, res } = createMocks({
      method: "GET",
      query: { limit: "100" },
    });

    await handler(req, res);

    expect(mockListJobs).toHaveBeenCalledWith("org_456", undefined, 25);
  });

  it("handles array query parameter", async () => {
    mockListJobs.mockResolvedValueOnce([]);

    const { req, res } = createMocks({
      method: "GET",
      query: { limit: ["15", "20"] }, // Array format
    });

    await handler(req, res);

    // Should use first element
    expect(mockListJobs).toHaveBeenCalledWith("org_456", undefined, 15);
  });

  it("defaults to 10 for invalid limit values", async () => {
    mockListJobs.mockResolvedValueOnce([]);

    const { req, res } = createMocks({
      method: "GET",
      query: { limit: "invalid" },
    });

    await handler(req, res);

    expect(mockListJobs).toHaveBeenCalledWith("org_456", undefined, 10);
  });

  it("returns empty array when no jobs exist", async () => {
    mockListJobs.mockResolvedValueOnce([]);

    const { req, res } = createMocks({
      method: "GET",
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const response = JSON.parse(res._getData());
    expect(response.jobs).toEqual([]);
  });

  it("handles database errors gracefully", async () => {
    mockListJobs.mockRejectedValueOnce(
      new Error("Database connection timeout")
    );

    const { req, res } = createMocks({
      method: "GET",
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(500);
    expect(JSON.parse(res._getData())).toEqual({
      error: "Failed to load job ledger",
    });
  });

  it("only returns jobs for authenticated user's org", async () => {
    const mockJobs = [
      { id: "job_1", orgId: "org_456", kind: "ingest", status: "success" },
      {
        id: "job_2",
        orgId: "org_456",
        kind: "report_export",
        status: "queued",
      },
    ];
    mockListJobs.mockResolvedValueOnce(mockJobs);

    const { req, res } = createMocks({
      method: "GET",
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    // Verify orgId is passed to listJobs
    expect(mockListJobs).toHaveBeenCalledWith("org_456", undefined, 10);
  });
});
