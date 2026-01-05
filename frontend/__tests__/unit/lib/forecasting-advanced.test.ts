/**
 * Tests for Advanced Forecasting Module
 *
 * Coverage:
 * - Intermittent series detection
 * - Data quality scoring
 * - Croston's method
 * - SBA (Syntetos-Boylan Approximation)
 * - Rolling-origin evaluation
 */

import {
  detectIntermittent,
  computeDataQuality,
  CrostonForecaster,
  SBAForecaster,
  rollingOriginEval,
} from "@/lib/forecasting-advanced";

describe("Intermittent Series Detection", () => {
  test("detects intermittent series with >30% zeros", () => {
    const series = [100, 0, 0, 150, 0, 200, 0]; // 4/7 = 57% zeros
    expect(detectIntermittent(series)).toBe(true);
  });

  test("detects continuous series with <30% zeros", () => {
    const series = [100, 120, 150, 0, 200, 180, 160]; // 1/7 = 14% zeros
    expect(detectIntermittent(series)).toBe(false);
  });

  test("handles edge case exactly at 30% threshold", () => {
    const series = [100, 120, 150, 0, 0, 0, 200, 180, 160, 170]; // 3/10 = 30% zeros
    expect(detectIntermittent(series)).toBe(false); // Not >30%
  });

  test("handles empty series", () => {
    expect(detectIntermittent([])).toBe(false);
  });

  test("handles all-zero series", () => {
    const series = [0, 0, 0, 0, 0];
    expect(detectIntermittent(series)).toBe(true); // 100% zeros
  });
});

describe("Data Quality Scoring", () => {
  test("computes quality for clean continuous series", () => {
    const series = [100, 110, 120, 130, 140, 150];
    const quality = computeDataQuality(series);

    expect(quality.score).toBeGreaterThan(0.6); // Should be high quality
    expect(quality.missingness).toBe(0);
    expect(quality.sampleSize).toBe(6);
    expect(quality.zeroRate).toBe(0);
    expect(quality.isIntermittent).toBe(false);
  });

  test("computes quality for intermittent series", () => {
    const series = [100, 0, 0, 150, 0, 0, 200];
    const quality = computeDataQuality(series);

    expect(quality.zeroRate).toBeCloseTo(4 / 7);
    expect(quality.isIntermittent).toBe(true);
    expect(quality.score).toBeLessThan(1); // Lower due to high zero rate
  });

  test("penalizes small sample sizes", () => {
    const smallSeries = [100, 110, 120]; // Only 3 points
    const largeSeries = Array.from({ length: 30 }, (_, i) => 100 + i * 10);

    const smallQuality = computeDataQuality(smallSeries);
    const largeQuality = computeDataQuality(largeSeries);

    expect(largeQuality.score).toBeGreaterThan(smallQuality.score);
  });

  test("handles missing values correctly", () => {
    const seriesWithMissing = [100, 110, 120, 130];
    const originalLength = 10; // 6 missing values

    const quality = computeDataQuality(seriesWithMissing, originalLength);

    expect(quality.missingness).toBeCloseTo(0.6); // 6/10 missing
    expect(quality.sampleSize).toBe(4);
  });

  test("handles high variance series", () => {
    const lowVarianceSeries = [100, 101, 102, 103, 104];
    const highVarianceSeries = [10, 500, 20, 600, 30];

    const lowQuality = computeDataQuality(lowVarianceSeries);
    const highQuality = computeDataQuality(highVarianceSeries);

    expect(lowQuality.variance).toBeLessThan(highQuality.variance);
  });
});

describe("Croston Forecaster", () => {
  test("forecasts intermittent series", () => {
    const series = [100, 0, 0, 150, 0, 0, 200, 0];
    const forecaster = new CrostonForecaster(0.2);
    const forecast = forecaster.forecast(series, 7);

    expect(forecast).toHaveLength(7);
    forecast.forEach(val => {
      expect(val).toBeGreaterThanOrEqual(0);
      expect(val).toBeLessThan(300); // Reasonable range
    });
  });

  test("handles all-zero series", () => {
    const series = [0, 0, 0, 0, 0];
    const forecaster = new CrostonForecaster(0.2);
    const forecast = forecaster.forecast(series, 7);

    expect(forecast).toHaveLength(7);
    forecast.forEach(val => expect(val).toBe(0));
  });

  test("handles single non-zero value", () => {
    const series = [0, 0, 100, 0, 0];
    const forecaster = new CrostonForecaster(0.2);
    const forecast = forecaster.forecast(series, 7);

    expect(forecast).toHaveLength(7);
    forecast.forEach(val => {
      expect(val).toBeGreaterThan(0);
      expect(val).toBeLessThan(200);
    });
  });

  test("handles a single value series", () => {
    const series = [100];
    const forecaster = new CrostonForecaster(0.2);
    const forecast = forecaster.forecast(series, 7);

    expect(forecast).toHaveLength(7);
    forecast.forEach(val => expect(val).toBe(100));
  });

  test("handles different levels of intermittency", () => {
    const series31 = [100, 0, 100, 0, 100, 0, 100, 0, 100, 0]; // 50%
    const series50 = [100, 0, 100, 0, 100, 0, 100, 0, 0, 0]; // 60%
    const series90 = [100, 0, 0, 0, 0, 0, 0, 0, 0, 0]; // 90%

    const forecaster = new CrostonForecaster(0.2);

    const forecast31 = forecaster.forecast(series31, 7);
    const forecast50 = forecaster.forecast(series50, 7);
    const forecast90 = forecaster.forecast(series90, 7);

    expect(forecast31[0]).toBeCloseTo(62.88, 2);
    expect(forecast50[0]).toBeCloseTo(67.2, 1);
    expect(forecast90[0]).toBeCloseTo(100, 5);
  });

  test("provides confidence intervals", () => {
    const series = [100, 0, 0, 150, 0, 0, 200];
    const forecaster = new CrostonForecaster(0.2);
    const result = forecaster.forecastWithCI(series, 7);

    expect(result.point).toHaveLength(7);
    expect(result.p10).toHaveLength(7);
    expect(result.p50).toHaveLength(7);
    expect(result.p90).toHaveLength(7);

    // Check confidence interval ordering: p10 <= p50 <= p90
    for (let i = 0; i < 7; i++) {
      expect(result.p10[i]).toBeLessThanOrEqual(result.p50[i] ?? 0);
      expect(result.p50[i]).toBeLessThanOrEqual(result.p90[i] ?? 0);
    }
  });

  test("handles insufficient data gracefully", () => {
    const series = [100];
    const forecaster = new CrostonForecaster(0.2);
    const forecast = forecaster.forecast(series, 7);

    expect(forecast).toHaveLength(7);
    forecast.forEach(val => expect(val).toBe(100)); // Naive forecast
  });
});

