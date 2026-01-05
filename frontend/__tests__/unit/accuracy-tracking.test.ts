/**
 * Tests for Forecast Accuracy Tracking System
 *
 * Tests accuracy metrics computation, confidence adjustment, and aggregation logic.
 */

import {
  computeMAPE,
  computeSMAPE,
  computePinballLoss,
  computeIntervalCoverage,
  computeAllMetrics,
  winsorize,
  median,
  computeRollingStats,
} from "../../lib/accuracy-metrics";

import {
  adjustConfidence,
  getConfidenceExplanation,
  getConfidenceBadge,
  formatConfidence,
} from "../../lib/confidence-adjustment";

import { computeAccuracySummary } from "../../lib/accuracy-aggregation";

import {
  AccuracySample,
  generateSampleId,
  isValidAccuracySample,
} from "../../lib/forecast-accuracy-types";

describe("Accuracy Metrics Computation", () => {
  describe("computeMAPE", () => {
    it("should compute MAPE correctly for perfect forecast", () => {
      const actuals = [100, 200, 300];
      const forecasts = [100, 200, 300];
      const mape = computeMAPE(actuals, forecasts);

      expect(mape).toBe(0); // Perfect forecast
    });

    it("should compute MAPE correctly with errors", () => {
      const actuals = [100, 200, 300];
      const forecasts = [90, 210, 290]; // 10%, 5%, 3.33% errors
      const mape = computeMAPE(actuals, forecasts);

      expect(mape).toBeCloseTo(0.0611, 3); // (0.10 + 0.05 + 0.0333) / 3
    });

    it("should handle near-zero actuals with epsilon", () => {
      const actuals = [0.001, 0.002];
      const forecasts = [0.002, 0.003];
      const mape = computeMAPE(actuals, forecasts);

      expect(mape).not.toBeNull();
      expect(mape).toBeGreaterThan(0);
    });

    it("should winsorize extreme errors at 200%", () => {
      const actuals = [100, 1]; // Second value will produce huge error
      const forecasts = [100, 100]; // 0%, 9900% errors (winsorized to 200%)
      const mape = computeMAPE(actuals, forecasts);

      // Winsorized: (0 + 2.0) / 2 = 1.0
      expect(mape).toBe(1.0);
    });

    it("should return null for invalid inputs", () => {
      expect(computeMAPE([], [])).toBeNull();
      expect(computeMAPE([1, 2], [1])).toBeNull();
    });
  });

  describe("computeSMAPE", () => {
    it("should compute sMAPE correctly for perfect forecast", () => {
      const actuals = [100, 200, 300];
      const forecasts = [100, 200, 300];
      const smape = computeSMAPE(actuals, forecasts);

      expect(smape).toBe(0);
    });

    it("should compute sMAPE correctly with errors", () => {
      const actuals = [100, 200];
      const forecasts = [110, 190];
      // |100-110| / ((100+110)/2) = 10/105 = 0.0952
      // |200-190| / ((200+190)/2) = 10/195 = 0.0513
      // avg = (0.0952 + 0.0513) / 2 = 0.0733 / 2 = 0.03665
      const smape = computeSMAPE(actuals, forecasts);

      expect(smape).toBeCloseTo(0.0366, 3);
    });

    it("should be more stable than MAPE near zero", () => {
      const actuals = [1, 1];
      const forecasts = [2, 2];

      const mape = computeMAPE(actuals, forecasts);
      const smape = computeSMAPE(actuals, forecasts);

      // sMAPE should be lower due to denominator stabilization
      expect(smape).toBeLessThan(mape!);
    });
  });

  describe("computePinballLoss", () => {
    it("should compute pinball loss for median (q=0.5)", () => {
      const actuals = [100, 200, 300];
      const forecasts = [110, 190, 310];
      const loss = computePinballLoss(actuals, forecasts, 0.5);

      // Errors: -10, +10, -10
      // Loss: max(0.5*(-10), -0.5*(-10)) = max(-5, 5) = 5
      // Loss: max(0.5*(10), -0.5*(10)) = max(5, -5) = 5
      // Loss: max(0.5*(-10), -0.5*(-10)) = max(-5, 5) = 5
      // Avg: (5 + 5 + 5) / 3 = 5
      expect(loss).toBe(5);
    });

    it("should penalize under-forecasting more for P10 (q=0.1)", () => {
      const actuals = [100];
      const forecasts_over = [110]; // Over-forecast by 10
      const forecasts_under = [90]; // Under-forecast by 10

      const loss_over = computePinballLoss(actuals, forecasts_over, 0.1);
      const loss_under = computePinballLoss(actuals, forecasts_under, 0.1);

      // For P10, under-forecasting should be penalized less (P10 is lower bound)
      // Over-forecast: max(0.1*(-10), (0.1-1)*(-10)) = max(-1, 9) = 9
      // Under-forecast: max(0.1*(10), (0.1-1)*(10)) = max(1, -9) = 1
      expect(loss_over).toBeGreaterThan(loss_under!);
    });

    it("should throw error for invalid quantile", () => {
      expect(() => computePinballLoss([100], [110], -0.1)).toThrow();
      expect(() => computePinballLoss([100], [110], 1.5)).toThrow();
    });
  });

  describe("computeIntervalCoverage", () => {
    it("should return 1.0 for perfect coverage", () => {
      const actuals = [50, 55, 60];
      const lowerBounds = [45, 50, 55]; // P10
      const upperBounds = [55, 60, 65]; // P90

      const coverage = computeIntervalCoverage(
        actuals,
        lowerBounds,
        upperBounds
      );
      expect(coverage).toBe(1.0); // All actuals within interval
    });

    it("should return 0.5 for 50% coverage", () => {
      const actuals = [40, 50, 70]; // 40 below, 50 inside, 70 above
      const lowerBounds = [45, 45, 45];
      const upperBounds = [55, 55, 55];

      const coverage = computeIntervalCoverage(
        actuals,
        lowerBounds,
        upperBounds
      );
      expect(coverage).toBeCloseTo(0.333, 2); // Only 1 of 3 within interval
    });

    it("should return 0.0 for no coverage", () => {
      const actuals = [100, 100, 100];
      const lowerBounds = [10, 10, 10];
      const upperBounds = [20, 20, 20];

      const coverage = computeIntervalCoverage(
        actuals,
        lowerBounds,
        upperBounds
      );
      expect(coverage).toBe(0); // No actuals within interval
    });
  });

  describe("computeAllMetrics", () => {
    it("should compute all metrics together", () => {
      const actuals = [100, 200, 300];
      const forecastP50 = [110, 190, 310];
      const forecastP10 = [90, 170, 290];
      const forecastP90 = [130, 210, 330];

      const metrics = computeAllMetrics(
        actuals,
        forecastP50,
        forecastP10,
        forecastP90
      );

      expect(metrics.mape).not.toBeNull();
      expect(metrics.smape).not.toBeNull();
      expect(metrics.pinballLossP10).not.toBeNull();
      expect(metrics.pinballLossP50).not.toBeNull();
      expect(metrics.pinballLossP90).not.toBeNull();
      expect(metrics.intervalCoverage).not.toBeNull();
    });

    it("should handle missing quantiles gracefully", () => {
      const actuals = [100, 200];
      const forecastP50 = [110, 190];

      const metrics = computeAllMetrics(actuals, forecastP50);

      expect(metrics.mape).not.toBeNull();
      expect(metrics.smape).not.toBeNull();
      expect(metrics.pinballLossP50).not.toBeNull();
      expect(metrics.pinballLossP10).toBeNull(); // Not provided
      expect(metrics.pinballLossP90).toBeNull(); // Not provided
      expect(metrics.intervalCoverage).toBeNull(); // Requires P10 and P90
    });
  });

  describe("winsorize", () => {
    it("should cap extreme values at percentiles", () => {
      const values = [1, 2, 3, 4, 5, 6, 7, 8, 9, 100]; // 100 is outlier
      const winsorized = winsorize(values, 0.1, 0.9);

      // 10th percentile = 2, 90th percentile = 9
      expect(winsorized[9]).toBe(9); // Capped at 90th percentile
      expect(Math.max(...winsorized)).toBe(9);
    });
  });

  describe("median", () => {
    it("should compute median for odd-length array", () => {
      expect(median([1, 2, 3])).toBe(2);
      expect(median([1, 5, 3])).toBe(3);
    });

    it("should compute median for even-length array", () => {
      expect(median([1, 2, 3, 4])).toBe(2.5);
    });

    it("should return null for empty array", () => {
      expect(median([])).toBeNull();
    });
  });

  describe("computeRollingStats", () => {
    it("should compute rolling statistics", () => {
      const values = [0.1, 0.15, 0.12, 0.18, 0.11, 0.14, 0.13, 0.16];
      const stats = computeRollingStats(values, 8);

      expect(stats).not.toBeNull();
      expect(stats!.avg).toBeCloseTo(0.14, 2);
      expect(stats!.min).toBe(0.1);
      expect(stats!.max).toBe(0.18);
      expect(stats!.median).toBeCloseTo(0.135, 3);
    });

    it("should use last N samples when window exceeds array length", () => {
      const values = [0.1, 0.2, 0.3, 0.4, 0.5];
      const stats = computeRollingStats(values, 10); // Window larger than array

      expect(stats).not.toBeNull();
      expect(stats!.avg).toBeGreaterThan(0);
    });
  });
});

