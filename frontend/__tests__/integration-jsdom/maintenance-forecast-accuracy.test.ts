import handler from "../../pages/api/maintenance/run-forecast-accuracy";
import { createMocks } from "node-mocks-http";

jest.mock("../../lib/ingest/accuracy", () => ({
  processForecastAccuracy: jest.fn(),
}));

jest.mock("../../lib/db/job-ledger", () => ({
  createJob: jest.fn(),
  updateJobStatus: jest.fn(),
}));

import { processForecastAccuracy } from "../../lib/ingest/accuracy";
import { createJob, updateJobStatus } from "../../lib/db/job-ledger";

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
    (processForecastAccuracy as jest.Mock).mockResolvedValue({ processed: 2, completed: 2, skipped: 0 });
    (createJob as jest.Mock).mockResolvedValue({ id: "job-acc" });

    const { req, res } = createMocks({
      method: "POST",
      headers: { Authorization: "Bearer secret" },
    });

    await handler(req as any, res as any);

    expect(createJob).toHaveBeenCalled();
    expect(processForecastAccuracy).toHaveBeenCalled();
    expect(updateJobStatus).toHaveBeenCalledWith(expect.objectContaining({ status: "success" }));
    expect(res._getStatusCode()).toBe(200);
  });
});
