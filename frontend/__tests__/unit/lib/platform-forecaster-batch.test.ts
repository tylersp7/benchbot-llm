/**
 * Tests for batch query functions in platform-forecaster
 *
 * These functions reduce N+1 query patterns by fetching data
 * for multiple platforms in a single database query.
 */

import {
  queryBatchPlatformMetrics,
  batchCheckPlatformDataSufficiency,
} from "../../../lib/server/platform-forecaster";
import { withPgClient } from "../../../lib/server/db";
import type {
  Platform,
  ForecastMetric,
} from "../../../types/platform-forecast";

// Mock the database module
jest.mock("../../../lib/server/db", () => ({
  withPgClient: jest.fn(),
}));

const mockWithPgClient = withPgClient as jest.Mock;

describe("platform-forecaster batch functions", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("queryBatchPlatformMetrics", () => {
    const orgId = "org_123";
    const platforms: Platform[] = ["google_ads", "meta_ads"];
    const metrics: ForecastMetric[] = ["spend", "conversions"];
    const dateRange = { start: "2024-01-01", end: "2024-01-31" };

    it("should return empty map for empty platforms array", async () => {
      const result = await queryBatchPlatformMetrics(
        orgId,
        [],
        metrics,
        dateRange
      );
      expect(result.size).toBe(0);
      expect(mockWithPgClient).not.toHaveBeenCalled();
    });

    it("should return empty map for empty metrics array", async () => {
      const result = await queryBatchPlatformMetrics(
        orgId,
        platforms,
        [],
        dateRange
      );
      expect(result.size).toBe(0);
      expect(mockWithPgClient).not.toHaveBeenCalled();
    });

    it("should execute a single query for multiple platforms and metrics", async () => {
      const mockClient = {
        query: jest.fn().mockResolvedValue({
          rows: [
            {
              channel: "google_ads",
              metric_type: "spend",
              date: "2024-01-01",
              value: 100,
            },
            {
              channel: "google_ads",
              metric_type: "spend",
              date: "2024-01-02",
              value: 150,
            },
            {
              channel: "google_ads",
              metric_type: "conversions",
              date: "2024-01-01",
              value: 10,
            },
            {
              channel: "meta",
              metric_type: "spend",
              date: "2024-01-01",
              value: 200,
            },
            {
              channel: "meta",
              metric_type: "conversions",
              date: "2024-01-01",
              value: 20,
            },
          ],
        }),
      };

      mockWithPgClient.mockImplementation(fn => fn(mockClient));

      const result = await queryBatchPlatformMetrics(
        orgId,
        platforms,
        metrics,
        dateRange
      );

      // Should only make one query call
      expect(mockClient.query).toHaveBeenCalledTimes(1);

      // Should group by platform:metric
      expect(result.get("google_ads:spend")).toEqual([
        { date: "2024-01-01", value: 100 },
        { date: "2024-01-02", value: 150 },
      ]);
      expect(result.get("google_ads:conversions")).toEqual([
        { date: "2024-01-01", value: 10 },
      ]);
      expect(result.get("meta_ads:spend")).toEqual([
        { date: "2024-01-01", value: 200 },
      ]);
    });

    it("should handle empty query results", async () => {
      const mockClient = {
        query: jest.fn().mockResolvedValue({ rows: [] }),
      };

      mockWithPgClient.mockImplementation(fn => fn(mockClient));

      const result = await queryBatchPlatformMetrics(
        orgId,
        platforms,
        metrics,
        dateRange
      );

      expect(result.size).toBe(0);
    });

    it("should convert string values to numbers", async () => {
      const mockClient = {
        query: jest.fn().mockResolvedValue({
          rows: [
            {
              channel: "google_ads",
              metric_type: "spend",
              date: "2024-01-01",
              value: "100.50",
            },
          ],
        }),
      };

      mockWithPgClient.mockImplementation(fn => fn(mockClient));

      const result = await queryBatchPlatformMetrics(
        orgId,
        platforms,
        metrics,
        dateRange
      );

      expect(result.get("google_ads:spend")?.[0].value).toBe(100.5);
    });
  });

  describe("batchCheckPlatformDataSufficiency", () => {
    const orgId = "org_123";
    const platforms: Platform[] = ["google_ads", "meta_ads", "linkedin_ads"];

    it("should return empty map for empty platforms array", async () => {
      const result = await batchCheckPlatformDataSufficiency(orgId, []);
      expect(result.size).toBe(0);
      expect(mockWithPgClient).not.toHaveBeenCalled();
    });

    it("should execute a single query for multiple platforms", async () => {
      const mockClient = {
        query: jest.fn().mockResolvedValue({
          rows: [
            { channel: "google_ads", data_points: 45, conversion_volume: 150 },
            { channel: "meta", data_points: 20, conversion_volume: 50 },
            { channel: "linkedin_ads", data_points: 5, conversion_volume: 2 },
          ],
        }),
      };

      mockWithPgClient.mockImplementation(fn => fn(mockClient));

      const result = await batchCheckPlatformDataSufficiency(orgId, platforms);

      // Should only make one query call
      expect(mockClient.query).toHaveBeenCalledTimes(1);

      // Check results for each platform
      expect(result.size).toBe(3);
    });

    it("should return validated status for sufficient data", async () => {
      const mockClient = {
        query: jest.fn().mockResolvedValue({
          rows: [
            { channel: "google_ads", data_points: 45, conversion_volume: 150 },
          ],
        }),
      };

      mockWithPgClient.mockImplementation(fn => fn(mockClient));

      const result = await batchCheckPlatformDataSufficiency(orgId, [
        "google_ads",
      ]);

      const googleAds = result.get("google_ads");
      expect(googleAds?.status).toBe("validated");
      expect(googleAds?.sufficient).toBe(true);
      expect(googleAds?.dataPoints).toBe(45);
      expect(googleAds?.conversionVolume).toBe(150);
    });

    it("should return industry_only status for partial data", async () => {
      const mockClient = {
        query: jest.fn().mockResolvedValue({
          rows: [
            { channel: "google_ads", data_points: 15, conversion_volume: 5 },
          ],
        }),
      };

      mockWithPgClient.mockImplementation(fn => fn(mockClient));

      const result = await batchCheckPlatformDataSufficiency(orgId, [
        "google_ads",
      ]);

      const googleAds = result.get("google_ads");
      expect(googleAds?.status).toBe("industry_only");
      expect(googleAds?.sufficient).toBe(false);
    });

    it("should return insufficient_data status for minimal data", async () => {
      const mockClient = {
        query: jest.fn().mockResolvedValue({
          rows: [
            { channel: "google_ads", data_points: 3, conversion_volume: 1 },
          ],
        }),
      };

      mockWithPgClient.mockImplementation(fn => fn(mockClient));

      const result = await batchCheckPlatformDataSufficiency(orgId, [
        "google_ads",
      ]);

      const googleAds = result.get("google_ads");
      expect(googleAds?.status).toBe("insufficient_data");
      expect(googleAds?.sufficient).toBe(false);
    });

    it("should initialize missing platforms with insufficient_data status", async () => {
      const mockClient = {
        query: jest.fn().mockResolvedValue({
          rows: [
            // Only google_ads returns data, meta_ads has no data
            { channel: "google_ads", data_points: 45, conversion_volume: 150 },
          ],
        }),
      };

      mockWithPgClient.mockImplementation(fn => fn(mockClient));

      const result = await batchCheckPlatformDataSufficiency(orgId, [
        "google_ads",
        "meta_ads",
      ]);

      // google_ads should have data
      expect(result.get("google_ads")?.status).toBe("validated");

      // meta_ads should be initialized with insufficient_data
      const metaAds = result.get("meta_ads");
      expect(metaAds?.status).toBe("insufficient_data");
      expect(metaAds?.dataPoints).toBe(0);
      expect(metaAds?.conversionVolume).toBe(0);
    });

    it("should handle meta channel name mapping", async () => {
      const mockClient = {
        query: jest.fn().mockResolvedValue({
          rows: [{ channel: "meta", data_points: 30, conversion_volume: 100 }],
        }),
      };

      mockWithPgClient.mockImplementation(fn => fn(mockClient));

      const result = await batchCheckPlatformDataSufficiency(orgId, [
        "meta_ads",
      ]);

      // Should map 'meta' channel back to 'meta_ads' platform
      expect(result.get("meta_ads")?.status).toBe("validated");
    });
  });

  describe("query efficiency", () => {
    it("should reduce N+1 queries to single query", async () => {
      const orgId = "org_123";
      const platforms: Platform[] = [
        "google_ads",
        "meta_ads",
        "linkedin_ads",
        "tiktok_ads",
        "microsoft_ads",
      ];

      const mockClient = {
        query: jest.fn().mockResolvedValue({
          rows: platforms.map(p => ({
            channel: p === "meta_ads" ? "meta" : p,
            data_points: 30,
            conversion_volume: 50,
          })),
        }),
      };

      mockWithPgClient.mockImplementation(fn => fn(mockClient));

      await batchCheckPlatformDataSufficiency(orgId, platforms);

      // Key assertion: only 1 query instead of 5
      expect(mockClient.query).toHaveBeenCalledTimes(1);
    });
  });
});
