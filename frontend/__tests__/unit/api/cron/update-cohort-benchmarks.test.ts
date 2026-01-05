import { createMocks } from "node-mocks-http";
import handler from "../../../../pages/api/cron/update-cohort-benchmarks";
import { withPgClient } from "@/lib/server/db";

jest.mock("@/lib/server/db", () => ({
  withPgClient: jest.fn(),
}));

const mockWithPgClient = withPgClient as jest.MockedFunction<
  typeof withPgClient
>;

describe("/api/cron/update-cohort-benchmarks", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...originalEnv, CRON_SECRET: "test-secret" };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it("rejects non-POST methods", async () => {
    const { req, res } = createMocks({
      method: "GET",
      headers: { authorization: "Bearer test-secret" },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(405);
    expect(res.getHeader("Allow")).toBe("POST");
  });

  it("returns 401 when authorization header is missing", async () => {
    const { req, res } = createMocks({
      method: "POST",
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(401);
    expect(JSON.parse(res._getData())).toEqual({ error: "Unauthorized" });
  });

  it("returns 401 when cron secret is incorrect", async () => {
    const { req, res } = createMocks({
      method: "POST",
      headers: { authorization: "Bearer wrong-secret" },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(401);
  });

  it("updates cohort benchmarks successfully", async () => {
    const mockClient = {
      query: jest
        .fn()
        .mockResolvedValueOnce({
          // update_org_cohort_attributes
          rows: [{ rows_updated: 150 }],
        })
        .mockResolvedValueOnce({
          // calculate_cohort_benchmarks
          rows: [{ rows_updated: 25 }],
        })
        .mockResolvedValueOnce({
          // Cohort summary
          rows: [
            {
              total_cohorts: "50",
              total_orgs_in_cohorts: "250",
              largest_cohort: "ecommerce|10k-50k|both|purchases",
              largest_cohort_size: "45",
            },
          ],
        }),
    };
    mockWithPgClient.mockImplementation(async cb => cb(mockClient as never));

    const { req, res } = createMocks({
      method: "POST",
      headers: { authorization: "Bearer test-secret" },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const data = JSON.parse(res._getData());
    expect(data.ok).toBe(true);
    expect(data.orgsUpdated).toBe(150);
    expect(data.cohortsCalculated).toBe(25);
    expect(data.totalCohorts).toBe(50);
    expect(data.largestCohort.key).toBe("ecommerce|10k-50k|both|purchases");
    expect(data.largestCohort.size).toBe(45);
    expect(data.duration_ms).toBeDefined();
  });

  it("handles no orgs to update", async () => {
    const mockClient = {
      query: jest
        .fn()
        .mockResolvedValueOnce({ rows: [{ rows_updated: 0 }] })
        .mockResolvedValueOnce({ rows: [{ rows_updated: 0 }] })
        .mockResolvedValueOnce({ rows: [] }),
    };
    mockWithPgClient.mockImplementation(async cb => cb(mockClient as never));

    const { req, res } = createMocks({
      method: "POST",
      headers: { authorization: "Bearer test-secret" },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const data = JSON.parse(res._getData());
    expect(data.ok).toBe(true);
    expect(data.orgsUpdated).toBe(0);
    expect(data.cohortsCalculated).toBe(0);
    expect(data.largestCohort).toBeNull();
  });

  it("returns 500 on database error", async () => {
    mockWithPgClient.mockRejectedValue(new Error("Database connection failed"));

    const { req, res } = createMocks({
      method: "POST",
      headers: { authorization: "Bearer test-secret" },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(500);
    const data = JSON.parse(res._getData());
    expect(data.error).toBe("Database connection failed");
  });
});