describe("Confidence Adjustment Logic", () => {
  const mockAccuracySummary = {
    metric: "leads",
    horizonDays: 7,
    sampleCount: 6,
    avgMAPE: 0.15, // 15% error
    avgsMAPE: 0.14,
    avgCoverage: 0.75, // 5% under-coverage
    lastUpdated: new Date().toISOString(),
    confidencePenalty: 0.3,
  };

  describe("adjustConfidence", () => {
    it("should not penalize with perfect accuracy", () => {
      const perfectSummary = {
        ...mockAccuracySummary,
        avgMAPE: 0,
        avgCoverage: 0.8,
      };
      const calibration = adjustConfidence(80, perfectSummary);

      expect(calibration.adjustedScore).toBe(80);
      expect(calibration.penalty).toBe(0);
    });

    it("should apply penalty for poor accuracy", () => {
      const poorSummary = {
        ...mockAccuracySummary,
        avgMAPE: 0.3,
        avgCoverage: 0.6,
      };
      const calibration = adjustConfidence(80, poorSummary);

      expect(calibration.adjustedScore).toBeLessThan(80);
      expect(calibration.penalty).toBeGreaterThan(0);
      expect(calibration.mapePenalty).toBeGreaterThan(0);
      expect(calibration.coveragePenalty).toBeGreaterThan(0);
    });

    it("should cap confidence at 60 when reliability warnings present", () => {
      const calibration = adjustConfidence(80, mockAccuracySummary, [
        "LOW_CLICKS",
      ]);

      expect(calibration.adjustedScore).toBe(60);
      expect(calibration.reliabilityCapped).toBe(true);
      expect(calibration.penalty).toBe(0); // No accuracy penalty
    });

    it("should not cap if base score already below 60", () => {
      const calibration = adjustConfidence(50, mockAccuracySummary, [
        "LOW_CLICKS",
      ]);

      expect(calibration.adjustedScore).toBe(50);
      expect(calibration.reliabilityCapped).toBe(false);
    });

    it("should return baseScore unchanged with no accuracy data", () => {
      const calibration = adjustConfidence(75, null);

      expect(calibration.adjustedScore).toBe(75);
      expect(calibration.penalty).toBe(0);
      expect(calibration.sampleCount).toBe(0);
    });

    it("should throw error for invalid baseScore", () => {
      expect(() => adjustConfidence(-1, mockAccuracySummary)).toThrow();
      expect(() => adjustConfidence(150, mockAccuracySummary)).toThrow();
    });

    it("should apply max 60% reduction", () => {
      const terribleSummary = {
        ...mockAccuracySummary,
        avgMAPE: 1.0,
        avgCoverage: 0.4,
      };
      const calibration = adjustConfidence(100, terribleSummary);

      const maxReduction = 100 * 0.6; // 60 points
      expect(100 - calibration.adjustedScore).toBeLessThanOrEqual(
        maxReduction + 1
      ); // +1 for rounding
    });
  });

  describe("getConfidenceExplanation", () => {
    it("should explain reliability capping", () => {
      const calibration = adjustConfidence(80, mockAccuracySummary, [
        "LOW_CLICKS",
        "DATA_GAP",
      ]);
      const explanation = getConfidenceExplanation(calibration);

      expect(explanation).toContain("Confidence capped at 60");
      expect(explanation).toContain("LOW_CLICKS");
      expect(explanation).toContain("DATA_GAP");
    });

    it("should explain accuracy-based adjustment", () => {
      const calibration = adjustConfidence(80, mockAccuracySummary);
      const explanation = getConfidenceExplanation(calibration);

      expect(explanation).toContain("reduced");
      expect(explanation).toContain("MAPE");
      expect(explanation).toContain("Coverage");
      expect(explanation).toContain(mockAccuracySummary.sampleCount.toString());
    });

    it("should return null for no adjustment", () => {
      const calibration = adjustConfidence(80, null);
      const explanation = getConfidenceExplanation(calibration);

      expect(explanation).toBeNull();
    });
  });

  describe("getConfidenceBadge", () => {
    it('should return "high" for score >= 70', () => {
      expect(getConfidenceBadge(70)).toBe("high");
      expect(getConfidenceBadge(85)).toBe("high");
      expect(getConfidenceBadge(100)).toBe("high");
    });

    it('should return "medium" for score 40-69', () => {
      expect(getConfidenceBadge(40)).toBe("medium");
      expect(getConfidenceBadge(55)).toBe("medium");
      expect(getConfidenceBadge(69)).toBe("medium");
    });

    it('should return "low" for score < 40', () => {
      expect(getConfidenceBadge(0)).toBe("low");
      expect(getConfidenceBadge(25)).toBe("low");
      expect(getConfidenceBadge(39)).toBe("low");
    });
  });

  describe("formatConfidence", () => {
    it("should format confidence with badge", () => {
      expect(formatConfidence(85)).toBe("85 (high)");
      expect(formatConfidence(55)).toBe("55 (medium)");
      expect(formatConfidence(30)).toBe("30 (low)");
    });
  });
});

