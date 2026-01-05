/**
 * Unit tests for Forecast Instrumentation
 *
 * Tests the observability hooks for forecast operations.
 */

import {
  logForecastMetrics,
  logModelHistory,
  extractInstrumentationFromProjection,
  logForecastBatch,
  forecastLogger,
} from "../../../../lib/server/forecast-instrumentation";
import type { TrendProjection } from "../../../../lib/forecasting";

// Mock dependencies
jest.mock("../../../../lib/server/db", () => ({
  withPgClient: jest.fn(async (callback: any) => {
    const mockClient = {
      query: jest.fn().mockResolvedValue({ rows: [] }),
    };
    return callback(mockClient);
  }),
}));

jest.mock("../../../../lib/logger", () => ({
  createLogger: jest.fn(() => ({
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  })),
}));

describe("Forecast Instrumentation", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("logForecastMetrics", () => {
    it("logs forecast metrics to database", async () => {
      const { withPgClient } = require("../../../../lib/server/db");

      await logForecastMetrics({
        orgId: "org_123",
        metric: "Leads",
        modelUsed: "SES",
        mae: 12.5,
        smape: 8.2,
        runtimeMs: 250,
        seriesLength: 30,
        horizonDays: 14,
      });

      expect(withPgClient).toHaveBeenCalled();
      const callback = withPgClient.mock.calls[0][0];
      const mockClient = {
        query: jest.fn().mockResolvedValue({ rows: [] }),
      };
      await callback(mockClient);

      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining("INSERT INTO forecast_metrics"),
        expect.arrayContaining([
          null, // run_id
          "org_123",
          "Leads",
          "SES",
          12.5,
          null, // rmse
          8.2,
          250,
          "none",
          30,
          14,
        ])
      );
    });

    it("handles database errors gracefully", async () => {
      const { withPgClient } = require("../../../../lib/server/db");
      const mockLogger = forecastLogger;

      withPgClient.mockImplementationOnce(() => {
        throw new Error("Database connection failed");
      });

      // Should not throw
      await expect(
        logForecastMetrics({
          orgId: "org_123",
          metric: "Leads",
          modelUsed: "SES",
        })
      ).resolves.not.toThrow();

      expect(mockLogger.error).toHaveBeenCalled();
    });
  });

  describe("logModelHistory", () => {
    it("logs model history to database", async () => {
      const { withPgClient } = require("../../../../lib/server/db");

      await logModelHistory({
        orgId: "org_456",
        campaignId: "campaign_abc",
        metric: "Conversions",
        modelUsed: "Holt",
        mae: 15.3,
        smape: 10.5,
        dataQualityScore: 0.85,
        sampleSize: 45,
        intermittentFlag: false,
        notes: "Model switched due to improved accuracy",
      });

      expect(withPgClient).toHaveBeenCalled();
      const callback = withPgClient.mock.calls[0][0];
      const mockClient = {
        query: jest.fn().mockResolvedValue({ rows: [] }),
      };
      await callback(mockClient);

      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining("INSERT INTO model_history"),
        expect.arrayContaining([
          "org_456",
          "campaign_abc",
          "Conversions",
          "Holt",
          15.3,
          null, // rmse
          10.5,
          0.85,
          45,
          false,
          "Model switched due to improved accuracy",
        ])
      );
    });
  });

  describe("extractInstrumentationFromProjection", () => {
    it("extracts basic projection data", () => {
      const projection: TrendProjection = {
        metric_name: "Leads",
        period: "14_day",
        method: "moving_average",
        projected_values: [100, 105, 110],
        confidence: 0.75,
        trend_direction: "increasing",
        growth_rate: 0.05,
        backtest: {
          mae: 12.3,
          sMAPE: 8.5,
          coverage: 0.82,
        },
      };

      const result = extractInstrumentationFromProjection(
        projection,
        "org_789",
        500
      );

      expect(result).toEqual({
        orgId: "org_789",
        metric: "Leads",
        modelUsed: "moving_average",
        mae: 12.3,
        smape: 8.5,
        runtimeMs: 500,
        seriesLength: 3,
        horizonDays: 14,
      });
    });

    it("extracts foundation model metadata", () => {
      const projection: TrendProjection = {
        metric_name: "Conversions",
        period: "7_day",
        method: "foundation",
        projected_values: [50, 52],
        confidence: 0.68,
        trend_direction: "stable",
        growth_rate: 0.02,
        diagnostics: {
          foundationModel: {
            provider: "TimeGPT",
            modelVersion: "v1.2",
            latencyMs: 850,
            costUsd: 0.05,
            cacheHit: false,
          },
        },
      };

      const result = extractInstrumentationFromProjection(
        projection,
        "org_999"
      );

      expect(result.modelUsed).toBe("Foundation:TimeGPT");
      expect(result.runtimeMs).toBe(850);
    });

    it("extracts transfer learning metadata", () => {
      const projection: TrendProjection = {
        metric_name: "Spend",
        period: "30_day",
        method: "transfer_learning",
        projected_values: [1000, 1050, 1100],
        confidence: 0.82,
        trend_direction: "increasing",
        growth_rate: 0.03,
        diagnostics: {
          transferLearning: {
            seasonalAdjustment: 1.05,
            globalContribution: 0.6,
            localContribution: 0.4,
          },
        },
      };

      const result = extractInstrumentationFromProjection(
        projection,
        "org_111"
      );

      expect(result.modelUsed).toBe("TransferLearning");
    });

    it("extracts ensemble metadata", () => {
      const projection: TrendProjection = {
        metric_name: "Clicks",
        period: "14_day",
        method: "ensemble",
        projected_values: [500, 520],
        confidence: 0.78,
        trend_direction: "increasing",
        growth_rate: 0.04,
        diagnostics: {
          ensemble: {
            method1: "SES",
            method2: "Holt",
            weight1: 0.6,
            weight2: 0.4,
          },
        },
      };

      const result = extractInstrumentationFromProjection(
        projection,
        "org_222"
      );

      expect(result.modelUsed).toBe("Ensemble:SES+Holt");
    });
  });

  describe("logForecastBatch", () => {
    it("logs multiple projections in parallel", async () => {
      const projections: TrendProjection[] = [
        {
          metric_name: "Leads",
          period: "7_day",
          method: "SES",
          projected_values: [100],
          confidence: 0.7,
          trend_direction: "stable",
          growth_rate: 0,
        },
        {
          metric_name: "Conversions",
          period: "7_day",
          method: "Holt",
          projected_values: [50],
          confidence: 0.65,
          trend_direction: "decreasing",
          growth_rate: -0.02,
        },
      ];

      const { withPgClient } = require("../../../../lib/server/db");
      const queryCalls: any[] = [];

      withPgClient.mockImplementation(async (callback: any) => {
        const mockClient = {
          query: jest.fn(async (...args) => {
            queryCalls.push(args);
            return { rows: [] };
          }),
        };
        return callback(mockClient);
      });

      await logForecastBatch(projections, "org_batch", 1000);

      expect(withPgClient).toHaveBeenCalledTimes(2);
      expect(queryCalls.length).toBe(2);
    });

    it("continues batch logging even if individual logs fail", async () => {
      const projections: TrendProjection[] = [
        {
          metric_name: "Leads",
          period: "7_day",
          method: "SES",
          projected_values: [100],
          confidence: 0.7,
          trend_direction: "stable",
          growth_rate: 0,
        },
        {
          metric_name: "Conversions",
          period: "7_day",
          method: "Holt",
          projected_values: [50],
          confidence: 0.65,
          trend_direction: "decreasing",
          growth_rate: -0.02,
        },
      ];

      const { withPgClient } = require("../../../../lib/server/db");
      let callCount = 0;

      withPgClient.mockImplementation(async () => {
        callCount++;
        if (callCount === 1) {
          throw new Error("First log failed");
        }
        return { rows: [] };
      });

      // Should not throw
      await expect(
        logForecastBatch(projections, "org_batch", 1000)
      ).resolves.not.toThrow();

      expect(withPgClient).toHaveBeenCalledTimes(2);
    });
  });
});
