import { createMocks } from "node-mocks-http";
import handler from "../../../pages/api/attribution/performance-explanation";
import { getAuth } from "@clerk/nextjs/server";
import { withPgClient } from "@/lib/server/db";

jest.mock("@clerk/nextjs/server", () => ({
  getAuth: jest.fn(),
}));

jest.mock("@/lib/server/db", () => ({
  withPgClient: jest.fn(),
}));

const mockGetAuth = getAuth as jest.MockedFunction<typeof getAuth>;
const mockWithPgClient = withPgClient as jest.MockedFunction<
  typeof withPgClient
>;

describe("/api/attribution/performance-explanation", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetAuth.mockReturnValue({
      userId: "user_123",
      orgId: "org_456",
    } as ReturnType<typeof getAuth>);

    // Mock Date to be a stable value for holiday season tests
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2024-11-15")); // Mid-November (holiday season)
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("rejects non-GET methods", async () => {
    const { req, res } = createMocks({
      method: "POST",
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(405);
    expect(res.getHeader("Allow")).toBe("GET");
  });

  it("returns 401 when user is not authenticated", async () => {
    mockGetAuth.mockReturnValue({
      userId: null,
      orgId: null,
    } as unknown as ReturnType<typeof getAuth>);

    const { req, res } = createMocks({
      method: "GET",
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(401);
    expect(JSON.parse(res._getData())).toEqual({ error: "Unauthorized" });
  });

  it("returns null explanation when insufficient data", async () => {
    const mockClient = {
      query: jest.fn().mockResolvedValue({
        rows: [{ current_value: null, previous_value: null }],
      }),
    };
    mockWithPgClient.mockImplementation(async cb => cb(mockClient as never));

    const { req, res } = createMocks({
      method: "GET",
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const data = JSON.parse(res._getData());
    expect(data.ok).toBe(true);
    expect(data.explanation).toBeNull();
    expect(data.message).toContain("Insufficient data");
  });

  it("returns performance explanation with attributions", async () => {
    const mockClient = {
      query: jest
        .fn()
        .mockResolvedValueOnce({
          // Metrics query
          rows: [
            {
              current_value: "28.00",
              previous_value: "24.00",
              industry: "ecommerce",
              platform: "google",
            },
          ],
        })
        .mockResolvedValueOnce({
          // Signal correlations
          rows: [
            {
              signal_source: "fred",
              signal_metric: "consumer_confidence",
              signal_label: "Consumer Confidence Index",
              correlation_coefficient: "0.65",
              typical_impact_pct: "5",
              example_explanation:
                "Consumer confidence dropped, leading to higher acquisition costs",
            },
          ],
        })
        .mockResolvedValueOnce({
          // Recent signals
          rows: [
            {
              source: "fred",
              metric: "consumer_confidence",
              label: "Consumer Confidence Index",
              current_value: "95",
              previous_value: "102",
              change_pct: "-6.86",
            },
          ],
        })
        .mockResolvedValueOnce({
          // Actions taken
          rows: [{ action_count: "2" }],
        }),
    };
    mockWithPgClient.mockImplementation(async cb => cb(mockClient as never));

    const { req, res } = createMocks({
      method: "GET",
      query: { metric: "cpa", days: "7" },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const data = JSON.parse(res._getData());
    expect(data.ok).toBe(true);
    expect(data.explanation).toBeDefined();
    expect(data.explanation.metricType).toBe("cpa");
    expect(data.explanation.currentValue).toBe(28);
    expect(data.explanation.previousValue).toBe(24);
    expect(data.explanation.changeDirection).toBe("worsened"); // CPA increased = worsened
    expect(data.explanation.attributions.length).toBeGreaterThan(0);
    expect(data.explanation.summary).toBeDefined();
    expect(data.explanation.confidenceScore).toBeGreaterThanOrEqual(0);
    expect(data.explanation.confidenceScore).toBeLessThanOrEqual(1);
  });

  it("attributes to seasonal factors during holiday season", async () => {
    // Already set to November 15 in beforeEach
    const mockClient = {
      query: jest
        .fn()
        .mockResolvedValueOnce({
          rows: [
            {
              current_value: "35.00",
              previous_value: "25.00",
              industry: "ecommerce",
              platform: "google",
            },
          ],
        })
        .mockResolvedValueOnce({ rows: [] }) // No signal correlations
        .mockResolvedValueOnce({ rows: [] }) // No recent signals
        .mockResolvedValueOnce({ rows: [{ action_count: "0" }] }),
    };
    mockWithPgClient.mockImplementation(async cb => cb(mockClient as never));

    const { req, res } = createMocks({
      method: "GET",
      query: { metric: "cpa", days: "7" },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const data = JSON.parse(res._getData());
    const seasonalAttribution = data.explanation.attributions.find(
      (a: { factor: string }) => a.factor === "seasonal"
    );
    expect(seasonalAttribution).toBeDefined();
    expect(seasonalAttribution.label).toBe("Holiday Season Competition");
  });

  it("detects stable metrics", async () => {
    const mockClient = {
      query: jest
        .fn()
        .mockResolvedValueOnce({
          rows: [
            {
              current_value: "25.00",
              previous_value: "25.30", // Only 1.2% change
              industry: "ecommerce",
              platform: "google",
            },
          ],
        })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [{ action_count: "0" }] }),
    };
    mockWithPgClient.mockImplementation(async cb => cb(mockClient as never));

    const { req, res } = createMocks({
      method: "GET",
      query: { metric: "cpa" },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const data = JSON.parse(res._getData());
    expect(data.explanation.changeDirection).toBe("stable");
    expect(data.explanation.summary).toContain("remained stable");
  });

  it("uses default metric and days when not specified", async () => {
    const mockClient = {
      query: jest
        .fn()
        .mockResolvedValueOnce({
          rows: [
            {
              current_value: "20.00",
              previous_value: "22.00",
              industry: null,
              platform: null,
            },
          ],
        })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [{ action_count: "0" }] }),
    };
    mockWithPgClient.mockImplementation(async cb => cb(mockClient as never));

    const { req, res } = createMocks({
      method: "GET",
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const data = JSON.parse(res._getData());
    expect(data.explanation.metricType).toBe("cpa"); // default
    // Verify query was called with default days (7)
    expect(mockClient.query.mock.calls[0][1]).toContain(7);
  });

  it("handles database errors gracefully", async () => {
    mockWithPgClient.mockRejectedValue(new Error("Database connection failed"));

    const { req, res } = createMocks({
      method: "GET",
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(500);
    expect(JSON.parse(res._getData())).toEqual({
      error: "Failed to generate explanation",
    });
  });
});
