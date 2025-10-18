import handler from "../../pages/api/maintenance/run-forecast-accuracy";
import { createMocks } from "node-mocks-http";

const processForecastAccuracyMock = jest.fn();
const createJobMock = jest.fn();
const updateJobStatusMock = jest.fn();

jest.mock("../../lib/ingest/accuracy", () => ({
  processForecastAccuracy: jest.fn((...args) => processForecastAccuracyMock(...args)),
}));

jest.mock("../../lib/db/job-ledger", () => ({
  createJob: jest.fn((...args) => createJobMock(...args)),
  updateJobStatus: jest.fn((...args) => updateJobStatusMock(...args)),
}));

describe("maintenance forecast accuracy endpoint", () => {
  beforeEach(() => {
    processForecastAccuracyMock.mockReset();
    createJobMock.mockReset();
    updateJobStatusMock.mockReset();
  });

  it("rejects unauthorized requests", async () => {
    process.env.MAINTENANCE_API_KEY = "secret";
    const { req, res } = createMocks({ method: "POST" });
    await handler(req as any, res as any);
    expect(res._getStatusCode()).toBe(401);
  });

  it("runs accuracy job and records success", async () => {
    process.env.MAINTENANCE_API_KEY = "secret";
    processForecastAccuracyMock.mockResolvedValue({ processed: 2, completed: 2, skipped: 0 });
    createJobMock.mockResolvedValue({ id: "job-acc" });

    const { req, res } = createMocks({
      method: "POST",
      headers: { Authorization: "Bearer secret" },
    });

    await handler(req as any, res as any);

    expect(createJobMock).toHaveBeenCalled();
    expect(processForecastAccuracyMock).toHaveBeenCalled();
    expect(updateJobStatusMock).toHaveBeenCalledWith(expect.objectContaining({ status: "success" }));
    expect(res._getStatusCode()).toBe(200);
  });
});
