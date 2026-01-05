import {
  processPlatformForecastAccuracy,
  getPlatformAccuracySummary,
  createPlatformAccuracySample,
  getPlatformAccuracyTrend,
  calculatePlatformConfidenceAdjustment,
} from "@/lib/server/platform-forecast-accuracy";
import { withPgClient } from "@/lib/server/db";

// Mock the database client
jest.mock("@/lib/server/db", () => ({
  withPgClient: jest.fn(),
}));

const mockWithPgClient = withPgClient as jest.MockedFunction<
  typeof withPgClient
>;

describe("platform-forecast-accuracy", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("processPlatformForecastAccuracy", () => {
    it("should return early when no pending samples exist", async () => {
      mockWithPgClient.mockImplementation(async callback => {
        const client = {
          query: jest
            .fn()
            .mockResolvedValueOnce(undefined) // BEGIN
            .mockResolvedValueOnce({ rows: [] }) // SELECT pending samples
            .mockResolvedValueOnce(undefined), // COMMIT
        };
        return callback(client as any);
      });

      const result = await processPlatformForecastAccuracy();

      expect(result.processed).toBe(0);
      expect(result.completed).toBe(0);
      expect(result.skipped).toBe(0);
    });

    it("should process pending samples and calculate accuracy", async () => {
      const mockSample = {
        id: "sample-1",
        org_id: "org-1",
        platform_forecast_run_id: "run-1",
        platform: "google_ads",
        metric: "conversions",
        target_start: new Date("2024-01-01"),
        target_end: new Date("2024-01-07"),
      };

      const mockForecastJson = {
        p10: [8, 9, 10, 11, 12, 13, 14],
        p50: [10, 11, 12, 13, 14, 15, 16],
        p90: [12, 13, 14, 15, 16, 17, 18],
      };

      mockWithPgClient.mockImplementation(async callback => {
        const client = {
          query: jest
            .fn()
            .mockResolvedValueOnce(undefined) // BEGIN
            .mockResolvedValueOnce({ rows: [mockSample] }) // SELECT pending samples
            .mockResolvedValueOnce({
              rows: [{ forecast_json: mockForecastJson }],
            }) // SELECT forecast
            .mockResolvedValueOnce({
              // SELECT actuals
              rows: [
                { date: new Date("2024-01-01"), value: "11" },
                { date: new Date("2024-01-02"), value: "12" },
                { date: new Date("2024-01-03"), value: "13" },
                { date: new Date("2024-01-04"), value: "14" },
                { date: new Date("2024-01-05"), value: "15" },
                { date: new Date("2024-01-06"), value: "16" },
                { date: new Date("2024-01-07"), value: "17" },
              ],
            })
            .mockResolvedValueOnce(undefined) // UPDATE sample
            .mockResolvedValueOnce(undefined), // COMMIT
        };
        return callback(client as any);
      });

      const result = await processPlatformForecastAccuracy();

      expect(result.processed).toBe(1);
      expect(result.completed).toBe(1);
      expect(result.skipped).toBe(0);
    });

    it("should skip samples without forecast data", async () => {
      const mockSample = {
        id: "sample-1",
        org_id: "org-1",
        platform_forecast_run_id: "run-1",
        platform: "google_ads",
        metric: "conversions",
        target_start: new Date("2024-01-01"),
        target_end: new Date("2024-01-07"),
      };

      mockWithPgClient.mockImplementation(async callback => {
        const client = {
          query: jest
            .fn()
            .mockResolvedValueOnce(undefined) // BEGIN
            .mockResolvedValueOnce({ rows: [mockSample] }) // SELECT pending samples
            .mockResolvedValueOnce({ rows: [] }) // SELECT forecast - empty
            .mockResolvedValueOnce(undefined), // COMMIT
        };
        return callback(client as any);
      });

      const result = await processPlatformForecastAccuracy();

      expect(result.processed).toBe(1);
      expect(result.completed).toBe(0);
      expect(result.skipped).toBe(1);
    });
  });

  describe("createPlatformAccuracySample", () => {
    it("should insert a new accuracy sample", async () => {
      mockWithPgClient.mockImplementation(async callback => {
        const client = {
          query: jest.fn().mockResolvedValue({
            rows: [{ id: "new-sample-id" }],
          }),
        };
        return callback(client as any);
      });

      const result = await createPlatformAccuracySample(
        "org-1",
        "run-1",
        "google_ads",
        "conversions",
        7,
        new Date("2024-01-01"),
        new Date("2024-01-01"),
        new Date("2024-01-07")
      );

      expect(result).toBe("new-sample-id");
    });
  });

  describe("getPlatformAccuracySummary", () => {
    it("should return aggregated accuracy summary", async () => {
      const mockSummary = {
        platform: "google_ads",
        metric: "conversions",
        horizon_days: 7,
        completed_samples: 10,
        avg_mape: "0.15",
        avg_smape: "0.14",
        avg_coverage: "0.82",
        avg_crps: "5.2",
        median_mape: "0.12",
        last_updated: "2024-01-15T10:00:00Z",
      };

      mockWithPgClient.mockImplementation(async callback => {
        const client = {
          query: jest.fn().mockResolvedValue({
            rows: [mockSummary],
          }),
        };
        return callback(client as any);
      });

      const result = await getPlatformAccuracySummary("org-1", "google_ads");

      expect(result).toHaveLength(1);
      expect(result[0].platform).toBe("google_ads");
      expect(result[0].avgMape).toBe(0.15);
      expect(result[0].avgCoverage).toBe(0.82);
      expect(result[0].completedSamples).toBe(10);
    });

    it("should return empty array when no data", async () => {
      mockWithPgClient.mockImplementation(async callback => {
        const client = {
          query: jest.fn().mockResolvedValue({ rows: [] }),
        };
        return callback(client as any);
      });

      const result = await getPlatformAccuracySummary("org-1", "meta_ads");

      expect(result).toEqual([]);
    });
  });

  describe("getPlatformAccuracyTrend", () => {
    it("should return accuracy trend data", async () => {
      const mockTrend = [
        { issued_at: new Date("2024-01-15"), mape: "0.12", status: "complete" },
        { issued_at: new Date("2024-01-14"), mape: "0.15", status: "complete" },
        { issued_at: new Date("2024-01-13"), mape: null, status: "pending" },
      ];

      mockWithPgClient.mockImplementation(async callback => {
        const client = {
          query: jest.fn().mockResolvedValue({ rows: mockTrend }),
        };
        return callback(client as any);
      });

      const result = await getPlatformAccuracyTrend("org-1", "google_ads", 5);

      expect(result).toHaveLength(3);
      expect(result[0].mape).toBe(0.12);
      expect(result[1].mape).toBe(0.15);
      expect(result[2].mape).toBeNull();
    });
  });

  describe("calculatePlatformConfidenceAdjustment", () => {
    it("should return 1.0 multiplier when no history exists", async () => {
      mockWithPgClient.mockImplementation(async callback => {
        const client = {
          query: jest.fn().mockResolvedValue({ rows: [] }),
        };
        return callback(client as any);
      });

      const result = await calculatePlatformConfidenceAdjustment(
        "org-1",
        "google_ads"
      );

      expect(result.multiplier).toBe(1.0);
      expect(result.sampleCount).toBe(0);
      expect(result.reason).toContain("No accuracy history");
    });

    it("should calculate penalty for high MAPE", async () => {
      const mockSummary = {
        platform: "google_ads",
        metric: "conversions",
        horizon_days: 7,
        completed_samples: 10,
        avg_mape: "0.35", // 35% MAPE - should trigger penalty
        avg_smape: "0.32",
        avg_coverage: "0.75",
        avg_crps: "8.5",
        median_mape: "0.30",
        last_updated: "2024-01-15T10:00:00Z",
      };

      mockWithPgClient.mockImplementation(async callback => {
        const client = {
          query: jest.fn().mockResolvedValue({ rows: [mockSummary] }),
        };
        return callback(client as any);
      });

      const result = await calculatePlatformConfidenceAdjustment(
        "org-1",
        "google_ads"
      );

      expect(result.multiplier).toBeLessThan(1.0);
      expect(result.mape).toBe(0.35);
      expect(result.sampleCount).toBe(10);
    });

    it("should give bonus for excellent accuracy", async () => {
      const mockSummary = {
        platform: "meta_ads",
        metric: "conversions",
        horizon_days: 7,
        completed_samples: 15,
        avg_mape: "0.08", // 8% MAPE - excellent
        avg_smape: "0.07",
        avg_coverage: "0.88", // High coverage
        avg_crps: "2.1",
        median_mape: "0.07",
        last_updated: "2024-01-15T10:00:00Z",
      };

      mockWithPgClient.mockImplementation(async callback => {
        const client = {
          query: jest.fn().mockResolvedValue({ rows: [mockSummary] }),
        };
        return callback(client as any);
      });

      const result = await calculatePlatformConfidenceAdjustment(
        "org-1",
        "meta_ads"
      );

      expect(result.multiplier).toBeGreaterThanOrEqual(1.0);
      expect(result.reason).toContain("Strong historical accuracy");
    });

    it("should indicate limited history for few samples", async () => {
      const mockSummary = {
        platform: "tiktok_ads",
        metric: "conversions",
        horizon_days: 7,
        completed_samples: 3, // Less than 5
        avg_mape: "0.12",
        avg_smape: "0.11",
        avg_coverage: "0.80",
        avg_crps: "3.5",
        median_mape: "0.11",
        last_updated: "2024-01-15T10:00:00Z",
      };

      mockWithPgClient.mockImplementation(async callback => {
        const client = {
          query: jest.fn().mockResolvedValue({ rows: [mockSummary] }),
        };
        return callback(client as any);
      });

      const result = await calculatePlatformConfidenceAdjustment(
        "org-1",
        "tiktok_ads"
      );

      expect(result.sampleCount).toBe(3);
      expect(result.reason).toContain("Limited accuracy history");
    });
  });
});
