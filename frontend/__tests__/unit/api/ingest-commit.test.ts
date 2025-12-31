import { createMocks } from "node-mocks-http";
import handler from "../../../pages/api/ingest/commit";
import { authenticateApiRequest } from "../../../lib/server/auth";
import { requireAccess, logAudit } from "../../../lib/server/authz";
import { ingestForecastReport } from "../../../lib/ingest/orchestrator";

jest.mock("../../../lib/server/auth", () => ({
  authenticateApiRequest: jest.fn(),
}));

jest.mock("../../../lib/server/authz", () => ({
  requireAccess: jest.fn(),
  logAudit: jest.fn(),
}));

jest.mock("../../../lib/ingest/orchestrator", () => ({
  ingestForecastReport: jest.fn(),
}));

const mockAuth = authenticateApiRequest as jest.Mock;
const mockRequireAccess = requireAccess as jest.Mock;
const mockLogAudit = logAudit as jest.Mock;
const mockIngest = ingestForecastReport as jest.Mock;

describe("/api/ingest/commit", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAuth.mockResolvedValue({
      userId: "user_123",
      orgId: "org_456",
      role: "ADMIN",
    });
    mockRequireAccess.mockResolvedValue(undefined);
    mockLogAudit.mockResolvedValue(undefined);
  });

  it("rejects non-POST methods", async () => {
    const { req, res } = createMocks({
      method: "GET",
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(405);
    expect(res.getHeader("Allow")).toBe("POST");
  });

  it("requires authentication", async () => {
    mockAuth.mockRejectedValueOnce({ status: 401, message: "Unauthorized" });

    const { req, res } = createMocks({
      method: "POST",
      body: { uploadId: "upload_123" },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(401);
    expect(JSON.parse(res._getData())).toEqual({ error: "Unauthorized" });
  });

  it("requires policy access to ingest.write", async () => {
    mockRequireAccess.mockRejectedValueOnce({
      status: 403,
      message: "Forbidden",
    });

    const { req, res } = createMocks({
      method: "POST",
      body: { uploadId: "upload_123" },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(403);
    const [accessCtx, resource, action] = mockRequireAccess.mock.calls[0] ?? [];
    expect(accessCtx).toEqual(expect.objectContaining({ orgId: "org_456" }));
    expect(resource).toBe("ingest");
    expect(action).toBe("write");
  });

  it("validates uploadId is present", async () => {
    const { req, res } = createMocks({
      method: "POST",
      body: {},
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(400);
    expect(JSON.parse(res._getData())).toEqual({
      error: "uploadId is required",
    });
  });

  it("validates uploadId is non-empty string", async () => {
    const { req, res } = createMocks({
      method: "POST",
      body: { uploadId: "" },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(400);
    expect(JSON.parse(res._getData())).toEqual({
      error: "uploadId is required",
    });
  });

  it("successfully ingests data and logs audit", async () => {
    mockIngest.mockResolvedValueOnce({
      inserted: 100,
      updated: 50,
      forecastRun: { id: "fr_123" },
    });

    const { req, res } = createMocks({
      method: "POST",
      body: {
        uploadId: "upload_123",
        clientSlug: "acme-corp",
      },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    expect(mockIngest).toHaveBeenCalledWith({
      orgId: "org_456",
      uploadId: "upload_123",
      userId: "user_123",
      clientSlug: "acme-corp",
    });

    expect(mockLogAudit).toHaveBeenCalledWith({
      orgId: "org_456",
      userId: "user_123",
      action: "ingest.commit",
      resource: "upload",
      refId: "upload_123",
      meta: {
        clientSlug: "acme-corp",
        recordsInserted: 100,
        recordsUpdated: 50,
      },
    });

    const response = JSON.parse(res._getData());
    expect(response.inserted).toBe(100);
    expect(response.updated).toBe(50);
  });

  it("handles ingestion errors gracefully", async () => {
    mockIngest.mockRejectedValueOnce(new Error("Database connection failed"));

    const { req, res } = createMocks({
      method: "POST",
      body: { uploadId: "upload_123" },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(500);
    expect(JSON.parse(res._getData())).toEqual({
      error: "Ingestion pipeline failed",
    });
  });

  it("works with optional clientSlug", async () => {
    mockIngest.mockResolvedValueOnce({
      recordsProcessed: 100,
    });

    const { req, res } = createMocks({
      method: "POST",
      body: { uploadId: "upload_456" },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    expect(mockIngest).toHaveBeenCalledWith({
      orgId: "org_456",
      uploadId: "upload_456",
      userId: "user_123",
      clientSlug: undefined,
    });
  });
});
