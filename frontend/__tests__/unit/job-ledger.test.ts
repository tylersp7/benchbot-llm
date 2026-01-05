import {
  createJob,
  updateJobStatus,
  listJobs,
  getJobById,
  queryJobs,
} from "../../lib/server/job-ledger";

const mockQuery = jest.fn();

jest.mock("../../lib/server/db", () => ({
  __esModule: true,
  withPgClient: jest.fn(async (callback: any) => {
    const client = { query: mockQuery };
    return callback(client);
  }),
}));

jest.mock("../../lib/server/identity", () => ({
  ensureOrgRecord: jest.fn(async () => undefined),
}));

describe("job-ledger helpers", () => {
  beforeEach(() => {
    mockQuery.mockReset();
  });

  it("creates a job and returns normalized record", async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [
        {
          id: "job-123",
          org_id: "org_1",
          kind: "ingest",
          ref_id: "upload:abc",
          status: "queued",
          payload: { inserted: 5 },
          error_message: null,
          created_at: new Date("2025-01-01"),
          updated_at: new Date("2025-01-01T00:00:10Z"),
        },
      ],
    });

    const job = await createJob({
      orgId: "org_1",
      kind: "ingest",
      refId: "upload:abc",
      payload: { inserted: 5 },
    });

    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO job_ledger"),
      ["org_1", "ingest", "upload:abc", { inserted: 5 }]
    );
    expect(job).toMatchObject({
      id: "job-123",
      orgId: "org_1",
      kind: "ingest",
      refId: "upload:abc",
      status: "queued",
      payload: { inserted: 5 },
    });
  });

  it("updates status with optional error payload", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });

    await updateJobStatus({
      jobId: "job-789",
      orgId: "org_1",
      status: "error",
      errorMessage: "failure",
      payloadPatch: { attempt: 2 },
    });

    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining("UPDATE job_ledger"),
      ["job-789", "org_1", "error", "failure", { attempt: 2 }]
    );
  });

  it("lists recent jobs with default limit", async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [
        {
          id: "job-1",
          kind: "ingest",
          ref_id: "upload:1",
          status: "success",
          payload: { inserted: 3 },
          error_message: null,
          created_at: new Date("2025-01-02T00:00:00Z"),
          updated_at: new Date("2025-01-02T00:05:00Z"),
        },
      ],
    });

    const jobs = await listJobs("org_1");
    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining("FROM job_ledger"),
      ["org_1", 20]
    );
    expect(jobs).toHaveLength(1);
    expect(jobs[0].status).toBe("success");
  });

  it("fetches a single job by id", async () => {
    const row = {
      id: "job-42",
      org_id: "org_1",
      kind: "report_export",
      ref_id: "report:r1",
      status: "success",
      payload: { snapshotId: "snap_1" },
      error_message: null,
      created_at: new Date("2025-02-01T00:00:00Z"),
      updated_at: new Date("2025-02-01T01:00:00Z"),
    };
    mockQuery.mockResolvedValueOnce({
      rowCount: 1,
      rows: [row],
    });

    const job = await getJobById("job-42");
    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining("WHERE id = $1"),
      ["job-42"]
    );
    expect(job).toMatchObject({
      id: "job-42",
      orgId: "org_1",
      refId: "report:r1",
      payload: { snapshotId: "snap_1" },
      status: "success",
    });
  });

  it("returns null when job is missing", async () => {
    mockQuery.mockResolvedValueOnce({ rowCount: 0, rows: [] });
    const job = await getJobById("missing");
    expect(job).toBeNull();
  });

  it("supports filtered job queries", async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [
        {
          id: "job-filter",
          org_id: "org_1",
          kind: "report_export",
          ref_id: "report:r2",
          status: "error",
          payload: null,
          error_message: "oops",
          created_at: new Date("2025-02-02T00:00:00Z"),
          updated_at: new Date("2025-02-02T00:05:00Z"),
        },
      ],
    });

    const jobs = await queryJobs("org_1", {
      kind: "report_export",
      status: ["error", "success"],
      limit: 10,
    });

    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining("status = ANY"),
      expect.arrayContaining([
        "org_1",
        "report_export",
        ["error", "success"],
        10,
      ])
    );
    expect(jobs).toHaveLength(1);
    expect(jobs[0].status).toBe("error");
    expect(jobs[0].errorMessage).toBe("oops");
  });
});
