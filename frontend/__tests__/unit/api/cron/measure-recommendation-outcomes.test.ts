import { createMocks } from "node-mocks-http";
import handler from "../../../../pages/api/cron/measure-recommendation-outcomes";
import { withPgClient } from "@/lib/server/db";

jest.mock("@/lib/server/db", () => ({
  withPgClient: jest.fn(),
}));

const mockWithPgClient = withPgClient as jest.MockedFunction<
  typeof withPgClient
>;

describe("/api/cron/measure-recommendation-outcomes", () => {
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

  it("measures recommendation outcomes successfully", async () => {
    const mockClient = {
      query: jest
        .fn()
        .mockResolvedValueOnce({
          // Pending measurements
          rows: [
            {
              id: "int_1",
              org_id: "org_123",
              recommendation_type: "budget_reallocation",
              platform: "google",
              interaction_at: "2024-01-01T12:00:00Z",
              context_metrics: { cpa: 25 },
            },
            {
              id: "int_2",
              org_id: "org_456",
              recommendation_type: "pause_campaign",
              platform: "meta",
              interaction_at: "2024-01-02T12:00:00Z",
              context_metrics: null,
            },
          ],
        })
        // For first recommendation - baseline
        .mockResolvedValueOnce({ rows: [{ avg_value: "3.0" }] })
        // For first recommendation - outcome
        .mockResolvedValueOnce({ rows: [{ avg_value: "3.5" }] })
        // For first recommendation - update
        .mockResolvedValueOnce({ rowCount: 1 })
        // For second recommendation - baseline
        .mockResolvedValueOnce({ rows: [{ avg_value: "30.0" }] })
        // For second recommendation - outcome
        .mockResolvedValueOnce({ rows: [{ avg_value: "25.0" }] })
        // For second recommendation - update
        .mockResolvedValueOnce({ rowCount: 1 })
        // Calculate effectiveness
        .mockResolvedValueOnce({ rows: [{ rows_updated: 5 }] }),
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
    expect(data.duration_ms).toBeDefined();
  });

  it("skips recommendations with no baseline data", async () => {
    const mockClient = {
      query: jest
        .fn()
        .mockResolvedValueOnce({
          rows: [
            {
              id: "int_1",
              org_id: "org_123",
              recommendation_type: "budget_reallocation",
              platform: "google",
              interaction_at: "2024-01-01T12:00:00Z",
              context_metrics: null,
            },
          ],
        })
        // Baseline returns 0
        .mockResolvedValueOnce({ rows: [{ avg_value: "0" }] })
        .mockResolvedValueOnce({ rows: [{ avg_value: "3.5" }] }),
    };
    mockWithPgClient.mockImplementation(async cb => cb(mockClient as never));

    const { req, res } = createMocks({
      method: "POST",
      headers: { authorization: "Bearer test-secret" },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const data = JSON.parse(res._getData());
    expect(data.skipped).toBe(1);
    expect(data.measured).toBe(0);
  });

  it("handles no pending measurements gracefully", async () => {
    const mockClient = {
      query: jest.fn().mockResolvedValueOnce({ rows: [] }),
    };
    mockWithPgClient.mockImplementation(async cb => cb(mockClient as never));

    const { req, res } = createMocks({
      method: "POST",
      headers: { authorization: "Bearer test-secret" },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const data = JSON.parse(res._getData());
    expect(data.pending).toBe(0);
    expect(data.measured).toBe(0);
    expect(data.effectivenessUpdated).toBe(0);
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
