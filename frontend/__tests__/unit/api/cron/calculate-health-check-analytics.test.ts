import { createMocks } from "node-mocks-http";
import handler from "../../../../pages/api/cron/calculate-health-check-analytics";
import { withPgClient } from "@/lib/server/db";

jest.mock("@/lib/server/db", () => ({
  withPgClient: jest.fn(),
}));

const mockWithPgClient = withPgClient as jest.MockedFunction<
  typeof withPgClient
>;

describe("/api/cron/calculate-health-check-analytics", () => {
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

  it("calculates health check analytics successfully", async () => {
    const mockClient = {
      query: jest
        .fn()
        // Update LTV for converted users
        .mockResolvedValueOnce({ rowCount: 15 })
        // Calculate segment analytics
        .mockResolvedValueOnce({ rows: [{ rows_updated: 8 }] })
        // Get summary stats
        .mockResolvedValueOnce({
          rows: [
            {
              total_segments: "50",
              high_value_segments: "12",
              avg_conversion_rate: "0.085",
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
    expect(data.ltvUpdated).toBe(15);
    expect(data.segmentsCalculated).toBe(8);
    expect(data.totalSegments).toBe(50);
    expect(data.highValueSegments).toBe(12);
    expect(data.avgConversionRate).toBe("8.5%");
    expect(data.duration_ms).toBeDefined();
  });

  it("handles no health checks to process", async () => {
    const mockClient = {
      query: jest
        .fn()
        // Update LTV - no rows updated
        .mockResolvedValueOnce({ rowCount: 0 })
        // Calculate segment analytics - no rows
        .mockResolvedValueOnce({ rows: [{ rows_updated: 0 }] })
        // Get summary stats - empty
        .mockResolvedValueOnce({
          rows: [
            {
              total_segments: "0",
              high_value_segments: "0",
              avg_conversion_rate: null,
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
    expect(data.ltvUpdated).toBe(0);
    expect(data.segmentsCalculated).toBe(0);
    expect(data.totalSegments).toBe(0);
    expect(data.avgConversionRate).toBeNull();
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
