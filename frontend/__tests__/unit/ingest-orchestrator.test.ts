jest.mock("../../lib/telemetry", () => ({
  emitTelemetry: jest.fn(),
}));

import { emitTelemetry } from "../../lib/telemetry";
import { ingestForecastReport } from "../../lib/ingest/orchestrator";

jest.mock("../../lib/server/db", () => ({
  __esModule: true,
  withPgClient: jest.fn(),
}));

jest.mock("../../lib/server/identity", () => ({
  ensureOrgAndUser: jest.fn(),
}));

jest.mock("../../lib/ingest/forecast", () => ({
  buildForecastRunsForWindow: jest.fn(),
}));

jest.mock("../../lib/server/reports", () => ({
  saveReportSnapshot: jest.fn(),
}));

jest.mock("../../lib/server/job-ledger", () => ({
  createJob: jest.fn(),
  updateJobStatus: jest.fn(),
}));

import { withPgClient } from "../../lib/server/db";

import { ensureOrgAndUser } from "../../lib/server/identity";
import { buildForecastRunsForWindow } from "../../lib/ingest/forecast";
import { saveReportSnapshot } from "../../lib/server/reports";
import { createJob, updateJobStatus } from "../../lib/server/job-ledger";

describe("ingestForecastReport", () => {
  it("runs merge, dq rules, matview refresh, and logs jobs", async () => {
    const mockQuery = jest.fn();
    const mockEmitTelemetry = emitTelemetry as jest.Mock;

    (withPgClient as jest.Mock).mockImplementation(async (callback: any) => {
      const client = { query: mockQuery };
      return callback(client);
    });

    mockQuery.mockImplementation(sql => {
      if (
        typeof sql === "string" &&
        sql.includes("SELECT * FROM merge_upload")
      ) {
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
      if (typeof sql === "string" && sql.includes("WITH base AS")) {
        return Promise.resolve({
          rows: [
            {
              kpis: {
                spend: "1000",
                impressions: "5000",
                clicks: "400",
                leads: "80",
                conversions: "20",
              },
              top_drivers: [
                { campaign_name: "Top Campaign", spend: "600", clicks: "250" },
              ],
              rates: { cvr: "0.05", cpl: "12.5" },
            },
          ],
        });
      }
      if (typeof sql === "string" && sql.includes("apply_dq_rules")) {
        return Promise.resolve({ rows: [] });
      }
      if (typeof sql === "string" && sql.includes("FROM data_quality_flags")) {
        return Promise.resolve({
          rows: [
            {
              id: 42,
              metric: "leads",
              severity: "block",
              reason: "Zero conversions",
              scope: "metric",
            },
          ],
        });
      }
      if (
        typeof sql === "string" &&
        sql.includes("refresh_kpi_matviews_concurrently")
      ) {
        return Promise.resolve({ rows: [] });
      }
      return Promise.resolve({ rows: [] });
    });

    (ensureOrgAndUser as jest.Mock).mockResolvedValue(undefined);
    (buildForecastRunsForWindow as jest.Mock).mockResolvedValue([
      { runId: "run_1", metric: "spend" },
    ]);
    (saveReportSnapshot as jest.Mock).mockResolvedValue({
      id: "report_1",
      createdAt: new Date("2025-01-08"),
    });
    (createJob as jest.Mock).mockResolvedValueOnce({ id: "job_ingest" });
    (createJob as jest.Mock).mockResolvedValueOnce({ id: "job_report" });

    const result = await ingestForecastReport({
      orgId: "org_1",
      uploadId: "upload_1",
      userId: "user_1",
      clientSlug: "client-1",
    });

    expect(ensureOrgAndUser).toHaveBeenCalled();
    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining("apply_dq_rules"),
      ["org_1", "2025-01-01", "2025-01-07"]
    );
    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining("refresh_kpi_matviews_concurrently")
    );
    expect(buildForecastRunsForWindow).toHaveBeenCalled();
    expect(saveReportSnapshot).toHaveBeenCalled();
    const snapshotPayload = (saveReportSnapshot as jest.Mock).mock.calls[0][0];
    expect(snapshotPayload.dto.totals).toEqual(
      expect.objectContaining({ spend: 1000, impressions: 5000 })
    );
    expect(snapshotPayload.dto.topDrivers).toEqual([
      { campaignName: "Top Campaign", spend: 600, clicks: 250 },
    ]);
    expect(snapshotPayload.dto.rates).toEqual(
      expect.objectContaining({ cvr: 0.05, cpl: 12.5 })
    );
    expect(result.status).toBe("ok");
    expect(updateJobStatus).toHaveBeenCalledWith(
      expect.objectContaining({ jobId: "job_ingest", status: "success" })
    );
    expect(updateJobStatus).toHaveBeenCalledWith(
      expect.objectContaining({ jobId: "job_report", status: "success" })
    );
    expect(mockEmitTelemetry).toHaveBeenCalledWith(
      "metric_suppressed",
      expect.objectContaining({
        orgId: "org_1",
        metric: "leads",
        severity: "block",
        flagId: 42,
      })
    );
  });
});

describe("ingestForecastReport merge signature", () => {
  it("calls merge_upload with org_id and upload_id parameters", async () => {
    const mockQuery = jest.fn();

    (withPgClient as jest.Mock).mockImplementation(async (callback: any) => {
      const client = { query: mockQuery };
      return callback(client);
    });

    mockQuery.mockImplementation((sql, params) => {
      if (
        typeof sql === "string" &&
        sql.includes("SELECT * FROM merge_upload")
      ) {
        return Promise.resolve({
          rows: [
            {
              inserted_count: 1,
              updated_count: 0,
              period_start: "2025-01-01",
              period_end: "2025-01-01",
            },
          ],
        });
      }
      // Minimal stubs for downstream queries
      if (typeof sql === "string" && sql.includes("apply_dq_rules"))
        return Promise.resolve({ rows: [] });
      if (typeof sql === "string" && sql.includes("FROM data_quality_flags"))
        return Promise.resolve({ rows: [] });
      if (
        typeof sql === "string" &&
        sql.includes("refresh_kpi_matviews_concurrently")
      )
        return Promise.resolve({ rows: [] });
      if (typeof sql === "string" && sql.includes("WITH base AS")) {
        return Promise.resolve({
          rows: [
            {
              kpis: {
                spend: "0",
                impressions: "0",
                clicks: "0",
                leads: "0",
                conversions: "0",
              },
              top_drivers: [],
              rates: { cvr: "0", cpl: "0" },
            },
          ],
        });
      }
      return Promise.resolve({ rows: [] });
    });

    (ensureOrgAndUser as jest.Mock).mockResolvedValue(undefined);
    (buildForecastRunsForWindow as jest.Mock).mockResolvedValue([]);
    (saveReportSnapshot as jest.Mock).mockResolvedValue({
      id: "r1",
      createdAt: new Date(),
    });
    (createJob as jest.Mock).mockResolvedValue({ id: "job" });

    await ingestForecastReport({
      orgId: "org_1",
      uploadId: "upload_1",
      userId: "user_1",
      clientSlug: "client-1",
    });

    const mergeCall = mockQuery.mock.calls.find(
      call => typeof call[0] === "string" && call[0].includes("merge_upload")
    );
    expect(mergeCall).toBeDefined();
    expect(mergeCall?.[1]).toEqual(["org_1", "upload_1"]);
  });
});