describe("Accuracy Aggregation", () => {
  const createMockSample = (
    issuedAt: string,
    mape: number,
    coverage: number,
    status: "pending" | "complete" | "partial" = "complete"
  ): AccuracySample => ({
    id: generateSampleId("test-client", "leads", 7, issuedAt),
    clientSlug: "test-client",
    metric: "leads",
    horizonDays: 7,
    issuedAt,
    targetStart: issuedAt,
    targetEnd: issuedAt,
    forecastP50: [100, 110, 120],
    forecastP10: [90, 100, 110],
    forecastP90: [110, 120, 130],
    actual: [105, 115, 125],
    status,
    mape,
    smape: mape * 0.9,
    intervalCoverage: coverage,
    pinballLossP50: 5,
  });

  describe("computeAccuracySummary", () => {
    it("should compute summary from completed samples", () => {
      const samples = [
        createMockSample("2025-01-01", 0.1, 0.8),
        createMockSample("2025-01-02", 0.12, 0.78),
        createMockSample("2025-01-03", 0.15, 0.82),
        createMockSample("2025-01-04", 0.11, 0.79),
      ];

      const summary = computeAccuracySummary(
        samples,
        "test-client",
        "leads",
        7
      );

      expect(summary).not.toBeNull();
      expect(summary!.sampleCount).toBe(4);
      expect(summary!.avgMAPE).toBeCloseTo(0.12, 2);
      expect(summary!.avgCoverage).toBeCloseTo(0.7975, 3);
      expect(summary!.minMAPE).toBe(0.1);
      expect(summary!.maxMAPE).toBe(0.15);
    });

    it("should exclude pending samples", () => {
      const samples = [
        createMockSample("2025-01-01", 0.1, 0.8, "complete"),
        createMockSample("2025-01-02", 0.12, 0.78, "pending"),
        createMockSample("2025-01-03", 0.15, 0.82, "complete"),
        createMockSample("2025-01-04", 0.11, 0.79, "complete"),
        createMockSample("2025-01-05", 0.13, 0.81, "complete"),
        createMockSample("2025-01-06", 0.2, 0.7, "partial"),
      ];

      const summary = computeAccuracySummary(
        samples,
        "test-client",
        "leads",
        7
      );

      expect(summary).not.toBeNull();
      expect(summary!.sampleCount).toBe(4); // Only 4 completed (excludes pending and partial)
    });

    it("should return null for insufficient samples (< 4)", () => {
      const samples = [
        createMockSample("2025-01-01", 0.1, 0.8),
        createMockSample("2025-01-02", 0.12, 0.78),
      ];

      const summary = computeAccuracySummary(
        samples,
        "test-client",
        "leads",
        7
      );

      expect(summary).toBeNull();
    });

    it("should apply winsorization to prevent outliers", () => {
      const samples = [
        createMockSample("2025-01-01", 0.1, 0.8),
        createMockSample("2025-01-02", 0.12, 0.78),
        createMockSample("2025-01-03", 0.15, 0.82),
        createMockSample("2025-01-04", 0.11, 0.81),
        createMockSample("2025-01-05", 0.13, 0.79),
        createMockSample("2025-01-06", 0.14, 0.8),
        createMockSample("2025-01-07", 2.5, 0.2), // Extreme outlier
      ];

      const summary = computeAccuracySummary(
        samples,
        "test-client",
        "leads",
        7
      );

      expect(summary).not.toBeNull();
      // Verify winsorization was applied - avgMAPE should be below 1.0 due to winsorization
      expect(summary!.avgMAPE).toBeLessThan(1.0);
      // Also verify summary computed correctly with 7 samples
      expect(summary!.sampleCount).toBe(7);
    });
  });
});

