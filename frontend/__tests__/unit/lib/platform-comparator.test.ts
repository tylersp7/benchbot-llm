import {
  calculateIndustryDelta,
  getIndustryBenchmarkForPlatform,
  comparePlatforms,
  quickCompare,
  getPlatformIndustryInsight,
} from "@/lib/server/platform-comparator";
import { withPgClient } from "@/lib/server/db";
import type {
  PlatformForecastOutput,
  Industry,
  Platform,
} from "@/types/platform-forecast";

// Mock the database client
jest.mock("@/lib/server/db", () => ({
  withPgClient: jest.fn(),
}));

const mockWithPgClient = withPgClient as jest.MockedFunction<
  typeof withPgClient
>;

describe("platform-comparator", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("calculateIndustryDelta", () => {
    const mockBenchmark = {
      industry: "ecommerce" as Industry,
      geo: "US",
      platform: "google_ads" as Platform,
      metricType: "cpa" as const,
      p25: 28,
      p50: 45,
      p75: 65,
      p90: 95,
      sampleSize: 5000,
    };

    it("should calculate positive delta correctly", () => {
      // CPA of $50 vs benchmark of $45 = +11%
      const delta = calculateIndustryDelta(50, mockBenchmark, "cpa");
      expect(delta).toBe("+11%");
    });

    it("should calculate negative delta correctly", () => {
      // CPA of $40 vs benchmark of $45 = -11%
      const delta = calculateIndustryDelta(40, mockBenchmark, "cpa");
      expect(delta).toBe("-11%");
    });

    it("should handle zero benchmark value", () => {
      const zeroBenchmark = { ...mockBenchmark, p50: 0 };
      const delta = calculateIndustryDelta(50, zeroBenchmark, "cpa");
      expect(delta).toBe("N/A");
    });

    it("should handle exact match", () => {
      const delta = calculateIndustryDelta(45, mockBenchmark, "cpa");
      // Zero delta doesn't get a + sign (only positive deltas do)
      expect(delta).toBe("0%");
    });
  });

  describe("getIndustryBenchmarkForPlatform", () => {
    it("should return benchmark when found", async () => {
      const mockBenchmark = {
        industry: "ecommerce",
        geo: "US",
        platform: "google_ads",
        metricType: "cpa",
        p25: 28,
        p50: 45,
        p75: 65,
        p90: 95,
        sampleSize: 5000,
      };

      mockWithPgClient.mockImplementation(async callback => {
        const client = {
          query: jest.fn().mockResolvedValue({ rows: [mockBenchmark] }),
        };
        return callback(client as any);
      });

      const result = await getIndustryBenchmarkForPlatform(
        "ecommerce",
        "google_ads",
        "cpa",
        "US"
      );

      expect(result).toEqual(mockBenchmark);
    });

    it("should return null when not found", async () => {
      mockWithPgClient.mockImplementation(async callback => {
        const client = {
          query: jest.fn().mockResolvedValue({ rows: [] }),
        };
        return callback(client as any);
      });

      const result = await getIndustryBenchmarkForPlatform(
        "ecommerce",
        "reddit_ads", // Unlikely to have benchmarks
        "cpa",
        "US"
      );

      expect(result).toBeNull();
    });
  });

  describe("quickCompare", () => {
    const mockForecasts: PlatformForecastOutput[] = [
      {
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
      },
      {
        platform: "meta_ads",
        metric: "conversions",
        runId: "run-2",
        modelUsed: "ses",
        forecast: { spend: 800, conversions: 40, roas: 3.0 },
        points: [],
        confidence: 0.7,
        explainability: {
          window: { start: "2024-01-01", end: "2024-01-30", length: 25 },
          fallbackUsed: false,
          rationale: "Test",
          mode: "pro",
          volatility: 0.3,
          historyDays: 25,
          externalSignalsApplied: false,
        },
      },
    ];

    beforeEach(() => {
      // Mock benchmark lookup
      mockWithPgClient.mockImplementation(async callback => {
        const client = {
          query: jest.fn().mockResolvedValue({
            rows: [
              {
                industry: "ecommerce",
                geo: "US",
                platform: "google_ads",
                metricType: "cpa",
                p25: 28,
                p50: 45,
                p75: 65,
                p90: 95,
                sampleSize: 5000,
              },
              {
                industry: "ecommerce",
                geo: "US",
                platform: "meta_ads",
                metricType: "cpa",
                p25: 22,
                p50: 38,
                p75: 55,
                p90: 85,
                sampleSize: 4500,
              },
            ],
          }),
        };
        return callback(client as any);
      });
    });

    it("should rank platforms by score", async () => {
      const result = await quickCompare(mockForecasts, "ecommerce", "US");

      expect(result).toHaveLength(2);
      expect(result[0].rank).toBe(1);
      expect(result[1].rank).toBe(2);
      expect(result[0].score).toBeGreaterThan(result[1].score);
    });

    it("should include industry delta", async () => {
      const result = await quickCompare(mockForecasts, "ecommerce", "US");

      expect(result[0].industryDelta).toMatch(/^[+-]?\d+%$/);
      expect(result[1].industryDelta).toMatch(/^[+-]?\d+%$/);
    });

    it("should include flags based on data quality", async () => {
      const result = await quickCompare(mockForecasts, "ecommerce", "US");

      // 30 days = validated
      expect(result.find(p => p.platform === "google_ads")?.flags).toContain(
        "validated"
      );
      // 25 days = industry_only (< 30)
      expect(result.find(p => p.platform === "meta_ads")?.flags).toContain(
        "industry_only"
      );
    });

    it("should generate human-readable reasons", async () => {
      const result = await quickCompare(mockForecasts, "ecommerce", "US");

      result.forEach(platform => {
        expect(platform.reason).toBeTruthy();
        expect(typeof platform.reason).toBe("string");
        expect(platform.reason.length).toBeGreaterThan(10);
      });
    });
  });

  describe("getPlatformIndustryInsight", () => {
    it("should return insight for known platform-industry combinations", () => {
      const insight = getPlatformIndustryInsight("linkedin_ads", "ecommerce");
      expect(insight).toBeTruthy();
      expect(insight).toContain("LinkedIn");
    });

    it("should return null for unknown combinations", () => {
      const insight = getPlatformIndustryInsight("google_ads", "other");
      expect(insight).toBeNull();
    });

    it("should return B2B insight for LinkedIn in b2b_saas", () => {
      const insight = getPlatformIndustryInsight("linkedin_ads", "b2b_saas");
      expect(insight).toBeTruthy();
      expect(insight?.toLowerCase()).toContain("b2b");
    });
  });
});
