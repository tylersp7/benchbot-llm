import handler from "../../pages/api/jobs/recent";
import { createMocks } from "node-mocks-http";

jest.mock(
  "@/lib/db/job-ledger",
  () => ({
    listJobs: jest.fn(),
  }),
  { virtual: true }
);

jest.mock(
  "@/lib/db/tenancy",
  () => ({
    resolveOrgContext: jest.fn(() => ({ orgId: "org_1", userId: "user_1" })),
    handleOrgContextError: jest.fn(),
  }),
  { virtual: true }
);

const { listJobs } = jest.requireMock("@/lib/db/job-ledger") as {
  listJobs: jest.Mock;
};

describe("jobs/recent API", () => {
  beforeEach(() => {
    (listJobs as jest.Mock).mockReset();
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
  });
});
