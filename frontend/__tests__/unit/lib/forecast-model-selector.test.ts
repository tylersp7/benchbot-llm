/**
 * Forecast Model Selector Tests
 *
 * Tests for the D3 feedback loop that selects the best forecast model
 * based on historical accuracy data.
 */

import {
  getBestModel,
  recordPrediction,
  recordPredictions,
  calculatePredictionAccuracy,
  type ForecastPrediction,
} from "../../../lib/server/forecast-model-selector";

// Mock the database
jest.mock("@/lib/server/db", () => ({
  withPgClient: jest.fn(),
}));

import { withPgClient } from "@/lib/server/db";

describe("forecast-model-selector", () => {
  const mockClient = {
    query: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (withPgClient as jest.Mock).mockImplementation(callback =>
      callback(mockClient)
    );
  });

  describe("getBestModel", () => {
    it("returns model from database function", async () => {
      mockClient.query.mockResolvedValueOnce({
        rows: [{ model_type: "arima" }],
      });

      const result = await getBestModel(
        "conversions",
        "ecommerce",
        "google_ads",
        7
      );

      expect(result).toBe("arima");
      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining("get_best_forecast_model"),
        ["conversions", "ecommerce", "google_ads", 7]
      );
    });

    it("returns ensemble as default when no data", async () => {
      mockClient.query.mockResolvedValueOnce({
        rows: [{ model_type: null }],
      });

      const result = await getBestModel("conversions");

      expect(result).toBe("ensemble");
    });

    it("returns ensemble on database error", async () => {
      mockClient.query.mockRejectedValueOnce(new Error("DB error"));

      const result = await getBestModel("conversions");

      expect(result).toBe("ensemble");
    });

    it("validates returned model type", async () => {
      mockClient.query.mockResolvedValueOnce({
        rows: [{ model_type: "invalid_model" }],
      });

      const result = await getBestModel("conversions");

      expect(result).toBe("ensemble");
    });
  });

  describe("recordPrediction", () => {
    const mockPrediction: ForecastPrediction = {
      orgId: "org_123",
      modelType: "arima",
      metricType: "conversions",
      platform: "google_ads",
      predictionDate: new Date("2025-01-15"),
      predictedValue: 100,
      confidenceLower: 80,
      confidenceUpper: 120,
      horizonDays: 7,
      context: { mode: "pro", volatility: 0.2 },
    };

    it("inserts prediction and returns id", async () => {
      mockClient.query.mockResolvedValueOnce({
        rows: [{ id: "pred_123" }],
      });

      const result = await recordPrediction(mockPrediction);

      expect(result).toBe("pred_123");
      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining("INSERT INTO forecast_predictions"),
        expect.arrayContaining([
          "org_123",
          "arima",
          "conversions",
          "google_ads",
          expect.any(Date),
          100,
          80,
          120,
          7,
          expect.any(String), // JSON context
        ])
      );
    });

    it("handles null optional fields", async () => {
      mockClient.query.mockResolvedValueOnce({
        rows: [{ id: "pred_456" }],
      });

      const prediction: ForecastPrediction = {
        orgId: "org_123",
        modelType: "ensemble",
        metricType: "revenue",
        predictionDate: new Date("2025-01-15"),
        predictedValue: 500,
        horizonDays: 14,
      };

      const result = await recordPrediction(prediction);

      expect(result).toBe("pred_456");
      expect(mockClient.query).toHaveBeenCalledWith(
        expect.any(String),
        expect.arrayContaining([
          "org_123",
          "ensemble",
          "revenue",
          null, // platform
          expect.any(Date),
          500,
          null, // confidenceLower
          null, // confidenceUpper
          14,
          null, // context
        ])
      );
    });

    it("returns null on error", async () => {
      const consoleSpy = jest
        .spyOn(console, "error")
        .mockImplementation(() => {});
      mockClient.query.mockRejectedValueOnce(new Error("Insert failed"));

      const result = await recordPrediction(mockPrediction);

      expect(result).toBeNull();
      consoleSpy.mockRestore();
    });
  });

  describe("recordPredictions", () => {
    it("inserts multiple predictions in batch", async () => {
      mockClient.query.mockResolvedValueOnce({ rowCount: 3 });

      const predictions: ForecastPrediction[] = [
        {
          orgId: "org_123",
          modelType: "arima",
          metricType: "conversions",
          predictionDate: new Date("2025-01-15"),
          predictedValue: 100,
          horizonDays: 1,
        },
        {
          orgId: "org_123",
          modelType: "arima",
          metricType: "conversions",
          predictionDate: new Date("2025-01-16"),
          predictedValue: 105,
          horizonDays: 2,
        },
        {
          orgId: "org_123",
          modelType: "arima",
          metricType: "conversions",
          predictionDate: new Date("2025-01-17"),
          predictedValue: 110,
          horizonDays: 3,
        },
      ];

      const result = await recordPredictions(predictions);

      expect(result).toBe(3);
      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining("INSERT INTO forecast_predictions"),
        expect.any(Array)
      );
    });

    it("returns 0 for empty array", async () => {
      const result = await recordPredictions([]);

      expect(result).toBe(0);
      expect(mockClient.query).not.toHaveBeenCalled();
    });

    it("returns 0 on error", async () => {
      const consoleSpy = jest
        .spyOn(console, "error")
        .mockImplementation(() => {});
      mockClient.query.mockRejectedValueOnce(new Error("Batch insert failed"));

      const predictions: ForecastPrediction[] = [
        {
          orgId: "org_123",
          modelType: "arima",
          metricType: "conversions",
          predictionDate: new Date("2025-01-15"),
          predictedValue: 100,
          horizonDays: 1,
        },
      ];

      const result = await recordPredictions(predictions);

      expect(result).toBe(0);
      consoleSpy.mockRestore();
    });
  });

  describe("calculatePredictionAccuracy", () => {
    it("calculates absolute and percentage error", () => {
      const result = calculatePredictionAccuracy(100, 110);

      expect(result.absoluteError).toBe(10);
      expect(result.percentageError).toBeCloseTo(9.09, 1);
    });

    it("handles zero actual value", () => {
      const result = calculatePredictionAccuracy(10, 0);

      expect(result.absoluteError).toBe(10);
      expect(result.percentageError).toBe(100); // Predicted non-zero, actual zero = 100% error
    });

    it("handles both zero values", () => {
      const result = calculatePredictionAccuracy(0, 0);

      expect(result.absoluteError).toBe(0);
      expect(result.percentageError).toBe(0);
    });

    it("handles negative error (under-prediction)", () => {
      const result = calculatePredictionAccuracy(90, 100);

      expect(result.absoluteError).toBe(10);
      expect(result.percentageError).toBe(10);
    });
  });
});
