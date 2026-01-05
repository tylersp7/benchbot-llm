import { createMocks } from "node-mocks-http";
import handler from "../../../../pages/api/cron/calculate-signal-correlations";
import { withPgClient } from "@/lib/server/db";

jest.mock("@/lib/server/db", () => ({
  withPgClient: jest.fn(),
}));

const mockWithPgClient = withPgClient as jest.MockedFunction<
  typeof withPgClient
>;

describe("/api/cron/calculate-signal-correlations", () => {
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

  it("calculates signal correlations successfully", async () => {
    const mockClient = {
      query: jest
        .fn()
        .mockResolvedValueOnce({
          // calculate_signal_correlations result
          rows: [{ rows_updated: 42 }],
        })
        .mockResolvedValueOnce({
          // Summary query
          rows: [
            {
              total_correlations: "120",
              strong_correlations: "15",
              top_signal: "Consumer Confidence Index",
              top_metric: "cpa",
              top_correlation: "0.782",
            },
          ],
        })
        .mockResolvedValueOnce({
          // Breakdown by metric
          rows: [
            {
              performance_metric: "cpa",
              correlation_count: "8",
              avg_correlation: "0.65",
            },
            {
              performance_metric: "roas",
              correlation_count: "5",
              avg_correlation: "0.58",
            },
            {
              performance_metric: "ctr",
              correlation_count: "2",
              avg_correlation: "0.52",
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
    expect(data.correlationsCalculated).toBe(42);
    expect(data.totalCorrelations).toBe(120);
    expect(data.strongCorrelations).toBe(15);
    expect(data.topCorrelation).toBeDefined();
    expect(data.topCorrelation.signal).toBe("Consumer Confidence Index");
    expect(data.topCorrelation.metric).toBe("cpa");
    expect(data.topCorrelation.coefficient).toBe("0.782");
    expect(data.byMetric.cpa).toBeDefined();
    expect(data.byMetric.cpa.count).toBe(8);
    expect(data.duration_ms).toBeDefined();
  });

  it("handles no correlations found", async () => {
    const mockClient = {
      query: jest
        .fn()
        .mockResolvedValueOnce({ rows: [{ rows_updated: 0 }] })
        .mockResolvedValueOnce({
          rows: [
            {
              total_correlations: "0",
              strong_correlations: "0",
              top_signal: null,
              top_metric: null,
              top_correlation: null,
            },
          ],
        })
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
    expect(data.correlationsCalculated).toBe(0);
    expect(data.topCorrelation).toBeNull();
    expect(data.byMetric).toEqual({});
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
