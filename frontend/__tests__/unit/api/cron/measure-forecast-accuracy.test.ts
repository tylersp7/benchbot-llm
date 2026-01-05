import { createMocks } from "node-mocks-http";
import handler from "../../../../pages/api/cron/measure-forecast-accuracy";
import { withPgClient } from "@/lib/server/db";

jest.mock("@/lib/server/db", () => ({
  withPgClient: jest.fn(),
}));

const mockWithPgClient = withPgClient as jest.MockedFunction<
  typeof withPgClient
>;

describe("/api/cron/measure-forecast-accuracy", () => {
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

  it("measures forecast accuracy successfully", async () => {
    const mockClient = {
      query: jest
        .fn()
        .mockResolvedValueOnce({
          // Pending predictions from forecast_predictions
          rows: [
            {
              id: "pred_1",
              org_id: "org_123",
              metric_type: "spend",
              platform: "google",
              prediction_date: "2024-01-15",
              predicted_value: "1000.00",
              confidence_lower: "900.00",
              confidence_upper: "1100.00",
            },
            {
              id: "pred_2",
              org_id: "org_123",
              metric_type: "conversions",
              platform: null,
              prediction_date: "2024-01-15",
              predicted_value: "50.00",
              confidence_lower: "40.00",
              confidence_upper: "60.00",
            },
          ],
        })
        // Actual value for pred_1
        .mockResolvedValueOnce({ rows: [{ actual_value: "1050.00" }] })
        // Update pred_1
        .mockResolvedValueOnce({ rowCount: 1 })
        // Actual value for pred_2
        .mockResolvedValueOnce({ rows: [{ actual_value: "48.00" }] })
        // Update pred_2
        .mockResolvedValueOnce({ rowCount: 1 })
        // Calculate model performance
        .mockResolvedValueOnce({ rows: [{ rows_updated: 2 }] })
        // Get best models
        .mockResolvedValueOnce({
          rows: [
            { metric_type: "spend", model_type: "arima", mape: "5.2" },
            { metric_type: "conversions", model_type: "prophet", mape: "6.8" },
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
    expect(data.pending).toBe(2);
    expect(data.measured).toBe(2);
    expect(data.performanceUpdated).toBe(2);
    expect(data.bestModels).toBeDefined();
    expect(data.bestModels.spend.model).toBe("arima");
    expect(data.bestModels.spend.mape).toBe("5.2%");
    expect(data.duration_ms).toBeDefined();
  });

  it("skips predictions without actual data", async () => {
    const mockClient = {
      query: jest
        .fn()
        .mockResolvedValueOnce({
          rows: [
            {
              id: "pred_1",
              org_id: "org_123",
              metric_type: "spend",
              platform: null,
              prediction_date: "2024-01-15",
              predicted_value: "1000.00",
              confidence_lower: null,
              confidence_upper: null,
            },
          ],
        })
        // Returns actual_value of 0 (no data)
        .mockResolvedValueOnce({ rows: [{ actual_value: "0" }] })
        // Get best models (no performance update since nothing measured)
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
    expect(data.skipped).toBe(1);
    expect(data.measured).toBe(0);
  });

  it("handles no pending predictions", async () => {
    const mockClient = {
      query: jest
        .fn()
        .mockResolvedValueOnce({ rows: [] })
        // Get best models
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
    expect(data.pending).toBe(0);
    expect(data.measured).toBe(0);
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
