/**
 * Health Check Insight Generator Tests
 *
 * Tests for insight generation based on health check input and scores.
 */

import {
  generateInsights,
  generateNextSteps,
} from "@/lib/health-check/insights";
import { calculateScore } from "@/lib/health-check/scoring";
import type { HealthCheckInput, Insight } from "@/types/health-check";

describe("Health Check Insight Generator", () => {
  const createInput = (
    overrides?: Partial<HealthCheckInput>
  ): HealthCheckInput => ({
    monthlyAdSpend: 10000,
    platforms: ["both"],
    industry: "ecommerce",
    primaryGoal: "purchases",
    ...overrides,
  });

  describe("generateInsights", () => {
    it("always returns exactly 3 insights", () => {
      const inputs: HealthCheckInput[] = [
        createInput(),
        createInput({ monthlyAdSpend: 500 }),
        createInput({ platforms: ["google"], primaryGoal: "calls" }),
        createInput({ advancedMetrics: { cpa: 50, roas: 3.0 } }),
      ];

      inputs.forEach(input => {
        const scores = calculateScore(input);
        const insights = generateInsights(input, scores);
        expect(insights).toHaveLength(3);
      });
    });

    it("returns insights with required properties", () => {
      const input = createInput();
      const scores = calculateScore(input);
      const insights = generateInsights(input, scores);

      insights.forEach(insight => {
        expect(insight).toHaveProperty("category");
        expect(insight).toHaveProperty("title");
        expect(insight).toHaveProperty("summary");
        expect(insight).toHaveProperty("details");
        expect(insight).toHaveProperty("sentiment");
        expect(["positive", "neutral", "negative"]).toContain(
          insight.sentiment
        );
      });
    });

    it("returns spend_scale insight first", () => {
      const input = createInput();
      const scores = calculateScore(input);
      const insights = generateInsights(input, scores);

      expect(insights[0].category).toBe("spend_scale");
    });

    it("returns platform_mix insight second", () => {
      const input = createInput();
      const scores = calculateScore(input);
      const insights = generateInsights(input, scores);

      expect(insights[1].category).toBe("platform_mix");
    });

    it("returns efficiency or goal_alignment insight third", () => {
      const withMetrics = createInput({ advancedMetrics: { cpa: 50 } });
      const withoutMetrics = createInput();

      const scoresWithMetrics = calculateScore(withMetrics);
      const scoresWithoutMetrics = calculateScore(withoutMetrics);

      const insightsWithMetrics = generateInsights(
        withMetrics,
        scoresWithMetrics
      );
      const insightsWithoutMetrics = generateInsights(
        withoutMetrics,
        scoresWithoutMetrics
      );

      expect(insightsWithMetrics[2].category).toBe("efficiency");
      expect(insightsWithoutMetrics[2].category).toBe("goal_alignment");
    });

    describe("Spend Insights", () => {
      it("shows negative sentiment for low spend", () => {
        const input = createInput({ monthlyAdSpend: 500 });
        const scores = calculateScore(input);
        const insights = generateInsights(input, scores);

        expect(insights[0].sentiment).toBe("negative");
        expect(insights[0].title).toContain("Below");
      });

      it("shows positive sentiment for optimal spend", () => {
        const input = createInput({ monthlyAdSpend: 50000 });
        const scores = calculateScore(input);
        const insights = generateInsights(input, scores);

        expect(insights[0].sentiment).toBe("positive");
      });
    });

    describe("Platform Insights", () => {
      it("shows positive sentiment for well-aligned platforms", () => {
        const input = createInput({
          platforms: ["both"],
          primaryGoal: "purchases",
        });
        const scores = calculateScore(input);
        const insights = generateInsights(input, scores);

        expect(insights[1].sentiment).toBe("positive");
      });

      it("suggests adding Meta for e-commerce when Google-only", () => {
        const input = createInput({
          platforms: ["google"],
          primaryGoal: "purchases",
        });
        const scores = calculateScore(input);
        const insights = generateInsights(input, scores);

        expect(insights[1].summary.toLowerCase()).toContain("meta");
      });
    });

    describe("Efficiency Insights", () => {
      it("shows negative sentiment for poor CPA", () => {
        const input = createInput({
          advancedMetrics: { cpa: 100 }, // Much higher than 35 benchmark
        });
        const scores = calculateScore(input);
        const insights = generateInsights(input, scores);

        expect(insights[2].category).toBe("efficiency");
        expect(insights[2].sentiment).toBe("negative");
      });

      it("shows positive sentiment for good metrics", () => {
        const input = createInput({
          advancedMetrics: { cpa: 20, roas: 6.0 },
        });
        const scores = calculateScore(input);
        const insights = generateInsights(input, scores);

        expect(insights[2].category).toBe("efficiency");
        expect(insights[2].sentiment).toBe("positive");
      });
    });
  });

  describe("generateNextSteps", () => {
    it("returns at most 2 next steps", () => {
      const inputs: HealthCheckInput[] = [
        createInput(),
        createInput({ monthlyAdSpend: 500 }),
        createInput({ advancedMetrics: { cpa: 100 } }),
      ];

      inputs.forEach(input => {
        const scores = calculateScore(input);
        const steps = generateNextSteps(input, scores);
        expect(steps.length).toBeGreaterThanOrEqual(1);
        expect(steps.length).toBeLessThanOrEqual(2);
      });
    });

    it("returns steps with required properties", () => {
      const input = createInput();
      const scores = calculateScore(input);
      const steps = generateNextSteps(input, scores);

      steps.forEach(step => {
        expect(step).toHaveProperty("action");
        expect(step).toHaveProperty("priority");
        expect(["high", "medium", "low"]).toContain(step.priority);
        expect(step.action.length).toBeGreaterThan(0);
      });
    });

    it("prioritizes budget increase for low spend", () => {
      const input = createInput({ monthlyAdSpend: 500 });
      const scores = calculateScore(input);
      const steps = generateNextSteps(input, scores);

      const budgetStep = steps.find(s =>
        s.action.toLowerCase().includes("budget")
      );
      expect(budgetStep).toBeDefined();
      expect(budgetStep?.priority).toBe("high");
    });

    it("suggests platform testing for misaligned setup", () => {
      const input = createInput({
        platforms: ["meta"],
        primaryGoal: "calls",
      });
      const scores = calculateScore(input);
      const steps = generateNextSteps(input, scores);

      const platformStep = steps.find(
        s =>
          s.action.toLowerCase().includes("google") ||
          s.action.toLowerCase().includes("test")
      );
      expect(platformStep).toBeDefined();
    });

    it("always includes connect CTA", () => {
      const input = createInput();
      const scores = calculateScore(input);
      const steps = generateNextSteps(input, scores);

      const connectStep = steps.find(s =>
        s.action.toLowerCase().includes("connect")
      );
      expect(connectStep).toBeDefined();
    });
  });
});
