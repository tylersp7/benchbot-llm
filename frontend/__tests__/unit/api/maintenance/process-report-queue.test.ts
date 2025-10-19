import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { createMocks } from "node-mocks-http";

jest.mock("../../../../lib/db/job-ledger", () => ({
  takeQueuedJob: jest.fn(),
  updateJobStatus: jest.fn(),
}));

jest.mock("../../../../lib/db/reports", () => ({
  saveReportSnapshot: jest.fn(),
}));

jest.mock("../../../../lib/external/signals-db", () => ({
  linkRunsToReport: jest.fn(),
}));

jest.mock("../../../../lib/db/client", () => ({
  withRetry: (fn: any) => fn(),
}));

import { takeQueuedJob, updateJobStatus, type JobRecord } from "../../../../lib/db/job-ledger";
import { saveReportSnapshot } from "../../../../lib/db/reports";
import { linkRunsToReport } from "../../../../lib/external/signals-db";
import handler from "../../../../pages/api/maintenance/process-report-queue";

const mockTakeQueuedJob = takeQueuedJob as jest.Mock;
const mockUpdateJobStatus = updateJobStatus as jest.Mock;
const mockSaveSnapshot = saveReportSnapshot as jest.Mock;
const mockLinkRuns = linkRunsToReport as jest.Mock;

const baseReport = {
  client_name: "Client",
  period_dates: { current: "2025-01-07", previous: "2024-12-31" },
  high_level: [{ label: "Spend", current: 100, previous: 90 }],
};

const buildJob = (overrides: Partial<JobRecord> = {}): JobRecord => ({
  id: "job_1",
  orgId: "org_1",
  kind: "report_export",
  refId: "report:rpt_1",
  status: "queued",
  payload: { report: baseReport, userId: "user_1", externalRunIds: ["run_1"] },
  errorMessage: null,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  ...overrides,
});

const invoke = async (method = "POST", headers: Record<string, string> = {}) => {
  const { req, res } = createMocks({ method, headers });
  await handler(req, res);
  return res;
};

describe("/api/maintenance/process-report-queue", () => {
  const AUTH = "Bearer secret";

  beforeEach(() => {
    process.env.MAINTENANCE_API_KEY = "secret";
  });

  afterEach(() => {
    jest.resetAllMocks();
    delete process.env.MAINTENANCE_API_KEY;
  });

  it("denies unauthorized requests", async () => {
    const res = await invoke("POST");
    expect(res._getStatusCode()).toBe(401);
  });

  it("returns when no jobs are queued", async () => {
    mockTakeQueuedJob.mockResolvedValueOnce(null);

    const res = await invoke("POST", { authorization: AUTH });
    expect(res._getStatusCode()).toBe(200);
    expect(JSON.parse(res._getData()).processed).toEqual([]);
  });

  it("processes a queued job successfully", async () => {
    mockTakeQueuedJob.mockResolvedValueOnce(buildJob());
    mockTakeQueuedJob.mockResolvedValueOnce(null);
    mockSaveSnapshot.mockResolvedValue({ id: "snapshot_1", createdAt: new Date() });

    const res = await invoke("POST", { authorization: AUTH });
    expect(res._getStatusCode()).toBe(200);
    expect(mockSaveSnapshot).toHaveBeenCalledTimes(1);
    expect(mockLinkRuns).toHaveBeenCalledWith("snapshot_1", ["run_1"]);
    expect(mockUpdateJobStatus).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: "success" })
    );
  });

  it("marks job as error when snapshot fails", async () => {
    mockTakeQueuedJob.mockResolvedValueOnce(buildJob({ id: "job_fail" }));
    mockTakeQueuedJob.mockResolvedValueOnce(null);
    mockSaveSnapshot.mockRejectedValue(new Error("db failure"));

    const res = await invoke("POST", { authorization: AUTH });
    expect(res._getStatusCode()).toBe(207);
    expect(mockUpdateJobStatus).toHaveBeenCalledWith(
      expect.objectContaining({ jobId: "job_fail", status: "error" })
    );
  });
});
