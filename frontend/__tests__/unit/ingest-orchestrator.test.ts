import { ingestForecastReport } from "../../lib/ingest/orchestrator";

const queryMock = jest.fn();
const ensureOrgAndUserMock = jest.fn();
const buildForecastRunsMock = jest.fn();
const saveSnapshotMock = jest.fn();
const createJobMock = jest.fn();
const updateJobStatusMock = jest.fn();

jest.mock("../../lib/db/client", () => ({
  __esModule: true,
  withPgClient: jest.fn(async (callback: any) => {
    const client = { query: queryMock };
    return callback(client);
  }),
}));

jest.mock("../../lib/db/identity", () => ({
  ensureOrgAndUser: jest.fn((...args) => ensureOrgAndUserMock(...args)),
}));

jest.mock("../../lib/ingest/forecast", () => ({
  buildForecastRunsForWindow: jest.fn((...args) => buildForecastRunsMock(...args)),
}));

jest.mock("../../lib/db/reports", () => ({
  saveReportSnapshot: jest.fn((...args) => saveSnapshotMock(...args)),
}));

jest.mock("../../lib/db/job-ledger", () => ({
  createJob: jest.fn((...args) => createJobMock(...args)),
  updateJobStatus: jest.fn((...args) => updateJobStatusMock(...args)),
}));

describe("ingestForecastReport", () => {
  beforeEach(() => {
    queryMock.mockReset();
    ensureOrgAndUserMock.mockReset();
    buildForecastRunsMock.mockReset();
    saveSnapshotMock.mockReset();
    createJobMock.mockReset();
    updateJobStatusMock.mockReset();
  });

  it("runs merge, dq rules, matview refresh, and logs jobs", async () => {
    queryMock.mockImplementation(sql => {
      if (typeof sql === "string" && sql.includes("SELECT * FROM merge_upload")) {
        return Promise.resolve({
          rows: [
            {
              inserted_count: 5,
              updated_count: 1,
              period_start: "2025-01-01",
              period_end: "2025-01-07",
            },
          ],
        });
      }
      if (typeof sql === "string" && sql.includes("SUM(spend")) {
        return Promise.resolve({ rows: [{ metric: "spend", value: "1000" }] });
      }
      if (typeof sql === "string" && sql.includes("apply_dq_rules")) {
        return Promise.resolve({ rows: [] });
      }
      if (typeof sql === "string" && sql.includes("refresh_kpi_matviews_concurrently")) {
        return Promise.resolve({ rows: [] });
      }
      return Promise.resolve({ rows: [] });
    });

    buildForecastRunsMock.mockResolvedValue([{ runId: "run_1", metric: "spend" }]);
    saveSnapshotMock.mockResolvedValue({ id: "report_1", createdAt: new Date("2025-01-08") });
    createJobMock.mockResolvedValueOnce({ id: "job_ingest" });
    createJobMock.mockResolvedValueOnce({ id: "job_report" });

    const result = await ingestForecastReport({
      orgId: "org_1",
      uploadId: "upload_1",
      userId: "user_1",
      clientSlug: "client-1",
    });

    expect(ensureOrgAndUserMock).toHaveBeenCalled();
    expect(queryMock).toHaveBeenCalledWith(expect.stringContaining("apply_dq_rules"), ["org_1", "2025-01-01", "2025-01-07"]);
    expect(queryMock).toHaveBeenCalledWith(expect.stringContaining("refresh_kpi_matviews_concurrently"));
    expect(buildForecastRunsMock).toHaveBeenCalled();
    expect(saveSnapshotMock).toHaveBeenCalled();
    expect(result.status).toBe("ok");
    expect(updateJobStatusMock).toHaveBeenCalledWith(expect.objectContaining({ jobId: "job_ingest", status: "success" }));
    expect(updateJobStatusMock).toHaveBeenCalledWith(expect.objectContaining({ jobId: "job_report", status: "success" }));
  });
});
