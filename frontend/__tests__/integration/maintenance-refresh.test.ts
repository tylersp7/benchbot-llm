import handler from "../../pages/api/maintenance/refresh-metrics";
import { createMocks } from "node-mocks-http";

const withPgClientMock = jest.fn();
const createJobMock = jest.fn();
const updateJobStatusMock = jest.fn();

jest.mock("../../lib/db/client", () => ({
  withPgClient: jest.fn((callback: any) => withPgClientMock(callback)),
}));

jest.mock("../../lib/db/job-ledger", () => ({
  createJob: jest.fn((...args) => createJobMock(...args)),
  updateJobStatus: jest.fn((...args) => updateJobStatusMock(...args)),
}));

describe("maintenance refresh endpoint", () => {
  beforeEach(() => {
    withPgClientMock.mockReset();
    createJobMock.mockReset();
    updateJobStatusMock.mockReset();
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
    createJobMock.mockResolvedValue({ id: "job-1" });
    withPgClientMock.mockImplementation(async (callback: any) => {
      await callback({ query: jest.fn().mockResolvedValue({ rows: [] }) });
    });

    const { req, res } = createMocks({
      method: "POST",
      headers: { Authorization: "Bearer secret" },
    });

    await handler(req as any, res as any);

    expect(createJobMock).toHaveBeenCalledWith(expect.objectContaining({ kind: "refresh_kpi_matviews" }));
    expect(updateJobStatusMock).toHaveBeenCalledWith(expect.objectContaining({ status: "success" }));
    expect(res._getStatusCode()).toBe(200);
  });
});
