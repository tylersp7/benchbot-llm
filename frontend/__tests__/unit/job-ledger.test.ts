import { createJob, updateJobStatus, listJobs } from "../../lib/db/job-ledger";

const mockQuery = jest.fn();

jest.mock("../../lib/db/client", () => ({
  __esModule: true,
  withPgClient: jest.fn(async (callback: any) => {
    const client = { query: mockQuery };
    return callback(client);
  }),
}));

jest.mock("../../lib/db/identity", () => ({
  ensureOrgRecord: jest.fn(async () => undefined),
}));

describe("job-ledger helpers", () => {
  beforeEach(() => {
    mockQuery.mockReset();
  });

  it("creates a job and returns normalized record", async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [{ id: "job-123", created_at: new Date("2025-01-01"), updated_at: new Date("2025-01-01T00:00:10Z") }],
    });

    const job = await createJob({ orgId: "org_1", kind: "ingest", refId: "upload:abc", payload: { inserted: 5 } });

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
      ["org_1"]
    );
    expect(jobs).toHaveLength(1);
    expect(jobs[0].status).toBe("success");
  });
});