describe("SBA Forecaster", () => {
  test("applies bias correction to Croston", () => {
    const series = [100, 0, 0, 150, 0, 0, 200];
    const alpha = 0.2;

    const croston = new CrostonForecaster(alpha);
    const sba = new SBAForecaster(alpha);

    const crostonForecast = croston.forecast(series, 7);
    const sbaForecast = sba.forecast(series, 7);

    const adjustmentFactor = 1 - alpha / 2;

    // SBA should equal Croston * adjustment factor
    for (let i = 0; i < 7; i++) {
      expect(sbaForecast[i]).toBeCloseTo(
        (crostonForecast[i] ?? 0) * adjustmentFactor
      );
    }
  });

  test("provides lower forecasts than Croston (bias correction)", () => {
    const series = [100, 0, 0, 150, 0, 0, 200];

    const croston = new CrostonForecaster(0.2);
    const sba = new SBAForecaster(0.2);

    const crostonForecast = croston.forecast(series, 7);
    const sbaForecast = sba.forecast(series, 7);

    // SBA should be slightly lower due to bias correction
    for (let i = 0; i < 7; i++) {
      expect(sbaForecast[i]).toBeLessThan(crostonForecast[i] ?? 0);
    }
  });

  test("handles edge cases same as Croston", () => {
    const series = [0, 0, 0, 0];
    const sba = new SBAForecaster(0.2);
    const forecast = sba.forecast(series, 7);

    expect(forecast).toHaveLength(7);
    forecast.forEach(val => expect(val).toBe(0));
  });
});

describe("Rolling-Origin Evaluation", () => {
  test("evaluates model performance with rolling windows", () => {
    const series = Array.from({ length: 30 }, (_, i) => 100 + i * 10);
    const forecaster = new CrostonForecaster(0.2);

    const performance = rollingOriginEval(series, forecaster, 7, 14);

    expect(performance.modelName).toBe("CrostonForecaster");
    expect(performance.mae).toBeGreaterThan(0);
    expect(performance.rmse).toBeGreaterThan(0);
    expect(performance.smape).toBeGreaterThanOrEqual(0);
    expect(performance.smape).toBeLessThanOrEqual(100);
    expect(performance.runtime).toBeGreaterThanOrEqual(0);
  });

  test("handles insufficient data", () => {
    const series = [100, 110, 120]; // Too short
    const forecaster = new CrostonForecaster(0.2);

    const performance = rollingOriginEval(series, forecaster, 7, 14);

    expect(performance.mae).toBe(Infinity);
    expect(performance.rmse).toBe(Infinity);
    expect(performance.smape).toBe(100);
  });

  test("compares different models objectively", () => {
    const series = [100, 0, 0, 150, 0, 0, 200, 0, 0, 250, 0, 0, 300, 0, 0, 350];

    const croston = new CrostonForecaster(0.2);
    const sba = new SBAForecaster(0.2);

    const crostonPerf = rollingOriginEval(series, croston, 3, 8);
    const sbaPerf = rollingOriginEval(series, sba, 3, 8);

    // Both should have valid performance metrics
    expect(crostonPerf.mae).toBeLessThan(Infinity);
    expect(sbaPerf.mae).toBeLessThan(Infinity);

    // Both should complete in reasonable time
    expect(crostonPerf.runtime).toBeLessThan(1000); // Less than 1 second
    expect(sbaPerf.runtime).toBeLessThan(1000);
  });
});

describe("Integration: Model Selection Workflow", () => {
  test("selects appropriate model based on series characteristics", () => {
    // Continuous series - should prefer traditional models
    const continuousSeries = [100, 110, 120, 130, 140, 150];
    const continuousQuality = computeDataQuality(continuousSeries);
    expect(continuousQuality.isIntermittent).toBe(false);

    // Intermittent series - should prefer Croston/SBA
    const intermittentSeries = [100, 0, 0, 150, 0, 0, 200];
    const intermittentQuality = computeDataQuality(intermittentSeries);
    expect(intermittentQuality.isIntermittent).toBe(true);
  });

  test("data quality score guides model selection", () => {
    const highQualitySeries = Array.from(
      { length: 30 },
      (_, i) => 100 + i * 10
    );
    const lowQualitySeries = [100, 0, 120]; // Small, sparse

    const highQuality = computeDataQuality(highQualitySeries);
    const lowQuality = computeDataQuality(lowQualitySeries);

    expect(highQuality.score).toBeGreaterThan(lowQuality.score);
    expect(highQuality.sampleSize).toBeGreaterThan(lowQuality.sampleSize);
  });
});
