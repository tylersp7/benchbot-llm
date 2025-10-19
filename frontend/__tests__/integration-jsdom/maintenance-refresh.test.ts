import handler from "../../pages/api/maintenance/refresh-metrics";
import { createMocks } from "node-mocks-http";

jest.mock(
  "@/lib/db/client",
  () => ({
    withPgClient: jest.fn(),
  }),
  { virtual: true }
);

jest.mock(
  "@/lib/db/job-ledger",
  () => ({
    createJob: jest.fn(),
    updateJobStatus: jest.fn(),
  }),
  { virtual: true }
);

jest.mock(
  "@/lib/logger",
  () => ({
    alertOps: jest.fn(),
  }),
  { virtual: true }
);

const { withPgClient } = jest.requireMock("@/lib/db/client") as {
  withPgClient: jest.Mock;
};
const { createJob, updateJobStatus } = jest.requireMock("@/lib/db/job-ledger") as {
  createJob: jest.Mock;
  updateJobStatus: jest.Mock;
};
const { alertOps } = jest.requireMock("@/lib/logger") as {
  alertOps: jest.Mock;
};

describe("maintenance refresh endpoint", () => {
  beforeEach(() => {
    (withPgClient as jest.Mock).mockReset();
    (createJob as jest.Mock).mockReset();
    (updateJobStatus as jest.Mock).mockReset();
  });

  it("rejects non-POST methods", async () => {
    const { req, res } = createMocks({ method: "GET" });
    await handler(req as any, res as any);
    expect(res._getStatusCode()).toBe(405);
  });

  it("rejects unauthorized requests", async () => {
    process.env.MAINTENANCE_API_KEY = "secret";
    const { req, res } = createMocks({ method: "POST" });
    await handler(req as any, res as any);
    expect(res._getStatusCode()).toBe(401);
  });

  it("executes refresh and logs job", async () => {
    process.env.MAINTENANCE_API_KEY = "secret";
    (createJob as jest.Mock).mockResolvedValue({ id: "job-1" });
    (withPgClient as jest.Mock).mockImplementation(async (callback: any) => {
      await callback({ query: jest.fn().mockResolvedValue({ rows: [] }) });
    });

    const { req, res } = createMocks({
      method: "POST",
      headers: { Authorization: "Bearer secret" },
    });

    await handler(req as any, res as any);

    expect(createJob).toHaveBeenCalledWith(expect.objectContaining({ kind: "refresh_kpi_matviews" }));
    expect(updateJobStatus).toHaveBeenCalledWith(expect.objectContaining({ status: "success" }));
    expect(res._getStatusCode()).toBe(200);
  });
});
