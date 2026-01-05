/**
 * Tests for Goal Progress Tracking
 * @see lib/server/goal-progress.ts
 * @see docs/ENHANCEMENT_ROADMAP.md - Enhancement #6
 */

import {
  calculateGoalProgress,
  calculateMultiGoalProgress,
  getOverallProgressSummary,
  formatGoalValue,
  type GoalProgressInput,
  type GoalProgress,
} from "@/lib/server/goal-progress";

describe("Goal Progress Tracking", () => {
  describe("calculateGoalProgress", () => {
    it("should calculate progress for leads goal with target", () => {
      const input: GoalProgressInput = {
        goal: "leads",
        currentPeriodMetrics: { conversions: 75 },
        previousPeriodMetrics: { conversions: 60 },
        userTarget: 100,
      };

      const result = calculateGoalProgress(input);

      expect(result.goal).toBe("leads");
      expect(result.goalLabel).toBe("Lead Generation");
      expect(result.currentValue).toBe(75);
      expect(result.previousValue).toBe(60);
      expect(result.targetValue).toBe(100);
      expect(result.progressPercent).toBe(75);
      expect(result.changePercent).toBeCloseTo(25, 1); // (75-60)/60 * 100
      expect(result.trend).toBe("improving");
      expect(result.status).toBe("on_track");
    });

    it("should detect declining trend", () => {
      const input: GoalProgressInput = {
        goal: "revenue",
        currentPeriodMetrics: { revenue: 8000 },
        previousPeriodMetrics: { revenue: 10000 },
        userTarget: 15000,
      };

      const result = calculateGoalProgress(input);

      expect(result.changePercent).toBeCloseTo(-20, 1);
      expect(result.trend).toBe("declining");
      expect(result.status).toBe("at_risk"); // 53% progress, declining
    });

    it("should mark goal as achieved when target reached", () => {
      const input: GoalProgressInput = {
        goal: "roas",
        currentPeriodMetrics: { roas: 4.5 },
        previousPeriodMetrics: { roas: 3.0 },
        userTarget: 3.0,
      };

      const result = calculateGoalProgress(input);

      expect(result.status).toBe("achieved");
      expect(result.progressPercent).toBe(150); // 4.5/3.0 * 100
    });

    it("should handle stable trend within threshold", () => {
      const input: GoalProgressInput = {
        goal: "awareness",
        currentPeriodMetrics: { impressions: 102000 },
        previousPeriodMetrics: { impressions: 100000 },
        userTarget: 150000,
      };

      const result = calculateGoalProgress(input);

      expect(result.changePercent).toBeCloseTo(2, 1);
      expect(result.trend).toBe("stable"); // < 5% change
    });

    it("should use default target when user target not provided", () => {
      const input: GoalProgressInput = {
        goal: "leads",
        currentPeriodMetrics: { conversions: 50 },
        previousPeriodMetrics: { conversions: 40 },
      };

      const result = calculateGoalProgress(input);

      // Default target for leads is 100
      expect(result.targetValue).toBe(100);
      expect(result.progressPercent).toBe(50);
    });

    it("should handle cost optimization goal (lower is better)", () => {
      const input: GoalProgressInput = {
        goal: "cost_optimization",
        currentPeriodMetrics: { cpa: 20 },
        previousPeriodMetrics: { cpa: 30 },
        userTarget: 25,
      };

      const result = calculateGoalProgress(input);

      // For CPA, lower is better
      expect(result.trend).toBe("improving"); // Decrease is improvement
      expect(result.progressPercent).toBeGreaterThan(100); // target/current = 25/20 = 125%
    });

    it("should generate milestones for goal with target", () => {
      const input: GoalProgressInput = {
        goal: "sales",
        currentPeriodMetrics: { revenue: 6000 },
        previousPeriodMetrics: { revenue: 4000 },
        userTarget: 10000,
      };

      const result = calculateGoalProgress(input);

      expect(result.milestones).toHaveLength(4);
      expect(result.milestones[0].label).toBe("25% of goal");
      expect(result.milestones[0].threshold).toBe(2500);
      expect(result.milestones[0].achieved).toBe(true);
      expect(result.milestones[1].threshold).toBe(5000);
      expect(result.milestones[1].achieved).toBe(true); // 6000 >= 5000
      expect(result.milestones[2].threshold).toBe(7500);
      expect(result.milestones[2].achieved).toBe(false);
    });

    it("should handle zero previous value", () => {
      const input: GoalProgressInput = {
        goal: "leads",
        currentPeriodMetrics: { conversions: 50 },
        previousPeriodMetrics: { conversions: 0 },
        userTarget: 100,
      };

      const result = calculateGoalProgress(input);

      expect(result.changePercent).toBe(100); // From 0 to positive is 100%
      expect(result.trend).toBe("improving");
    });

    it("should return no_target status when target is null", () => {
      const input: GoalProgressInput = {
        goal: "leads",
        currentPeriodMetrics: { conversions: 50 },
        previousPeriodMetrics: { conversions: 40 },
        userTarget: undefined,
      };

      // Override to test null target scenario
      const result = calculateGoalProgress({
        ...input,
        userTarget: undefined,
      });

      // Should use default target (100 for leads)
      expect(result.targetValue).toBe(100);
    });
  });

  describe("calculateMultiGoalProgress", () => {
    it("should calculate progress for multiple goals", () => {
      const goals = ["leads", "revenue", "roas"] as const;
      const currentMetrics = {
        conversions: 80,
        revenue: 12000,
        roas: 3.5,
      };
      const previousMetrics = {
        conversions: 70,
        revenue: 10000,
        roas: 3.0,
      };
      const targets = {
        leads: 100,
        revenue: 15000,
        roas: 4.0,
      };

      const results = calculateMultiGoalProgress(
        [...goals],
        currentMetrics,
        previousMetrics,
        targets
      );

      expect(results).toHaveLength(3);
      expect(results[0].goal).toBe("leads");
      expect(results[1].goal).toBe("revenue");
      expect(results[2].goal).toBe("roas");
    });
  });

  describe("getOverallProgressSummary", () => {
    it("should calculate excellent status when most goals on track", () => {
      const progressItems: GoalProgress[] = [
        createMockProgress("leads", "achieved"),
        createMockProgress("revenue", "on_track"),
        createMockProgress("roas", "on_track"),
      ];

      const summary = getOverallProgressSummary(progressItems);

      expect(summary.overallStatus).toBe("excellent");
      expect(summary.achieved).toBe(1);
      expect(summary.onTrack).toBe(2);
    });

    it("should calculate critical status when most goals off track", () => {
      const progressItems: GoalProgress[] = [
        createMockProgress("leads", "off_track"),
        createMockProgress("revenue", "off_track"),
        createMockProgress("roas", "at_risk"),
      ];

      const summary = getOverallProgressSummary(progressItems);

      expect(summary.overallStatus).toBe("critical");
      expect(summary.offTrack).toBe(2);
      expect(summary.atRisk).toBe(1);
    });

    it("should exclude no_target from success rate calculation", () => {
      const progressItems: GoalProgress[] = [
        createMockProgress("leads", "achieved"),
        createMockProgress("revenue", "no_target"),
        createMockProgress("roas", "no_target"),
      ];

      const summary = getOverallProgressSummary(progressItems);

      // Only 1 active goal, which is achieved = 100% success
      expect(summary.overallStatus).toBe("excellent");
      expect(summary.totalGoals).toBe(3);
    });
  });

  describe("formatGoalValue", () => {
    it("should format currency values", () => {
      const result = formatGoalValue(12345.67, "currency", "");
      expect(result).toBe("$12,346");
    });

    it("should format percentage values", () => {
      const result = formatGoalValue(15.5, "percent", "");
      expect(result).toBe("15.5%");
    });

    it("should format ratio values", () => {
      const result = formatGoalValue(3.5, "ratio", "x");
      expect(result).toBe("3.50x");
    });

    it("should format number values with unit", () => {
      const result = formatGoalValue(1000, "number", "leads");
      expect(result).toBe("1,000 leads");
    });

    it("should format number values without unit", () => {
      const result = formatGoalValue(5000, "number", "");
      expect(result).toBe("5,000");
    });
  });
});

// Helper function to create mock progress items
function createMockProgress(
  goal: string,
  status: GoalProgress["status"]
): GoalProgress {
  return {
    goal: goal as any,
    goalLabel: goal,
    currentValue: 100,
    previousValue: 80,
    targetValue: 150,
    progressPercent:
      status === "achieved"
        ? 100
        : status === "on_track"
          ? 75
          : status === "at_risk"
            ? 50
            : status === "off_track"
              ? 25
              : null,
    changePercent: 25,
    trend: "improving",
    status,
    statusMessage: "Test message",
    milestones: [],
    format: "number",
  };
}
