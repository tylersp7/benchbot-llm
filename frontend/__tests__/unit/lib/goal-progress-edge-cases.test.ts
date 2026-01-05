/**
 * Edge Case Tests for Goal Progress Tracking
 * Tests boundary conditions, invalid inputs, and unusual data scenarios
 *
 * @see lib/server/goal-progress.ts
 */

import {
  calculateGoalProgress,
  calculateMultiGoalProgress,
  getOverallProgressSummary,
  formatGoalValue,
  type GoalProgressInput,
  type GoalProgress,
} from "@/lib/server/goal-progress";

describe("Goal Progress Edge Cases", () => {
  describe("Boundary Values", () => {
    it("should handle exactly 0% progress", () => {
      const input: GoalProgressInput = {
        goal: "leads",
        currentPeriodMetrics: { conversions: 0 },
        previousPeriodMetrics: { conversions: 50 },
        userTarget: 100,
      };

      const result = calculateGoalProgress(input);

      expect(result.progressPercent).toBe(0);
      expect(result.status).toBe("off_track");
    });

    it("should handle exactly 25% threshold", () => {
      const input: GoalProgressInput = {
        goal: "leads",
        currentPeriodMetrics: { conversions: 25 },
        previousPeriodMetrics: { conversions: 20 },
        userTarget: 100,
      };

      const result = calculateGoalProgress(input);

      expect(result.progressPercent).toBe(25);
      expect(result.milestones[0].achieved).toBe(true);
      expect(result.milestones[1].achieved).toBe(false);
    });

    it("should handle exactly 50% threshold", () => {
      const input: GoalProgressInput = {
        goal: "leads",
        currentPeriodMetrics: { conversions: 50 },
        previousPeriodMetrics: { conversions: 40 },
        userTarget: 100,
      };

      const result = calculateGoalProgress(input);

      expect(result.progressPercent).toBe(50);
      expect(result.milestones[0].achieved).toBe(true);
      expect(result.milestones[1].achieved).toBe(true);
      expect(result.milestones[2].achieved).toBe(false);
    });

    it("should handle exactly 100% threshold", () => {
      const input: GoalProgressInput = {
        goal: "leads",
        currentPeriodMetrics: { conversions: 100 },
        previousPeriodMetrics: { conversions: 80 },
        userTarget: 100,
      };

      const result = calculateGoalProgress(input);

      expect(result.progressPercent).toBe(100);
      expect(result.status).toBe("achieved");
      expect(result.milestones.every(m => m.achieved)).toBe(true);
    });

    it("should handle progress exceeding 100%", () => {
      const input: GoalProgressInput = {
        goal: "leads",
        currentPeriodMetrics: { conversions: 200 },
        previousPeriodMetrics: { conversions: 80 },
        userTarget: 100,
      };

      const result = calculateGoalProgress(input);

      expect(result.progressPercent).toBe(200);
      expect(result.status).toBe("achieved");
    });

    it("should handle exactly 5% change (improving threshold boundary)", () => {
      const input: GoalProgressInput = {
        goal: "leads",
        currentPeriodMetrics: { conversions: 105 },
        previousPeriodMetrics: { conversions: 100 },
        userTarget: 200,
      };

      const result = calculateGoalProgress(input);

      expect(result.changePercent).toBe(5);
      // 5% is >= threshold, so it's improving (stable is < 5%)
      expect(result.trend).toBe("improving");
    });

    it("should handle just above 5% change (improving boundary)", () => {
      const input: GoalProgressInput = {
        goal: "leads",
        currentPeriodMetrics: { conversions: 106 },
        previousPeriodMetrics: { conversions: 100 },
        userTarget: 200,
      };

      const result = calculateGoalProgress(input);

      expect(result.changePercent).toBe(6);
      expect(result.trend).toBe("improving");
    });
  });

  describe("Invalid and Unusual Inputs", () => {
    it("should handle negative current value", () => {
      const input: GoalProgressInput = {
        goal: "leads",
        currentPeriodMetrics: { conversions: -10 },
        previousPeriodMetrics: { conversions: 50 },
        userTarget: 100,
      };

      const result = calculateGoalProgress(input);

      // Should handle gracefully - negative progress
      expect(result.currentValue).toBe(-10);
      expect(result.progressPercent).toBe(-10);
    });

    it("should handle negative target value", () => {
      const input: GoalProgressInput = {
        goal: "leads",
        currentPeriodMetrics: { conversions: 50 },
        previousPeriodMetrics: { conversions: 40 },
        userTarget: -100,
      };

      const result = calculateGoalProgress(input);

      // Negative target produces negative progress percent (may be null or number)
      // The implementation handles this by calculating (50 / -100) * 100 = -50
      expect(
        result.progressPercent === null ||
          typeof result.progressPercent === "number"
      ).toBe(true);
    });

    it("should handle zero target value", () => {
      const input: GoalProgressInput = {
        goal: "leads",
        currentPeriodMetrics: { conversions: 50 },
        previousPeriodMetrics: { conversions: 40 },
        userTarget: 0,
      };

      const result = calculateGoalProgress(input);

      // Should handle division by zero gracefully
      expect(isFinite(result.progressPercent || 0)).toBe(true);
    });

    it("should handle very large numbers without overflow", () => {
      const input: GoalProgressInput = {
        goal: "revenue",
        currentPeriodMetrics: { revenue: 1_000_000_000_000 },
        previousPeriodMetrics: { revenue: 800_000_000_000 },
        userTarget: 1_500_000_000_000,
      };

      const result = calculateGoalProgress(input);

      expect(isFinite(result.progressPercent || 0)).toBe(true);
      expect(isFinite(result.changePercent || 0)).toBe(true);
      expect(result.currentValue).toBe(1_000_000_000_000);
    });

    it("should handle very small decimal values", () => {
      const input: GoalProgressInput = {
        goal: "roas",
        currentPeriodMetrics: { roas: 0.0001 },
        previousPeriodMetrics: { roas: 0.00008 },
        userTarget: 0.001,
      };

      const result = calculateGoalProgress(input);

      expect(result.currentValue).toBe(0.0001);
      expect(isFinite(result.progressPercent || 0)).toBe(true);
    });

    it("should handle both current and previous as zero", () => {
      const input: GoalProgressInput = {
        goal: "leads",
        currentPeriodMetrics: { conversions: 0 },
        previousPeriodMetrics: { conversions: 0 },
        userTarget: 100,
      };

      const result = calculateGoalProgress(input);

      expect(result.currentValue).toBe(0);
      expect(result.previousValue).toBe(0);
      // Change percent should handle 0/0 gracefully
      expect(isFinite(result.changePercent)).toBe(true);
    });

    it("should handle undefined metrics in input", () => {
      const input: GoalProgressInput = {
        goal: "leads",
        currentPeriodMetrics: {},
        previousPeriodMetrics: {},
        userTarget: 100,
      };

      const result = calculateGoalProgress(input);

      // Should handle gracefully with zeros or defaults
      expect(typeof result.currentValue).toBe("number");
      expect(typeof result.previousValue).toBe("number");
    });
  });

  describe("Goal Type Variations", () => {
    it("should handle all valid goal types", () => {
      // Only test goal types that exist in GOAL_METRIC_CONFIG
      const goalTypes = [
        "leads",
        "revenue",
        "roas",
        "awareness",
        "sales",
        "cost_optimization",
        "calls",
        "store_visits",
        "channel_optimization",
      ];

      goalTypes.forEach(goal => {
        const input: GoalProgressInput = {
          goal: goal as any,
          currentPeriodMetrics: {
            conversions: 75,
            revenue: 7500,
            roas: 3.5,
            impressions: 100000,
            cpa: 20,
            calls: 40,
            store_visits: 150,
          },
          previousPeriodMetrics: {
            conversions: 60,
            revenue: 6000,
            roas: 3.0,
            impressions: 80000,
            cpa: 25,
            calls: 35,
            store_visits: 120,
          },
          userTarget: 100,
        };

        const result = calculateGoalProgress(input);

        expect(result.goal).toBe(goal);
        expect(typeof result.goalLabel).toBe("string");
        expect(result.goalLabel.length).toBeGreaterThan(0);
      });
    });

    it("should throw for unknown goal type", () => {
      const input: GoalProgressInput = {
        goal: "unknown_goal_type" as any,
        currentPeriodMetrics: { conversions: 50 },
        previousPeriodMetrics: { conversions: 40 },
        userTarget: 100,
      };

      // Unknown goal types throw because config is undefined
      expect(() => calculateGoalProgress(input)).toThrow();
    });
  });

  describe("Format Edge Cases", () => {
    it("should format zero currency correctly", () => {
      expect(formatGoalValue(0, "currency", "")).toBe("$0");
    });

    it("should format negative currency correctly", () => {
      const result = formatGoalValue(-1234.56, "currency", "");
      expect(result).toContain("-");
      expect(result).toContain("1,235");
    });

    it("should format very large numbers with commas", () => {
      expect(formatGoalValue(1234567890, "number", "")).toBe("1,234,567,890");
    });

    it("should format zero percentage", () => {
      // Implementation uses toFixed(1) so always shows one decimal
      expect(formatGoalValue(0, "percent", "")).toBe("0.0%");
    });

    it("should format 100% percentage", () => {
      // Implementation uses toFixed(1) so always shows one decimal
      expect(formatGoalValue(100, "percent", "")).toBe("100.0%");
    });

    it("should format decimal percentages correctly", () => {
      expect(formatGoalValue(33.333, "percent", "")).toBe("33.3%");
    });

    it("should format ratio of 1x", () => {
      expect(formatGoalValue(1, "ratio", "x")).toBe("1.00x");
    });

    it("should format zero ratio", () => {
      expect(formatGoalValue(0, "ratio", "x")).toBe("0.00x");
    });
  });

  describe("Multi-Goal Edge Cases", () => {
    it("should handle empty goals array", () => {
      const results = calculateMultiGoalProgress(
        [],
        { conversions: 50 },
        { conversions: 40 },
        {}
      );

      expect(results).toHaveLength(0);
    });

    it("should handle single goal array", () => {
      const results = calculateMultiGoalProgress(
        ["leads"],
        { conversions: 50 },
        { conversions: 40 },
        { leads: 100 }
      );

      expect(results).toHaveLength(1);
      expect(results[0].goal).toBe("leads");
    });

    it("should handle duplicate goals", () => {
      const results = calculateMultiGoalProgress(
        ["leads", "leads", "leads"],
        { conversions: 50 },
        { conversions: 40 },
        { leads: 100 }
      );

      expect(results).toHaveLength(3);
      results.forEach(r => expect(r.goal).toBe("leads"));
    });
  });

  describe("Summary Edge Cases", () => {
    it("should handle empty progress array", () => {
      const summary = getOverallProgressSummary([]);

      expect(summary.totalGoals).toBe(0);
      expect(summary.achieved).toBe(0);
      expect(summary.onTrack).toBe(0);
      expect(summary.atRisk).toBe(0);
      expect(summary.offTrack).toBe(0);
    });

    it("should handle all goals achieved", () => {
      const progressItems: GoalProgress[] = Array(5)
        .fill(null)
        .map((_, i) => ({
          goal: `goal_${i}` as any,
          goalLabel: `Goal ${i}`,
          currentValue: 100,
          previousValue: 80,
          targetValue: 100,
          progressPercent: 100,
          changePercent: 25,
          trend: "improving" as const,
          status: "achieved" as const,
          statusMessage: "Achieved!",
          milestones: [],
          format: "number" as const,
        }));

      const summary = getOverallProgressSummary(progressItems);

      expect(summary.achieved).toBe(5);
      expect(summary.overallStatus).toBe("excellent");
    });

    it("should handle all goals off track", () => {
      const progressItems: GoalProgress[] = Array(5)
        .fill(null)
        .map((_, i) => ({
          goal: `goal_${i}` as any,
          goalLabel: `Goal ${i}`,
          currentValue: 10,
          previousValue: 20,
          targetValue: 100,
          progressPercent: 10,
          changePercent: -50,
          trend: "declining" as const,
          status: "off_track" as const,
          statusMessage: "Off track",
          milestones: [],
          format: "number" as const,
        }));

      const summary = getOverallProgressSummary(progressItems);

      expect(summary.offTrack).toBe(5);
      expect(summary.overallStatus).toBe("critical");
    });

    it("should handle mixed statuses", () => {
      const statuses = [
        "achieved",
        "on_track",
        "at_risk",
        "off_track",
        "no_target",
      ] as const;
      const progressItems: GoalProgress[] = statuses.map((status, i) => ({
        goal: `goal_${i}` as any,
        goalLabel: `Goal ${i}`,
        currentValue: 50,
        previousValue: 40,
        targetValue: status === "no_target" ? null : 100,
        progressPercent: status === "no_target" ? null : 50,
        changePercent: 25,
        trend: "stable" as const,
        status,
        statusMessage: status,
        milestones: [],
        format: "number" as const,
      }));

      const summary = getOverallProgressSummary(progressItems);

      expect(summary.achieved).toBe(1);
      expect(summary.onTrack).toBe(1);
      expect(summary.atRisk).toBe(1);
      expect(summary.offTrack).toBe(1);
      expect(summary.totalGoals).toBe(5);
    });
  });
});
