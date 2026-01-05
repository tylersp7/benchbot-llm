import handler from "../../pages/api/maintenance/run-forecast-accuracy";
import { createMocks } from "node-mocks-http";

jest.mock("../../lib/ingest/accuracy", () => ({
  __esModule: true,
  processForecastAccuracy: jest.fn(),
}));

jest.mock(
  "@/lib/server/job-ledger",
  () => ({
    __esModule: true,
    createJob: jest.fn(),
    updateJobStatus: jest.fn(),
  }),
  { virtual: true }
);

const { processForecastAccuracy } = jest.requireMock(
  "../../lib/ingest/accuracy"
) as {
  processForecastAccuracy: jest.Mock;
};

const { createJob, updateJobStatus } = jest.requireMock(
  "@/lib/server/job-ledger"
) as {
  createJob: jest.Mock;
  updateJobStatus: jest.Mock;
};

jest.mock(
  "@/lib/logger",
  () => ({
    __esModule: true,
    alertOps: jest.fn(),
  }),
  { virtual: true }
);

describe("maintenance forecast accuracy endpoint", () => {
  beforeEach(() => {
    (processForecastAccuracy as jest.Mock).mockReset();
    (createJob as jest.Mock).mockReset();
    (updateJobStatus as jest.Mock).mockReset();
  });

  it("rejects unauthorized requests", async () => {
    process.env.MAINTENANCE_API_KEY = "secret";
    const { req, res } = createMocks({ method: "POST" });
    await handler(req as any, res as any);
    expect(res._getStatusCode()).toBe(401);
  });

  it("runs accuracy job and records success", async () => {
    process.env.MAINTENANCE_API_KEY = "secret";
    (processForecastAccuracy as jest.Mock).mockResolvedValue({
      processed: 2,
      completed: 2,
      skipped: 0,
    });
    (createJob as jest.Mock).mockResolvedValue({ id: "job-acc" });

    const { req, res } = createMocks({
      method: "POST",
      headers: { Authorization: "Bearer secret" },
    });

    await handler(req as any, res as any);

    expect(createJob).toHaveBeenCalled();
    expect(processForecastAccuracy).toHaveBeenCalled();
    expect(updateJobStatus).toHaveBeenCalledWith(
      expect.objectContaining({ status: "success" })
    );
    expect(res._getStatusCode()).toBe(200);
  });
});
