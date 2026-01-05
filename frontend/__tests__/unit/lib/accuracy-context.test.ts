/**
 * Unit tests for accuracy-context.ts
 *
 * Tests accuracy context computation and confidence level derivation.
 */

import {
  computeConfidenceLevel,
  calculateBadge,
  calculateTrend,
  buildAccuracyContext,
  createEmptyAccuracyContext,
  isAccuracyReliable,
  getAccuracyDescription,
  getAccuracyWarning,
  type AccuracyContext,
} from "@/lib/accuracy-context";

describe("accuracy-context", () => {
  describe("computeConfidenceLevel", () => {
    it("returns unknown when sample count is below minimum", () => {
      expect(computeConfidenceLevel("good", 85, 5)).toBe("unknown");
      expect(computeConfidenceLevel("good", 85, 9)).toBe("unknown");
    });

    it("returns low for poor accuracy badge", () => {
      expect(computeConfidenceLevel("poor", 85, 100)).toBe("low");
    });

    it("returns low for unknown accuracy badge", () => {
      expect(computeConfidenceLevel("unknown", 85, 100)).toBe("low");
    });

    it("returns high for good accuracy with sufficient samples and coverage", () => {
      // good badge + 60+ samples + coverage 70-95 = high
      expect(computeConfidenceLevel("good", 85, 60)).toBe("high");
      expect(computeConfidenceLevel("good", 80, 100)).toBe("high");
    });

    it("returns medium for good accuracy with moderate samples", () => {
      // good badge + 30-59 samples = medium
      expect(computeConfidenceLevel("good", 85, 30)).toBe("medium");
      expect(computeConfidenceLevel("good", 85, 45)).toBe("medium");
    });

    it("returns medium for fair accuracy with sufficient samples", () => {
      // fair badge + 30+ samples = medium
      expect(computeConfidenceLevel("fair", 85, 30)).toBe("medium");
      expect(computeConfidenceLevel("fair", 85, 60)).toBe("medium");
    });

    it("returns low for good accuracy with insufficient samples", () => {
      // good badge + 10-29 samples = low
      expect(computeConfidenceLevel("good", 85, 15)).toBe("low");
    });

    it("handles coverage outside optimal range for high confidence", () => {
      // Coverage > 95% = potential overfitting, not high confidence
      expect(computeConfidenceLevel("good", 98, 60)).not.toBe("high");
      // Coverage < 70% = too low for high confidence
      expect(computeConfidenceLevel("good", 65, 60)).not.toBe("high");
    });
  });

  describe("calculateBadge", () => {
    it("returns good for low sMAPE and good coverage", () => {
      expect(calculateBadge(15, 85)).toBe("good");
      expect(calculateBadge(10, 80)).toBe("good");
      expect(calculateBadge(19, 70)).toBe("good");
    });

    it("returns fair for moderate sMAPE or coverage", () => {
      expect(calculateBadge(25, 75)).toBe("fair");
      expect(calculateBadge(35, 65)).toBe("fair");
    });

    it("returns poor for high sMAPE or low coverage", () => {
      expect(calculateBadge(45, 85)).toBe("poor");
      expect(calculateBadge(15, 50)).toBe("poor");
      expect(calculateBadge(50, 50)).toBe("poor");
    });

    it("handles edge cases at thresholds", () => {
      // sMAPE exactly at 20 threshold
      expect(calculateBadge(20, 85)).toBe("fair");
      // sMAPE exactly at 40 threshold
      expect(calculateBadge(40, 65)).toBe("poor");
    });
  });

  describe("calculateTrend", () => {
    it("returns stable for undefined change", () => {
      expect(calculateTrend(undefined)).toBe("stable");
    });

    it("returns improving for significant decrease (sMAPE lowered)", () => {
      expect(calculateTrend(-10)).toBe("improving");
      expect(calculateTrend(-6)).toBe("improving");
    });

    it("returns declining for significant increase (sMAPE raised)", () => {
      expect(calculateTrend(10)).toBe("declining");
      expect(calculateTrend(6)).toBe("declining");
    });

    it("returns stable for small changes", () => {
      expect(calculateTrend(0)).toBe("stable");
      expect(calculateTrend(3)).toBe("stable");
      expect(calculateTrend(-3)).toBe("stable");
      expect(calculateTrend(5)).toBe("stable");
      expect(calculateTrend(-5)).toBe("stable");
    });
  });

  describe("buildAccuracyContext", () => {
    it("builds complete context with all computed fields", () => {
      const context = buildAccuracyContext({
        metric: "leads",
        currentSmape: 15,
        avgCoverage: 85,
        sampleCount: 60,
        windowDays: 30,
      });

      expect(context.metric).toBe("leads");
      expect(context.currentSmape).toBe(15);
      expect(context.avgCoverage).toBe(85);
      expect(context.sampleCount).toBe(60);
      expect(context.windowDays).toBe(30);
      expect(context.smapeBadge).toBe("good");
      expect(context.trend).toBe("stable");
      expect(context.confidenceLevel).toBe("high");
      expect(context.computedAt).toBeDefined();
    });

    it("calculates trend from smapeChange", () => {
      const improving = buildAccuracyContext({
        metric: "conversions",
        currentSmape: 18,
        avgCoverage: 80,
        sampleCount: 50,
        windowDays: 30,
        smapeChange: -10,
      });
      expect(improving.trend).toBe("improving");

      const declining = buildAccuracyContext({
        metric: "revenue",
        currentSmape: 25,
        avgCoverage: 75,
        sampleCount: 50,
        windowDays: 30,
        smapeChange: 15,
      });
      expect(declining.trend).toBe("declining");
    });

    it("computes low confidence for poor accuracy", () => {
      const context = buildAccuracyContext({
        metric: "leads",
        currentSmape: 50,
        avgCoverage: 60,
        sampleCount: 100,
        windowDays: 30,
      });

      expect(context.smapeBadge).toBe("poor");
      expect(context.confidenceLevel).toBe("low");
    });
  });

  describe("createEmptyAccuracyContext", () => {
    it("creates context with zero values and unknown confidence", () => {
      const context = createEmptyAccuracyContext("leads");

      expect(context.metric).toBe("leads");
      expect(context.currentSmape).toBe(0);
      expect(context.avgCoverage).toBe(0);
      expect(context.sampleCount).toBe(0);
      expect(context.windowDays).toBe(30);
      expect(context.smapeBadge).toBe("unknown");
      expect(context.confidenceLevel).toBe("unknown");
      expect(context.trend).toBe("stable");
    });

    it("uses the provided metric type", () => {
      expect(createEmptyAccuracyContext("conversions").metric).toBe(
        "conversions"
      );
      expect(createEmptyAccuracyContext("revenue").metric).toBe("revenue");
    });
  });

  describe("isAccuracyReliable", () => {
    it("returns true for high confidence", () => {
      const context = buildAccuracyContext({
        metric: "leads",
        currentSmape: 15,
        avgCoverage: 85,
        sampleCount: 60,
        windowDays: 30,
      });
      expect(isAccuracyReliable(context)).toBe(true);
    });

    it("returns true for medium confidence", () => {
      const context = buildAccuracyContext({
        metric: "leads",
        currentSmape: 25,
        avgCoverage: 75,
        sampleCount: 35,
        windowDays: 30,
      });
      expect(isAccuracyReliable(context)).toBe(true);
    });

    it("returns false for low confidence", () => {
      const context = buildAccuracyContext({
        metric: "leads",
        currentSmape: 50,
        avgCoverage: 60,
        sampleCount: 100,
        windowDays: 30,
      });
      expect(isAccuracyReliable(context)).toBe(false);
    });

    it("returns false for unknown confidence", () => {
      const context = createEmptyAccuracyContext("leads");
      expect(isAccuracyReliable(context)).toBe(false);
    });
  });

  describe("getAccuracyDescription", () => {
    it("returns appropriate descriptions for each confidence level", () => {
      const high: AccuracyContext = {
        ...createEmptyAccuracyContext("leads"),
        confidenceLevel: "high",
      };
      expect(getAccuracyDescription(high)).toContain("excellent");

      const medium: AccuracyContext = {
        ...createEmptyAccuracyContext("leads"),
        confidenceLevel: "medium",
      };
      expect(getAccuracyDescription(medium)).toContain("acceptable");

      const low: AccuracyContext = {
        ...createEmptyAccuracyContext("leads"),
        confidenceLevel: "low",
      };
      expect(getAccuracyDescription(low)).toContain("limited");

      const unknown: AccuracyContext = createEmptyAccuracyContext("leads");
      expect(getAccuracyDescription(unknown)).toContain("Insufficient");
    });
  });

  describe("getAccuracyWarning", () => {
    it("returns warning for low confidence", () => {
      const context: AccuracyContext = {
        ...createEmptyAccuracyContext("leads"),
        confidenceLevel: "low",
      };
      expect(getAccuracyWarning(context)).toContain("Low forecast confidence");
    });

    it("returns warning for unknown confidence", () => {
      const context = createEmptyAccuracyContext("leads");
      expect(getAccuracyWarning(context)).toContain("Insufficient data");
    });

    it("returns warning for declining trend", () => {
      const context: AccuracyContext = {
        ...createEmptyAccuracyContext("leads"),
        confidenceLevel: "medium",
        trend: "declining",
      };
      expect(getAccuracyWarning(context)).toContain("trending down");
    });

    it("returns undefined for good accuracy without issues", () => {
      const context: AccuracyContext = {
        ...createEmptyAccuracyContext("leads"),
        confidenceLevel: "high",
        trend: "stable",
      };
      expect(getAccuracyWarning(context)).toBeUndefined();
    });
  });
});
