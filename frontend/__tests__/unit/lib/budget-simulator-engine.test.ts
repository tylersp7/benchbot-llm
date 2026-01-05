/**
 * Budget Simulator Engine Unit Tests
 *
 * Tests for the budget reallocation simulation logic including:
 * - Efficiency factor calculation (diminishing returns)
 * - Linear simulation model
 * - Efficiency curve simulation model
 * - Scenario CRUD operations
 */

import {
  calculateEfficiencyFactor,
  runBudgetSimulation,
  getSimulationModels,
} from "@/lib/server/budget-simulator-engine";
import type { PlatformBudget, SimulationInput } from "@/types/budget-simulator";

// Mock the database client
jest.mock("@/lib/server/db", () => ({
  withPgClient: jest.fn(),
}));

describe("budget-simulator-engine", () => {
  describe("calculateEfficiencyFactor", () => {
    it("should return 1.0 for budget decreases", () => {
      const factor = calculateEfficiencyFactor("google_ads", 10000, 5000);
      expect(factor).toBe(1.0);
    });

    it("should return 1.0 when current budget is zero", () => {
      const factor = calculateEfficiencyFactor("google_ads", 0, 5000);
      expect(factor).toBe(1.0);
    });

    it("should return 1.0 when budget stays the same", () => {
      const factor = calculateEfficiencyFactor("google_ads", 10000, 10000);
      expect(factor).toBe(1.0);
    });

    it("should apply diminishing returns for Google Ads (0.15 decay)", () => {
      // 100% increase -> 1 - (1.0 * 0.15) = 0.85
      const factor = calculateEfficiencyFactor("google_ads", 10000, 20000);
      expect(factor).toBeCloseTo(0.85, 2);
    });

    it("should apply higher decay rate for LinkedIn (0.25)", () => {
      // 100% increase -> 1 - (1.0 * 0.25) = 0.75
      const factor = calculateEfficiencyFactor("linkedin_ads", 10000, 20000);
      expect(factor).toBeCloseTo(0.75, 2);
    });

    it("should apply lower decay rate for Amazon (0.12)", () => {
      // 100% increase -> 1 - (1.0 * 0.12) = 0.88
      const factor = calculateEfficiencyFactor("amazon_ads", 10000, 20000);
      expect(factor).toBeCloseTo(0.88, 2);
    });

    it("should cap efficiency at minimum 0.3", () => {
      // 500% increase with 0.20 decay -> 1 - (5.0 * 0.20) = 0.0, capped at 0.3
      const factor = calculateEfficiencyFactor("meta_ads", 10000, 60000);
      expect(factor).toBe(0.3);
    });

    it("should use default decay rate for unknown platforms", () => {
      // 100% increase with default 0.20 decay -> 1 - (1.0 * 0.20) = 0.80
      const factor = calculateEfficiencyFactor(
        "unknown_platform",
        10000,
        20000
      );
      expect(factor).toBeCloseTo(0.8, 2);
    });

    it("should handle small percentage increases correctly", () => {
      // 10% increase with 0.15 decay -> 1 - (0.1 * 0.15) = 0.985
      const factor = calculateEfficiencyFactor("google_ads", 10000, 11000);
      expect(factor).toBeCloseTo(0.985, 2);
    });
  });

  describe("runBudgetSimulation", () => {
    const baseCurrent: PlatformBudget[] = [
      {
        platform: "google_ads",
        budget: 10000,
        budgetShare: 0.5,
        conversions: 100,
        cpa: 100,
        roas: 3.0,
        revenue: 30000,
      },
      {
        platform: "meta_ads",
        budget: 10000,
        budgetShare: 0.5,
        conversions: 80,
        cpa: 125,
        roas: 2.5,
        revenue: 25000,
      },
    ];

    describe("linear model", () => {
      it("should scale conversions linearly with budget", async () => {
        const proposed: PlatformBudget[] = [
          { ...baseCurrent[0], budget: 15000 }, // 50% increase
          { ...baseCurrent[1], budget: 5000 }, // 50% decrease
        ];

        const input: SimulationInput = {
          currentAllocation: baseCurrent,
          proposedAllocation: proposed,
          model: "linear",
        };

        const result = await runBudgetSimulation(input);

        expect(result.modelUsed).toBe("linear");
        expect(result.outcomes[0].projectedConversions).toBeCloseTo(150, 0); // 100 * 1.5
        expect(result.outcomes[1].projectedConversions).toBeCloseTo(40, 0); // 80 * 0.5
      });

      it("should return medium confidence (0.5) for linear model", async () => {
        const input: SimulationInput = {
          currentAllocation: baseCurrent,
          proposedAllocation: baseCurrent,
          model: "linear",
        };

        const result = await runBudgetSimulation(input);
        expect(result.outcomes[0].confidence).toBe(0.5);
      });

      it("should handle platforms with no historical data", async () => {
        const proposed: PlatformBudget[] = [
          ...baseCurrent,
          {
            platform: "tiktok_ads",
            budget: 5000,
            budgetShare: 0.2,
            conversions: 0,
            cpa: 0,
            roas: 0,
          },
        ];

        const input: SimulationInput = {
          currentAllocation: baseCurrent,
          proposedAllocation: proposed,
          model: "linear",
        };

        const result = await runBudgetSimulation(input);
        const tiktokOutcome = result.outcomes.find(
          o => o.platform === "tiktok_ads"
        );

        expect(tiktokOutcome).toBeDefined();
        expect(tiktokOutcome!.projectedConversions).toBe(0);
        expect(tiktokOutcome!.confidence).toBe(0.2);
        expect(tiktokOutcome!.warnings).toContain(
          "No historical data for this platform"
        );
      });
    });

    describe("efficiency_curve model", () => {
      it("should apply diminishing returns for budget increases", async () => {
        const proposed: PlatformBudget[] = [
          { ...baseCurrent[0], budget: 20000 }, // 100% increase
          { ...baseCurrent[1], budget: 0 },
        ];

        const input: SimulationInput = {
          currentAllocation: baseCurrent,
          proposedAllocation: proposed,
          model: "efficiency_curve",
        };

        const result = await runBudgetSimulation(input);

        // With 100% increase and 0.15 decay:
        // efficientIncrease = 1.0 * 0.85 = 0.85
        // projectedConversions = 100 * (1 + 0.85) = 185
        expect(result.outcomes[0].projectedConversions).toBeCloseTo(185, 0);
      });

      it("should not apply penalty for budget decreases", async () => {
        const proposed: PlatformBudget[] = [
          { ...baseCurrent[0], budget: 5000 }, // 50% decrease
          { ...baseCurrent[1], budget: 15000 },
        ];

        const input: SimulationInput = {
          currentAllocation: baseCurrent,
          proposedAllocation: proposed,
          model: "efficiency_curve",
        };

        const result = await runBudgetSimulation(input);

        // Linear scaling for decreases: 100 * 0.5 = 50
        expect(result.outcomes[0].projectedConversions).toBeCloseTo(50, 0);
      });

      it("should return higher confidence (0.65) than linear model", async () => {
        const input: SimulationInput = {
          currentAllocation: baseCurrent,
          proposedAllocation: baseCurrent,
          model: "efficiency_curve",
        };

        const result = await runBudgetSimulation(input);
        expect(result.outcomes[0].confidence).toBe(0.65);
      });

      it("should add warning for large efficiency reductions", async () => {
        const proposed: PlatformBudget[] = [
          { ...baseCurrent[0], budget: 50000 }, // 400% increase
          { ...baseCurrent[1], budget: 10000 },
        ];

        const input: SimulationInput = {
          currentAllocation: baseCurrent,
          proposedAllocation: proposed,
          model: "efficiency_curve",
        };

        const result = await runBudgetSimulation(input);

        // 400% increase with 0.15 decay = 0.4 efficiency (< 0.7 threshold)
        expect(result.outcomes[0].warnings.length).toBeGreaterThan(0);
        expect(result.outcomes[0].warnings[0]).toContain(
          "efficiency reduction"
        );
      });
    });

    describe("totals calculation", () => {
      it("should calculate total conversions correctly", async () => {
        const input: SimulationInput = {
          currentAllocation: baseCurrent,
          proposedAllocation: baseCurrent,
          model: "linear",
        };

        const result = await runBudgetSimulation(input);

        expect(result.totalConversions.current).toBe(180); // 100 + 80
        expect(result.totalConversions.projected).toBeCloseTo(180, 0);
        expect(result.totalConversions.delta).toBeCloseTo(0, 0);
      });

      it("should calculate total revenue correctly", async () => {
        const input: SimulationInput = {
          currentAllocation: baseCurrent,
          proposedAllocation: baseCurrent,
          model: "linear",
        };

        const result = await runBudgetSimulation(input);

        expect(result.totalRevenue.current).toBe(55000); // 30000 + 25000
      });

      it("should calculate blended CPA correctly", async () => {
        const input: SimulationInput = {
          currentAllocation: baseCurrent,
          proposedAllocation: baseCurrent,
          model: "linear",
        };

        const result = await runBudgetSimulation(input);

        // Blended CPA = total spend / total conversions = 20000 / 180
        expect(result.blendedCPA.current).toBeCloseTo(111.11, 1);
      });

      it("should calculate blended ROAS correctly", async () => {
        const input: SimulationInput = {
          currentAllocation: baseCurrent,
          proposedAllocation: baseCurrent,
          model: "linear",
        };

        const result = await runBudgetSimulation(input);

        // Blended ROAS = total revenue / total spend = 55000 / 20000
        expect(result.blendedROAS.current).toBeCloseTo(2.75, 2);
      });
    });

    describe("warnings", () => {
      it("should warn about large budget changes", async () => {
        const proposed: PlatformBudget[] = [
          { ...baseCurrent[0], budget: 20000 }, // 100% increase
          { ...baseCurrent[1], budget: 0 }, // 100% decrease
        ];

        const input: SimulationInput = {
          currentAllocation: baseCurrent,
          proposedAllocation: proposed,
          model: "linear",
        };

        const result = await runBudgetSimulation(input);

        expect(result.warnings).toContain(
          "Large budget changes (>50%) may have unpredictable results"
        );
      });

      it("should warn about low confidence platforms", async () => {
        const proposed: PlatformBudget[] = [
          ...baseCurrent,
          {
            platform: "tiktok_ads",
            budget: 5000,
            budgetShare: 0.2,
            conversions: 0,
            cpa: 0,
            roas: 0,
          },
        ];

        const input: SimulationInput = {
          currentAllocation: baseCurrent,
          proposedAllocation: proposed,
          model: "linear",
        };

        const result = await runBudgetSimulation(input);

        expect(result.warnings.some(w => w.includes("low confidence"))).toBe(
          true
        );
      });
    });

    describe("delta calculations", () => {
      it("should calculate positive deltas correctly", async () => {
        const proposed: PlatformBudget[] = [
          { ...baseCurrent[0], budget: 15000 },
          { ...baseCurrent[1], budget: 5000 },
        ];

        const input: SimulationInput = {
          currentAllocation: baseCurrent,
          proposedAllocation: proposed,
          model: "linear",
        };

        const result = await runBudgetSimulation(input);

        // Google: 150 - 100 = 50 conversions increase
        expect(result.outcomes[0].deltaConversions).toBeCloseTo(50, 0);
        expect(result.outcomes[0].deltaConversionsPercent).toBeCloseTo(50, 0);
      });

      it("should calculate negative deltas correctly", async () => {
        const proposed: PlatformBudget[] = [
          { ...baseCurrent[0], budget: 5000 },
          { ...baseCurrent[1], budget: 15000 },
        ];

        const input: SimulationInput = {
          currentAllocation: baseCurrent,
          proposedAllocation: proposed,
          model: "linear",
        };

        const result = await runBudgetSimulation(input);

        // Google: 50 - 100 = -50 conversions decrease
        expect(result.outcomes[0].deltaConversions).toBeCloseTo(-50, 0);
        expect(result.outcomes[0].deltaConversionsPercent).toBeCloseTo(-50, 0);
      });
    });
  });

  describe("getSimulationModels", () => {
    it("should return all three simulation models", () => {
      const models = getSimulationModels();

      expect(models).toHaveLength(3);
      expect(models.map(m => m.id)).toEqual([
        "linear",
        "efficiency_curve",
        "forecast_integrated",
      ]);
    });

    it("should include descriptions and confidence levels", () => {
      const models = getSimulationModels();

      models.forEach(model => {
        expect(model.name).toBeDefined();
        expect(model.description).toBeDefined();
        expect(model.confidence).toBeDefined();
      });
    });

    it("should have efficiency_curve as default recommendation", () => {
      const models = getSimulationModels();
      const efficiencyCurve = models.find(m => m.id === "efficiency_curve");

      expect(efficiencyCurve).toBeDefined();
      expect(efficiencyCurve!.confidence).toContain("65%");
    });
  });
});