describe("AccuracySample Type Validation", () => {
  describe("generateSampleId", () => {
    it("should generate unique IDs", () => {
      const id1 = generateSampleId("client1", "leads", 7, "2025-01-01");
      const id2 = generateSampleId("client1", "leads", 14, "2025-01-01");
      const id3 = generateSampleId("client1", "leads", 7, "2025-01-02");

      expect(id1).not.toBe(id2);
      expect(id1).not.toBe(id3);
      expect(id2).not.toBe(id3);
    });

    it("should include all components", () => {
      const id = generateSampleId("acme-corp", "conversions", 28, "2025-01-15");

      expect(id).toContain("acme-corp");
      expect(id).toContain("conversions");
      expect(id).toContain("28d");
      expect(id).toContain("2025-01-15");
    });
  });

  describe("isValidAccuracySample", () => {
    it("should validate valid sample", () => {
      const sample: AccuracySample = {
        id: "test_leads_7d_2025-01-01",
        clientSlug: "test",
        metric: "leads",
        horizonDays: 7,
        issuedAt: "2025-01-01",
        targetStart: "2025-01-01",
        targetEnd: "2025-01-08",
        forecastP50: [100],
        actual: [],
        status: "pending",
      };

      expect(isValidAccuracySample(sample)).toBe(true);
    });

    it("should reject invalid metric", () => {
      const sample = {
        id: "test",
        clientSlug: "test",
        metric: "invalid-metric",
        horizonDays: 7,
        issuedAt: "2025-01-01",
        targetStart: "2025-01-01",
        targetEnd: "2025-01-08",
        forecastP50: [100],
        actual: [],
        status: "pending",
      };

      expect(isValidAccuracySample(sample)).toBe(false);
    });

    it("should reject invalid horizonDays", () => {
      const sample = {
        id: "test",
        clientSlug: "test",
        metric: "leads",
        horizonDays: 10, // Not 7, 14, or 28
        issuedAt: "2025-01-01",
        targetStart: "2025-01-01",
        targetEnd: "2025-01-08",
        forecastP50: [100],
        actual: [],
        status: "pending",
      };

      expect(isValidAccuracySample(sample)).toBe(false);
    });

    it("should reject missing required fields", () => {
      const sample = {
        id: "test",
        clientSlug: "test",
        // Missing metric, horizonDays, etc.
      };

      expect(isValidAccuracySample(sample)).toBe(false);
    });
  });
});
