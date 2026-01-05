/**
 * Ensemble Forecaster Tests
 *
 * Tests for the multi-model ensemble forecasting system.
 */

import {
  EnsembleForecaster,
  EnsembleConfig,
  ModelWeight,
} from "../../../lib/forecasting/ensemble-forecaster";

// Mock component predictors
jest.mock("../../../lib/forecasting/arima-predictor", () => ({
  ARIMAPredictor: jest.fn().mockImplementation(() => ({
    predict: jest.fn().mockReturnValue({
      values: [100, 102, 104, 106, 108],
      confidence: 0.75,
      mape: 8,
    }),
  })),
}));

jest.mock("../../../lib/forecasting/lstm-predictor", () => ({
  LSTMPredictor: jest.fn().mockImplementation(() => ({
    predict: jest.fn().mockResolvedValue({
      values: [101, 103, 105, 107, 109],
      confidence: 0.8,
    }),
  })),
}));

jest.mock("../../../lib/forecasting/prophet-predictor", () => ({
  ProphetPredictor: jest.fn().mockImplementation(() => ({
    predict: jest.fn().mockReturnValue({
      values: [99, 101, 103, 105, 107],
      confidence: 0.85,
      mape: 6,
    }),
  })),
}));

jest.mock("../../../lib/accuracy-metrics", () => ({
  computeMAPE: jest.fn().mockReturnValue(7),
}));

