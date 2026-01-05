import { createMocks } from "node-mocks-http";
import handler from "../../../pages/api/forecast/recommendations";
import { withPgClient } from "@/lib/server/db";
import { getAuth } from "@clerk/nextjs/server";

// Mock dependencies
jest.mock("@/lib/server/db", () => ({
  withPgClient: jest.fn(),
}));

jest.mock("@clerk/nextjs/server", () => ({
  getAuth: jest.fn(),
}));

jest.mock("@/lib/server/platform-forecaster", () => ({
  runMultiMetricPlatformForecast: jest.fn(),
  batchCheckPlatformDataSufficiency: jest.fn(),
}));

jest.mock("@/lib/server/platform-comparator", () => ({
  comparePlatforms: jest.fn(),
  getLatestRanking: jest.fn(),
}));

jest.mock("@/lib/server/suitability-advisor", () => ({
  getSuitabilityGuidance: jest.fn(),
  isDataSufficient: jest.fn(),
}));

jest.mock("@/lib/redis", () => ({
  cacheGetOrCompute: jest.fn(async (_orgId, _type, _params, compute) => {
    const data = await compute();
    return { cached: false, data };
  }),
  checkRateLimit: jest
    .fn()
    .mockResolvedValue({ allowed: true, remaining: 20, limit: 20 }),
  sendRateLimitResponse: jest.fn(),
  setRateLimitHeaders: jest.fn(),
}));

jest.mock("@/lib/server/forecast-aware-recommendations", () => ({
  generateForecastAwareRecommendations: jest.fn(rankings =>
    rankings.map((r: any) => ({
      platform: r.platform,
      originalScore: r.score,
      adjustedScore: r.score,
      reason: r.reason,
      flags: r.flags || [],
      action: "scale",
      actionStyle: "positive",
      forecastContext: {
        trend: "up",
        trendMagnitude: 0.1,
        confidence: r.confidence || 0.8,
      },
    }))
  ),
  generateRecommendationSummary: jest.fn(() => ({
    topAction: {
      platform: "google_ads",
      action: "scale",
      reason: "Strong performance",
    },
    scaleCount: 1,
    optimizeCount: 0,
    monitorCount: 0,
    reduceCount: 0,
    summary: "Scale google_ads",
  })),
}));

const mockGetAuth = getAuth as jest.MockedFunction<typeof getAuth>;
const mockWithPgClient = withPgClient as jest.MockedFunction<
  typeof withPgClient
>;

// Import mocked modules
import {
  runMultiMetricPlatformForecast,
  batchCheckPlatformDataSufficiency,
} from "@/lib/server/platform-forecaster";
import {
  comparePlatforms,
  getLatestRanking,
} from "@/lib/server/platform-comparator";
import { getSuitabilityGuidance } from "@/lib/server/suitability-advisor";

const mockRunForecast = runMultiMetricPlatformForecast as jest.MockedFunction<
  typeof runMultiMetricPlatformForecast
>;
const mockBatchCheckSufficiency =
  batchCheckPlatformDataSufficiency as jest.MockedFunction<
    typeof batchCheckPlatformDataSufficiency
  >;
const mockComparePlatforms = comparePlatforms as jest.MockedFunction<
  typeof comparePlatforms
>;
const mockGetLatestRanking = getLatestRanking as jest.MockedFunction<
  typeof getLatestRanking
>;
const mockGetGuidance = getSuitabilityGuidance as jest.MockedFunction<
  typeof getSuitabilityGuidance
>;

