import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from "@jest/globals";
import { createMocks, RequestMethod } from "node-mocks-http";

jest.mock("../../../../lib/server/job-ledger", () => ({
  takeQueuedJob: jest.fn(),
  updateJobStatus: jest.fn(),
}));

jest.mock("../../../../lib/server/reports", () => ({
  saveReportSnapshot: jest.fn(),
}));

jest.mock("../../../../lib/external/signals-db", () => ({
  linkRunsToReport: jest.fn(),
}));

jest.mock("../../../../lib/server/db", () => ({
  withRetry: (fn: any) => fn(),
}));

jest.mock("../../../../lib/analytics", () => ({
  trackServerEvent: jest.fn(),
}));

jest.mock("../../../../lib/logger", () => ({
  createLogger: () => ({
    info: jest.fn(),
    error: jest.fn(),
  }),
  alertOps: jest.fn(),
}));

jest.mock("../../../../lib/worker-lock", () => ({
  acquireLock: jest.fn(),
  releaseLock: jest.fn(),
}));

import {
  takeQueuedJob,
  updateJobStatus,
  type JobRecord,
} from "../../../../lib/server/job-ledger";
import { saveReportSnapshot } from "../../../../lib/server/reports";
import { linkRunsToReport } from "../../../../lib/external/signals-db";
import handler, {
  runReportQueueBatch,
} from "../../../../pages/api/maintenance/process-report-queue";
import { trackServerEvent } from "../../../../lib/analytics";
import { alertOps } from "../../../../lib/logger";
import { acquireLock, releaseLock } from "../../../../lib/worker-lock";

const mockTakeQueuedJob = takeQueuedJob as jest.Mock;
const mockUpdateJobStatus = updateJobStatus as jest.Mock;
const mockSaveSnapshot = saveReportSnapshot as jest.Mock;
const mockLinkRuns = linkRunsToReport as jest.Mock;
const mockTrackServerEvent = trackServerEvent as jest.Mock;
const mockAlertOps = alertOps as jest.Mock;
const mockAcquireLock = acquireLock as jest.Mock;
const mockReleaseLock = releaseLock as jest.Mock;

const baseReport = {
  client_name: "Client",
  period_dates: { current: "2025-01-07", previous: "2024-12-31" },
  high_level: [{ label: "Spend", current: 100, previous: 90 }],
};

const buildJob = (overrides: Partial<JobRecord> = {}): JobRecord => ({
  id: "job_1",
  orgId: "org_1",
  kind: "report_export",
  refId: "report:3f4c2d2a-7a49-4a9d-9e41-b9c3a9d0e9b2",
  status: "queued",
  payload: { report: baseReport, userId: "user_1", externalRunIds: ["run_1"] },
  errorMessage: null,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  ...overrides,
});

const invoke = async (
  method: RequestMethod = "POST",
  headers: Record<string, string> = {}
) => {
  const { req, res } = createMocks({ method, headers });
  await handler(req, res);
  return res;
};

