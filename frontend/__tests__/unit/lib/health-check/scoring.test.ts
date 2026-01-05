/**
 * Health Check Scoring Engine Tests
 *
 * Tests for the heuristic-based scoring algorithm.
 */

import {
  calculateScore,
  calculateConfidence,
  getScoreGrade,
  getScoreColor,
  INDUSTRY_BENCHMARKS,
  GOAL_PLATFORM_FIT,
} from "@/lib/health-check/scoring";
import type { HealthCheckInput } from "@/types/health-check";

describe("Health Check Scoring Engine", () => {
  const createInput = (
    overrides?: Partial<HealthCheckInput>
  ): HealthCheckInput => ({
    monthlyAdSpend: 10000,
    platforms: ["both"],
    industry: "ecommerce",
    primaryGoal: "purchases",
    ...overrides,
  });

  describe("calculateScore", () => {
    describe("Spend Scoring", () => {
      it("scores low for spending below minimum threshold", () => {
        const input = createInput({ monthlyAdSpend: 1000 });
        const scores = calculateScore(input);
        expect(scores.spendScore).toBeLessThan(50);
      });

      it("scores high for spending in optimal range", () => {
        const input = createInput({ monthlyAdSpend: 50000 });
        const scores = calculateScore(input);
        expect(scores.spendScore).toBeGreaterThanOrEqual(90);
      });

      it("reduces score for excessive spending", () => {
        const input = createInput({ monthlyAdSpend: 500000 });
        const scores = calculateScore(input);
        expect(scores.spendScore).toBeLessThan(90);
        expect(scores.spendScore).toBeGreaterThanOrEqual(70);
      });
    });

    describe("Platform Fit Scoring", () => {
      it("scores high for platform-goal alignment", () => {
        // Meta is best for purchases/e-commerce
        const input = createInput({
          platforms: ["meta"],
          primaryGoal: "purchases",
        });
        const scores = calculateScore(input);
        expect(scores.platformFitScore).toBeGreaterThanOrEqual(80);
      });

      it("scores highest for both platforms", () => {
        const input = createInput({ platforms: ["both"] });
        const scores = calculateScore(input);
        expect(scores.platformFitScore).toBeGreaterThanOrEqual(90);
      });

      it("scores lower for misaligned platform-goal", () => {
        // Meta is less optimal for calls
        const input = createInput({
          platforms: ["meta"],
          primaryGoal: "calls",
        });
        const scores = calculateScore(input);
        expect(scores.platformFitScore).toBeLessThan(70);
      });

      it("scores high for Google with call goals", () => {
        const input = createInput({
          platforms: ["google"],
          primaryGoal: "calls",
        });
        const scores = calculateScore(input);
        expect(scores.platformFitScore).toBeGreaterThanOrEqual(90);
      });
    });

    describe("Efficiency Scoring", () => {
      it("returns 0 efficiency score without advanced metrics", () => {
        const input = createInput();
        const scores = calculateScore(input);
        expect(scores.efficiencyScore).toBe(0);
      });

      it("scores high for good CPA", () => {
        const input = createInput({
          advancedMetrics: { cpa: 20 }, // Below benchmark of 35 for ecommerce
        });
        const scores = calculateScore(input);
        expect(scores.efficiencyScore).toBeGreaterThan(70);
      });

      it("scores low for poor CPA", () => {
        const input = createInput({
          advancedMetrics: { cpa: 80 }, // Above benchmark
        });
        const scores = calculateScore(input);
        expect(scores.efficiencyScore).toBeLessThan(50);
      });

      it("scores high for good ROAS", () => {
        const input = createInput({
          advancedMetrics: { roas: 6.0 }, // Above benchmark of 4.0
        });
        const scores = calculateScore(input);
        expect(scores.efficiencyScore).toBeGreaterThan(70);
      });
    });

    describe("Overall Score", () => {
      it("produces score between 0 and 100", () => {
        const inputs: HealthCheckInput[] = [
          createInput({ monthlyAdSpend: 100 }),
          createInput({ monthlyAdSpend: 1000000 }),
          createInput({ platforms: ["google"], primaryGoal: "awareness" }),
        ];

        inputs.forEach(input => {
          const scores = calculateScore(input);
          expect(scores.overallScore).toBeGreaterThanOrEqual(0);
          expect(scores.overallScore).toBeLessThanOrEqual(100);
        });
      });

      it("weights efficiency more heavily when metrics provided", () => {
        // Use lower spend so there's room for metrics to improve the score
        const withoutMetrics = createInput({ monthlyAdSpend: 8000 });
        const withGoodMetrics = createInput({
          monthlyAdSpend: 8000,
          advancedMetrics: { cpa: 15, roas: 6.0 },
        });
        const withBadMetrics = createInput({
          monthlyAdSpend: 8000,
          advancedMetrics: { cpa: 100, roas: 1.0 },
        });

        const baseScore = calculateScore(withoutMetrics).overallScore;
        const goodScore = calculateScore(withGoodMetrics).overallScore;
        const badScore = calculateScore(withBadMetrics).overallScore;

        expect(goodScore).toBeGreaterThanOrEqual(baseScore);
        expect(badScore).toBeLessThan(baseScore);
      });
    });
  });

  describe("calculateConfidence", () => {
    it("returns low confidence without metrics", () => {
      const input = createInput();
      expect(calculateConfidence(input)).toBe("low");
    });

    it("returns medium confidence with 1-2 metrics", () => {
      const input = createInput({ advancedMetrics: { cpa: 50, roas: 3.0 } });
      expect(calculateConfidence(input)).toBe("medium");
    });

    it("returns high confidence with 3+ metrics", () => {
      const input = createInput({
        advancedMetrics: { cpa: 50, roas: 3.0, ctr: 2.0, cvr: 3.0 },
      });
      expect(calculateConfidence(input)).toBe("high");
    });

    it("ignores zero-value metrics", () => {
      const input = createInput({ advancedMetrics: { cpa: 50, roas: 0 } });
      expect(calculateConfidence(input)).toBe("medium");
    });
  });

  describe("getScoreGrade", () => {
    it("returns A for 90+", () => {
      expect(getScoreGrade(90)).toBe("A");
      expect(getScoreGrade(100)).toBe("A");
    });

    it("returns B for 80-89", () => {
      expect(getScoreGrade(80)).toBe("B");
      expect(getScoreGrade(89)).toBe("B");
    });

    it("returns C for 70-79", () => {
      expect(getScoreGrade(70)).toBe("C");
      expect(getScoreGrade(79)).toBe("C");
    });

    it("returns D for 60-69", () => {
      expect(getScoreGrade(60)).toBe("D");
      expect(getScoreGrade(69)).toBe("D");
    });

    it("returns F for below 60", () => {
      expect(getScoreGrade(59)).toBe("F");
      expect(getScoreGrade(0)).toBe("F");
    });
  });

  describe("getScoreColor", () => {
    it("returns green for 80+", () => {
      expect(getScoreColor(80)).toBe("green");
      expect(getScoreColor(100)).toBe("green");
    });

    it("returns yellow for 60-79", () => {
      expect(getScoreColor(60)).toBe("yellow");
      expect(getScoreColor(79)).toBe("yellow");
    });

    it("returns red for below 60", () => {
      expect(getScoreColor(59)).toBe("red");
      expect(getScoreColor(0)).toBe("red");
    });
  });

  describe("Benchmark Data", () => {
    it("has benchmarks for all industries", () => {
      const industries = [
        "ecommerce",
        "local_services",
        "b2b",
        "saas",
        "healthcare",
        "finance",
        "education",
        "other",
      ] as const;

      industries.forEach(industry => {
        const benchmark = INDUSTRY_BENCHMARKS[industry];
        expect(benchmark).toBeDefined();
        expect(benchmark.avgCpa).toBeGreaterThan(0);
        expect(benchmark.avgRoas).toBeGreaterThan(0);
        expect(benchmark.minEffectiveSpend).toBeGreaterThan(0);
        expect(benchmark.optimalSpendRange[0]).toBeLessThan(
          benchmark.optimalSpendRange[1]
        );
      });
    });

    it("has platform fit scores for all goals", () => {
      const goals = [
        "leads",
        "purchases",
        "calls",
        "installs",
        "awareness",
      ] as const;

      goals.forEach(goal => {
        const fit = GOAL_PLATFORM_FIT[goal];
        expect(fit).toBeDefined();
        expect(fit.google).toBeGreaterThanOrEqual(0);
        expect(fit.google).toBeLessThanOrEqual(1);
        expect(fit.meta).toBeGreaterThanOrEqual(0);
        expect(fit.meta).toBeLessThanOrEqual(1);
        expect(fit.both).toBeGreaterThanOrEqual(0);
        expect(fit.both).toBeLessThanOrEqual(1);
      });
    });
  });
});