describe("/api/forecast/recommendations", () => {
  const mockOrgId = "org_123";
  const mockUserId = "user_456";

  beforeEach(() => {
    jest.clearAllMocks();
    mockGetAuth.mockReturnValue({
      userId: mockUserId,
      orgId: mockOrgId,
    } as any);
  });

  it("should return 405 for non-GET requests", async () => {
    const { req, res } = createMocks({
      method: "POST",
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(405);
  });

  it("should return 401 when not authenticated", async () => {
    mockGetAuth.mockReturnValue({
      userId: null,
      orgId: null,
    } as any);

    const { req, res } = createMocks({
      method: "GET",
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(401);
    expect(JSON.parse(res._getData())).toEqual({
      success: false,
      error: "Unauthorized",
    });
  });

  it("should return cached ranking when available", async () => {
    const cachedRankings = [
      {
        platform: "google_ads",
        score: 0.85,
        rank: 1,
        reason: "Strong performance",
        forecast: { conversions: 100, roas: 3.5, spend: 1000 },
        confidence: 0.8,
        industryDelta: "+15%",
        flags: ["validated"],
      },
    ];

    mockGetLatestRanking.mockResolvedValue({
      id: "ranking-1",
      org_id: mockOrgId,
      metric: "efficiency",
      issued_at: new Date().toISOString(), // Recent timestamp
      rankings_json: cachedRankings,
      methodology: "weighted_performance",
      data_window_days: 30,
    });

    const { req, res } = createMocks({
      method: "GET",
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const data = JSON.parse(res._getData());
    expect(data.success).toBe(true);
    // Note: `cached` reflects Redis layer (mocked as false), but DB cache is used
    // The important assertion is that cached rankings are returned from the DB
    expect(data.data.platforms).toHaveLength(1);
    expect(data.data.platforms[0].name).toBe("google_ads");
    expect(data.data.methodology).toBe("weighted_performance");
  });

  it("should return empty platforms when none connected", async () => {
    mockGetLatestRanking.mockResolvedValue(null);

    mockWithPgClient.mockImplementation(async callback => {
      const client = {
        query: jest.fn().mockResolvedValue({ rows: [] }),
      };
      return callback(client as any);
    });

    const { req, res } = createMocks({
      method: "GET",
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const data = JSON.parse(res._getData());
    expect(data.success).toBe(true);
    expect(data.data.platforms).toEqual([]);
    expect(data.data.methodology).toBe("no_platforms_connected");
  });

  it("should run forecasts for platforms with sufficient data", async () => {
    mockGetLatestRanking.mockResolvedValue(null);

    // Mock connected platforms
    mockWithPgClient.mockImplementation(async callback => {
      const client = {
        query: jest
          .fn()
          .mockResolvedValueOnce({
            rows: [{ platform: "Google Ads" }],
          })
          .mockResolvedValueOnce({
            rows: [{ industry: "ecommerce" }],
          }),
      };
      return callback(client as any);
    });

    // Mock sufficient data (returns a Map from batchCheckPlatformDataSufficiency)
    mockBatchCheckSufficiency.mockResolvedValue(
      new Map([
        [
          "google_ads",
          {
            sufficient: true,
            dataPoints: 45,
            conversionVolume: 10,
            status: "validated",
          },
        ],
      ])
    );

    // Mock forecast
    mockRunForecast.mockResolvedValue({
      platform: "google_ads",
      metric: "conversions",
      runId: "run-1",
      modelUsed: "ses",
      forecast: { spend: 1000, conversions: 50, roas: 2.5 },
      points: [],
      confidence: 0.8,
      explainability: {
        window: { start: "2024-01-01", end: "2024-01-30", length: 30 },
        fallbackUsed: false,
        rationale: "Test",
        mode: "pro",
        volatility: 0.2,
        historyDays: 30,
        externalSignalsApplied: false,
      },
    });

    // Mock comparison
    mockComparePlatforms.mockResolvedValue([
      {
        platform: "google_ads",
        score: 0.85,
        rank: 1,
        reason: "Strong performance",
        forecast: { conversions: 50, roas: 2.5, spend: 1000 },
        confidence: 0.8,
        industryDelta: "+15%",
        flags: ["validated"],
      },
    ]);

    const { req, res } = createMocks({
      method: "GET",
      query: { force_refresh: "true" },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const data = JSON.parse(res._getData());
    expect(data.success).toBe(true);
    expect(data.data.platforms).toHaveLength(1);
    expect(mockRunForecast).toHaveBeenCalled();
    expect(mockComparePlatforms).toHaveBeenCalled();
  });

  it("should fall back to guidance for insufficient data", async () => {
    mockGetLatestRanking.mockResolvedValue(null);

    // Mock connected platforms
    mockWithPgClient.mockImplementation(async callback => {
      const client = {
        query: jest
          .fn()
          .mockResolvedValueOnce({
            rows: [{ platform: "Google Ads" }],
          })
          .mockResolvedValueOnce({
            rows: [{ industry: "ecommerce" }],
          }),
      };
      return callback(client as any);
    });

    // Mock insufficient data (returns a Map)
    mockBatchCheckSufficiency.mockResolvedValue(
      new Map([
        [
          "google_ads",
          {
            sufficient: false,
            dataPoints: 5,
            conversionVolume: 0,
            status: "insufficient_data",
          },
        ],
      ])
    );

    // Mock guidance
    mockGetGuidance.mockResolvedValue({
      platform: "google_ads",
      guidance: "Need more data",
      confidence: 0.3,
      source: "default",
      suggestedAction: "Run for 7 more days",
    });

    const { req, res } = createMocks({
      method: "GET",
      query: { force_refresh: "true" },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const data = JSON.parse(res._getData());
    expect(data.success).toBe(true);
    expect(data.data.platforms).toHaveLength(1);
    expect(data.data.platforms[0].flags).toContain("insufficient_data");
    expect(mockGetGuidance).toHaveBeenCalled();
  });

  it("should filter by specified platforms", async () => {
    mockGetLatestRanking.mockResolvedValue(null);

    // Should use specified platforms instead of querying connected ones (returns a Map)
    mockBatchCheckSufficiency.mockResolvedValue(
      new Map([
        [
          "meta_ads",
          {
            sufficient: true,
            dataPoints: 45,
            conversionVolume: 10,
            status: "validated",
          },
        ],
      ])
    );

    mockRunForecast.mockResolvedValue({
      platform: "meta_ads",
      metric: "conversions",
      runId: "run-1",
      modelUsed: "ses",
      forecast: { spend: 800, conversions: 40, roas: 3.0 },
      points: [],
      confidence: 0.7,
      explainability: {
        window: { start: "2024-01-01", end: "2024-01-25", length: 25 },
        fallbackUsed: false,
        rationale: "Test",
        mode: "pro",
        volatility: 0.3,
        historyDays: 25,
        externalSignalsApplied: false,
      },
    });

    mockComparePlatforms.mockResolvedValue([
      {
        platform: "meta_ads",
        score: 0.75,
        rank: 1,
        reason: "Good performance",
        forecast: { conversions: 40, roas: 3.0, spend: 800 },
        confidence: 0.7,
        industryDelta: "+10%",
        flags: ["validated"],
      },
    ]);

    // Mock for industry lookup
    mockWithPgClient.mockImplementation(async callback => {
      const client = {
        query: jest.fn().mockResolvedValue({
          rows: [{ industry: "ecommerce" }],
        }),
      };
      return callback(client as any);
    });

    const { req, res } = createMocks({
      method: "GET",
      query: {
        force_refresh: "true",
        platforms: "meta_ads",
      },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const data = JSON.parse(res._getData());
    expect(data.data.platforms[0].name).toBe("meta_ads");
  });
});
