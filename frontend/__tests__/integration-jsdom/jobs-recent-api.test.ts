import handler from "../../pages/api/jobs/recent";
import { createMocks } from "node-mocks-http";

jest.mock(
  "@/lib/server/auth",
  () => ({
    authenticateApiRequest: jest.fn(),
  }),
  { virtual: true }
);

jest.mock(
  "@/lib/server/authz",
  () => ({
    requireAccess: jest.fn(),
  }),
  { virtual: true }
);

jest.mock(
  "@/lib/server/job-ledger",
  () => ({
    listJobs: jest.fn(),
  }),
  { virtual: true }
);

const { authenticateApiRequest } = jest.requireMock("@/lib/server/auth") as {
  authenticateApiRequest: jest.Mock;
};
const { requireAccess } = jest.requireMock("@/lib/server/authz") as {
  requireAccess: jest.Mock;
};
const { listJobs } = jest.requireMock("@/lib/server/job-ledger") as {
  listJobs: jest.Mock;
};

const mockAuth = authenticateApiRequest as jest.Mock;
const mockRequireAccess = requireAccess as jest.Mock;

describe("jobs/recent API", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAuth.mockResolvedValue({
      orgId: "org_1",
      userId: "user_1",
      role: "VIEWER",
    });
    mockRequireAccess.mockResolvedValue(undefined);
    listJobs.mockReset();
  });

  it("rejects non-GET requests", async () => {
    const { req, res } = createMocks({ method: "POST" });
    await handler(req as any, res as any);
    expect(res._getStatusCode()).toBe(405);
  });

  it("returns serialized jobs", async () => {
    (listJobs as jest.Mock).mockResolvedValue([
      {
        id: "job_1",
        orgId: "org_1",
        kind: "ingest",
        refId: "upload:1",
        status: "success",
        createdAt: new Date("2025-01-01").toISOString(),
        updatedAt: new Date("2025-01-01T00:05:00Z").toISOString(),
        payload: { inserted: 5 },
      },
    ]);

    const { req, res } = createMocks({ method: "GET" });
    await handler(req as any, res as any);

    expect(res._getStatusCode()).toBe(200);
    const payload = JSON.parse(res._getData());
    expect(payload.jobs).toHaveLength(1);
    expect(listJobs).toHaveBeenCalledWith("org_1", undefined, 10);
    expect(mockRequireAccess).toHaveBeenCalledWith(
      expect.objectContaining({ orgId: "org_1" }),
      "job",
      "read",
      expect.objectContaining({
        fallbackRoles: expect.arrayContaining(["VIEWER"]),
      })
    );
  });
});