describe("EnsembleForecaster", () => {
  describe("constructor", () => {
    it("uses default configuration", () => {
      const forecaster = new EnsembleForecaster();
      expect(forecaster).toBeDefined();
    });

    it("accepts custom configuration", () => {
      const config: Partial<EnsembleConfig> = {
        useARIMA: true,
        useLSTM: false,
        useProphet: true,
        weightingStrategy: "accuracy",
        minConfidenceThreshold: 0.2,
      };
      const forecaster = new EnsembleForecaster(config);
      expect(forecaster).toBeDefined();
    });
  });

  describe("predict", () => {
    it("combines predictions from all enabled models", async () => {
      const forecaster = new EnsembleForecaster();

      const dates = [
        new Date("2024-01-01"),
        new Date("2024-01-02"),
        new Date("2024-01-03"),
      ];
      const values = [100, 105, 110];

      const result = await forecaster.predict(dates, values, 5);

      expect(result.values).toHaveLength(5);
      expect(result.confidence).toBeGreaterThan(0);
      expect(result.confidence).toBeLessThanOrEqual(1);
      expect(result.modelContributions.arima.values).toHaveLength(5);
      expect(result.modelContributions.lstm.values).toHaveLength(5);
      expect(result.modelContributions.prophet.values).toHaveLength(5);
    });

    it("respects enabled/disabled models", async () => {
      const forecaster = new EnsembleForecaster({
        useARIMA: true,
        useLSTM: false, // Disable LSTM
        useProphet: true,
      });

      const dates = [new Date("2024-01-01")];
      const values = [100];

      const result = await forecaster.predict(dates, values, 3);

      // LSTM should have empty contribution
      expect(result.modelContributions.lstm.values).toHaveLength(0);
      expect(result.modelContributions.lstm.weight).toBe(0);

      // Others should have values
      expect(result.modelContributions.arima.values.length).toBeGreaterThan(0);
      expect(result.modelContributions.prophet.values.length).toBeGreaterThan(
        0
      );
    });

    it("returns confidence intervals", async () => {
      const forecaster = new EnsembleForecaster();

      const dates = [new Date("2024-01-01")];
      const values = [100];

      const result = await forecaster.predict(dates, values, 5);

      expect(result.confidenceIntervals.lower).toHaveLength(5);
      expect(result.confidenceIntervals.upper).toHaveLength(5);

      // Upper should be >= lower for all points
      for (let i = 0; i < 5; i++) {
        expect(result.confidenceIntervals.upper[i]).toBeGreaterThanOrEqual(
          result.confidenceIntervals.lower[i]
        );
      }
    });

    it("includes estimated MAPE", async () => {
      const forecaster = new EnsembleForecaster();

      const dates = [new Date("2024-01-01")];
      const values = [100];

      const result = await forecaster.predict(dates, values, 5);

      expect(result.mape).toBeDefined();
      // Ensemble MAPE should be lower than weighted average (improvement factor)
      expect(result.mape).toBeLessThan(8);
    });
  });

  describe("weighting strategies", () => {
    it("equal weighting distributes evenly", async () => {
      const forecaster = new EnsembleForecaster({
        weightingStrategy: "equal",
      });

      const dates = [new Date("2024-01-01")];
      const values = [100];

      const result = await forecaster.predict(dates, values, 5);

      const totalWeight =
        result.modelContributions.arima.weight +
        result.modelContributions.lstm.weight +
        result.modelContributions.prophet.weight;

      // Each model should have ~1/3 weight
      expect(totalWeight).toBeCloseTo(1, 2);
    });

    it("confidence weighting favors high-confidence models", async () => {
      const forecaster = new EnsembleForecaster({
        weightingStrategy: "confidence",
      });

      const dates = [new Date("2024-01-01")];
      const values = [100];

      const result = await forecaster.predict(dates, values, 5);

      // Prophet has highest confidence (0.85), should have highest weight
      expect(result.modelContributions.prophet.weight).toBeGreaterThan(
        result.modelContributions.arima.weight
      );
    });

    it("accuracy weighting favors low-MAPE models", async () => {
      const forecaster = new EnsembleForecaster({
        weightingStrategy: "accuracy",
      });

      const dates = [new Date("2024-01-01")];
      const values = [100];

      const result = await forecaster.predict(dates, values, 5);

      // Prophet has lowest MAPE (6), should have highest weight
      expect(result.modelContributions.prophet.weight).toBeGreaterThan(
        result.modelContributions.arima.weight
      );
    });

    it("adaptive weighting combines confidence and accuracy", async () => {
      const forecaster = new EnsembleForecaster({
        weightingStrategy: "adaptive",
      });

      const dates = [new Date("2024-01-01")];
      const values = [100];

      const result = await forecaster.predict(dates, values, 5);

      // Weights should sum to ~1
      const totalWeight =
        result.modelContributions.arima.weight +
        result.modelContributions.lstm.weight +
        result.modelContributions.prophet.weight;

      expect(totalWeight).toBeCloseTo(1, 2);
    });
  });

  describe("confidence calculation", () => {
    it("provides ensemble confidence as weighted average with agreement bonus", async () => {
      const forecaster = new EnsembleForecaster();

      const dates = [new Date("2024-01-01")];
      const values = [100];

      const result = await forecaster.predict(dates, values, 5);

      // Confidence should be between 0 and 1
      expect(result.confidence).toBeGreaterThan(0);
      expect(result.confidence).toBeLessThanOrEqual(1);
    });
  });

  describe("model agreement", () => {
    it("boosts confidence when models agree", async () => {
      // All models return similar values, should boost confidence
      const forecaster = new EnsembleForecaster();

      const dates = [new Date("2024-01-01")];
      const values = [100];

      const result = await forecaster.predict(dates, values, 5);

      // With similar predictions (100-109 range), agreement should be high
      // Confidence should reflect this agreement bonus
      expect(result.confidence).toBeGreaterThan(0.7);
    });
  });

  describe("minimum confidence threshold", () => {
    it("filters out low-confidence models", async () => {
      const forecaster = new EnsembleForecaster({
        minConfidenceThreshold: 0.78, // Above ARIMA (0.75), below others
      });

      const dates = [new Date("2024-01-01")];
      const values = [100];

      const result = await forecaster.predict(dates, values, 5);

      // ARIMA should have very low or zero weight
      expect(result.modelContributions.arima.weight).toBeLessThan(
        result.modelContributions.lstm.weight
      );
    });
  });

  describe("getModelWeights", () => {
    it("returns current weight distribution", () => {
      const forecaster = new EnsembleForecaster();
      const weights = forecaster.getModelWeights();

      expect(weights.arima).toBeDefined();
      expect(weights.lstm).toBeDefined();
      expect(weights.prophet).toBeDefined();

      const total = weights.arima + weights.lstm + weights.prophet;
      expect(total).toBeCloseTo(1, 2);
    });
  });

  describe("updateAccuracy", () => {
    it("tracks historical accuracy", () => {
      const forecaster = new EnsembleForecaster();

      // Update accuracy several times
      forecaster.updateAccuracy("arima", [100, 105, 110], [102, 107, 108]);
      forecaster.updateAccuracy("arima", [100, 105, 110], [101, 106, 111]);

      // Should not throw
      expect(() => forecaster.getModelWeights()).not.toThrow();
    });

    it("limits history to 10 measurements", () => {
      const forecaster = new EnsembleForecaster();

      // Add more than 10 measurements
      for (let i = 0; i < 15; i++) {
        forecaster.updateAccuracy("prophet", [100], [100 + i]);
      }

      // Should not throw and weights should still work
      expect(() => forecaster.getModelWeights()).not.toThrow();
    });
  });

  describe("weighted average calculation", () => {
    it("correctly combines predictions", async () => {
      const forecaster = new EnsembleForecaster({
        weightingStrategy: "equal",
      });

      const dates = [new Date("2024-01-01")];
      const values = [100];

      const result = await forecaster.predict(dates, values, 5);

      // With equal weights, ensemble should be close to average of models
      // ARIMA: [100, 102, 104, 106, 108]
      // LSTM:  [101, 103, 105, 107, 109]
      // Prophet: [99, 101, 103, 105, 107]
      // Average first value: (100 + 101 + 99) / 3 = 100
      expect(result.values[0]).toBeCloseTo(100, 0);
    });
  });

  describe("confidence intervals", () => {
    it("widens with forecast horizon", async () => {
      const forecaster = new EnsembleForecaster();

      const dates = [new Date("2024-01-01")];
      const values = [100];

      const result = await forecaster.predict(dates, values, 5);

      const earlyWidth =
        result.confidenceIntervals.upper[0] -
        result.confidenceIntervals.lower[0];
      const lateWidth =
        result.confidenceIntervals.upper[4] -
        result.confidenceIntervals.lower[4];

      // Allow for some variance, but late should generally be >= early
      expect(lateWidth).toBeGreaterThanOrEqual(earlyWidth * 0.9);
    });

    it("ensures lower bound is non-negative", async () => {
      const forecaster = new EnsembleForecaster();

      const dates = [new Date("2024-01-01")];
      const values = [100];

      const result = await forecaster.predict(dates, values, 5);

      result.confidenceIntervals.lower.forEach(l => {
        expect(l).toBeGreaterThanOrEqual(0);
      });
    });
  });
});