describe("/api/maintenance/process-report-queue", () => {
  const AUTH = "Bearer secret";

  beforeEach(() => {
    process.env.MAINTENANCE_API_KEY = "secret";
    mockAcquireLock.mockResolvedValue(true);
  });

  afterEach(() => {
    jest.resetAllMocks();
    delete process.env.MAINTENANCE_API_KEY;
    delete process.env.REPORT_WORKER_BATCH;
    delete process.env.WORKER_MAX_CONCURRENCY;
    mockAcquireLock.mockResolvedValue(true);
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
    mockSaveSnapshot.mockResolvedValue({
      id: "snapshot_1",
      createdAt: new Date(),
    });

    const res = await invoke("POST", { authorization: AUTH });
    expect(res._getStatusCode()).toBe(200);
    expect(mockSaveSnapshot).toHaveBeenCalledTimes(1);
    expect(mockLinkRuns).toHaveBeenCalledWith("snapshot_1", ["run_1"]);
    expect(mockUpdateJobStatus).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: "success" })
    );
    expect(mockTrackServerEvent).toHaveBeenCalledWith(
      "report_snapshot_succeeded",
      expect.objectContaining({ jobId: "job_1", reportId: "snapshot_1" })
    );
    expect(mockReleaseLock).toHaveBeenCalledWith("job:job_1");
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
    expect(mockTrackServerEvent).toHaveBeenCalledWith(
      "report_snapshot_failed",
      expect.objectContaining({ jobId: "job_fail" })
    );
    expect(mockReleaseLock).toHaveBeenCalledWith("job:job_fail");
  });

  it("processes multiple jobs respecting concurrency limits", async () => {
    process.env.REPORT_WORKER_BATCH = "2";
    process.env.WORKER_MAX_CONCURRENCY = "2";

    const jobA = buildJob({ id: "job_A" });
    const jobB = buildJob({ id: "job_B" });

    mockTakeQueuedJob
      .mockResolvedValueOnce(jobA)
      .mockResolvedValueOnce(jobB)
      .mockResolvedValueOnce(null);

    const snapshot = { id: "snapshot", createdAt: new Date() };
    mockSaveSnapshot
      .mockResolvedValueOnce({ ...snapshot, id: "snap_A" })
      .mockResolvedValueOnce({ ...snapshot, id: "snap_B" });

    const res = await invoke("POST", { authorization: AUTH });
    expect(res._getStatusCode()).toBe(200);
    expect(mockSaveSnapshot).toHaveBeenCalledTimes(2);
    expect(mockUpdateJobStatus).toHaveBeenCalledWith(
      expect.objectContaining({ jobId: "job_A", status: "success" })
    );
    expect(mockUpdateJobStatus).toHaveBeenCalledWith(
      expect.objectContaining({ jobId: "job_B", status: "success" })
    );
    expect(mockTrackServerEvent).toHaveBeenCalledWith(
      "job_duration_observed",
      expect.objectContaining({ jobId: "job_A", kind: "report_export" })
    );
    expect(mockTrackServerEvent).toHaveBeenCalledWith(
      "job_duration_observed",
      expect.objectContaining({ jobId: "job_B", kind: "report_export" })
    );
    expect(mockReleaseLock).toHaveBeenCalledWith("job:job_A");
    expect(mockReleaseLock).toHaveBeenCalledWith("job:job_B");
  });
});

describe("runReportQueueBatch utility", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAcquireLock.mockResolvedValue(true);
  });

  afterEach(() => {
    jest.resetAllMocks();
  });

  it("returns processed job ids on success", async () => {
    mockTakeQueuedJob
      .mockResolvedValueOnce(buildJob({ id: "job_success" }))
      .mockResolvedValueOnce(null);
    mockSaveSnapshot.mockResolvedValue({
      id: "snap_success",
      createdAt: new Date(),
    });

    const result = await runReportQueueBatch(1);

    expect(result.processed).toEqual(["job_success"]);
    expect(result.errors).toHaveLength(0);
    expect(mockUpdateJobStatus).toHaveBeenCalledWith(
      expect.objectContaining({ jobId: "job_success", status: "success" })
    );
    expect(mockReleaseLock).toHaveBeenCalledWith("job:job_success");
  });

  it("collects errors when processing fails", async () => {
    mockTakeQueuedJob
      .mockResolvedValueOnce(buildJob({ id: "job_error" }))
      .mockResolvedValueOnce(null);
    mockSaveSnapshot.mockRejectedValue(new Error("snapshot failure"));

    const result = await runReportQueueBatch(1);

    expect(result.processed).toHaveLength(0);
    expect(result.errors[0]).toMatchObject({ jobId: "job_error" });
    expect(mockAlertOps).toHaveBeenCalledWith(
      "report export job failed",
      expect.objectContaining({ jobId: "job_error" })
    );
    expect(mockUpdateJobStatus).toHaveBeenCalledWith(
      expect.objectContaining({ jobId: "job_error", status: "error" })
    );
    expect(mockReleaseLock).toHaveBeenCalledWith("job:job_error");
  });

  it("skips jobs when lock cannot be acquired", async () => {
    mockAcquireLock.mockResolvedValueOnce(false);
    mockTakeQueuedJob
      .mockResolvedValueOnce(buildJob({ id: "job_locked" }))
      .mockResolvedValueOnce(null);

    const result = await runReportQueueBatch(1);

    expect(result.processed).toEqual([]);
    expect(result.errors).toEqual([]);
    expect(mockReleaseLock).not.toHaveBeenCalledWith("job:job_locked");
  });
});
