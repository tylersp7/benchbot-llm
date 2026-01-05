/**
 * Unit tests for accuracy-gating.ts
 *
 * Tests confidence-based priority adjustment logic.
 */

import {
  applyAccuracyGating,
  applyAccuracyGatingToAll,
  createGatedAction,
  getGatingSummary,
  hasSignificantGating,
} from "@/lib/accuracy-gating";
import {
  createEmptyAccuracyContext,
  buildAccuracyContext,
} from "@/lib/accuracy-context";
import type { AccuracyContext } from "@/lib/accuracy-context";
import type { PriorityAction } from "@/lib/priority-types";

// Helper to create test actions
function createTestAction(
  id: string,
  tier: PriorityAction["tier"],
  overrides: Partial<PriorityAction> = {}
): PriorityAction {
  return {
    id,
    tier,
    title: `Test ${tier} action`,
    description: `Description for ${tier} action`,
    signals: [],
    confidenceLevel: "unknown",
    accuracyGated: false,
    ...overrides,
  };
}

// Helper to create accuracy context with specific confidence
function createContextWithConfidence(
  confidenceLevel: "high" | "medium" | "low" | "unknown"
): AccuracyContext {
  const baseContext = createEmptyAccuracyContext("leads");

  // Build contexts that yield the desired confidence levels
  switch (confidenceLevel) {
    case "high":
      return buildAccuracyContext({
        metric: "leads",
        currentSmape: 15,
        avgCoverage: 85,
        sampleCount: 100,
        windowDays: 30,
      });
    case "medium":
      return buildAccuracyContext({
        metric: "leads",
        currentSmape: 25,
        avgCoverage: 75,
        sampleCount: 40,
        windowDays: 30,
      });
    case "low":
      return buildAccuracyContext({
        metric: "leads",
        currentSmape: 50,
        avgCoverage: 60,
        sampleCount: 100,
        windowDays: 30,
      });
    default:
      return baseContext;
  }
}

describe("accuracy-gating", () => {
  describe("applyAccuracyGating", () => {
    describe("exempt actions", () => {
      it("does not gate tracking_issue actions", () => {
        const action = createTestAction("tracking_issue", "CRITICAL");
        const context = createContextWithConfidence("low");

        const result = applyAccuracyGating(action, context);

        expect(result.tier).toBe("CRITICAL");
        expect(result.accuracyGated).toBe(false);
        expect(result.originalTier).toBeUndefined();
      });

      it("does not gate pixel_verification actions", () => {
        const action = createTestAction("pixel_verification", "CRITICAL");
        const context = createContextWithConfidence("unknown");

        const result = applyAccuracyGating(action, context);

        expect(result.tier).toBe("CRITICAL");
        expect(result.accuracyGated).toBe(false);
      });

      it("does not gate data_gap actions", () => {
        const action = createTestAction("data_gap", "URGENT");
        const context = createContextWithConfidence("low");

        const result = applyAccuracyGating(action, context);

        expect(result.tier).toBe("URGENT");
        expect(result.accuracyGated).toBe(false);
      });

      it("does not gate connection_error actions", () => {
        const action = createTestAction("connection_error", "CRITICAL");
        const context = createContextWithConfidence("low");

        const result = applyAccuracyGating(action, context);

        expect(result.tier).toBe("CRITICAL");
        expect(result.accuracyGated).toBe(false);
      });
    });

    describe("demotion logic", () => {
      it("does not demote CRITICAL actions", () => {
        const action = createTestAction("other_action", "CRITICAL");
        const context = createContextWithConfidence("low");

        const result = applyAccuracyGating(action, context);

        expect(result.tier).toBe("CRITICAL");
        expect(result.accuracyGated).toBe(false);
      });

      it("demotes URGENT to HIGH with low confidence", () => {
        const action = createTestAction("some_action", "URGENT");
        const context = createContextWithConfidence("low");

        const result = applyAccuracyGating(action, context);

        expect(result.tier).toBe("HIGH");
        expect(result.accuracyGated).toBe(true);
        expect(result.originalTier).toBe("URGENT");
        expect(result.adjustmentReason).toContain("confidence");
      });

      it("demotes HIGH by up to 2 levels with unknown confidence", () => {
        const action = createTestAction("some_action", "HIGH");
        const context = createContextWithConfidence("unknown");

        const result = applyAccuracyGating(action, context);

        expect(result.tier).toBe("LOW");
        expect(result.accuracyGated).toBe(true);
        expect(result.originalTier).toBe("HIGH");
        expect(result.adjustmentReason).toContain("Insufficient");
      });

      it("demotes MEDIUM with low confidence", () => {
        const action = createTestAction("some_action", "MEDIUM");
        const context = createContextWithConfidence("low");

        const result = applyAccuracyGating(action, context);

        expect(result.tier).toBe("LOW");
        expect(result.accuracyGated).toBe(true);
        expect(result.originalTier).toBe("MEDIUM");
      });

      it("does not demote with high confidence", () => {
        const action = createTestAction("some_action", "URGENT");
        const context = createContextWithConfidence("high");

        const result = applyAccuracyGating(action, context);

        expect(result.tier).toBe("URGENT");
        expect(result.accuracyGated).toBe(false);
      });

      it("does not demote with medium confidence", () => {
        const action = createTestAction("some_action", "HIGH");
        const context = createContextWithConfidence("medium");

        const result = applyAccuracyGating(action, context);

        expect(result.tier).toBe("HIGH");
        expect(result.accuracyGated).toBe(false);
      });
    });

    describe("promotion logic", () => {
      it("promotes MEDIUM to HIGH with high confidence and good badge", () => {
        const action = createTestAction("some_action", "MEDIUM");
        const context = buildAccuracyContext({
          metric: "leads",
          currentSmape: 15,
          avgCoverage: 85,
          sampleCount: 100,
          windowDays: 30,
        });

        const result = applyAccuracyGating(action, context);

        expect(result.tier).toBe("HIGH");
        expect(result.accuracyGated).toBe(true);
        expect(result.originalTier).toBe("MEDIUM");
        expect(result.adjustmentReason).toContain("High forecast confidence");
      });

      it("does not promote HIGH actions", () => {
        const action = createTestAction("some_action", "HIGH");
        const context = buildAccuracyContext({
          metric: "leads",
          currentSmape: 15,
          avgCoverage: 85,
          sampleCount: 100,
          windowDays: 30,
        });

        const result = applyAccuracyGating(action, context);

        expect(result.tier).toBe("HIGH");
        expect(result.accuracyGated).toBe(false);
      });

      it("does not promote when trend is declining", () => {
        const action = createTestAction("some_action", "MEDIUM");
        const context = buildAccuracyContext({
          metric: "leads",
          currentSmape: 15,
          avgCoverage: 85,
          sampleCount: 100,
          windowDays: 30,
          smapeChange: 10, // declining
        });

        const result = applyAccuracyGating(action, context);

        // Should not be promoted due to declining trend
        expect(result.tier).toBe("MEDIUM");
      });
    });

    it("sets confidence level from context", () => {
      const action = createTestAction("some_action", "MEDIUM");
      const context = createContextWithConfidence("medium");

      const result = applyAccuracyGating(action, context);

      expect(result.confidenceLevel).toBe("medium");
    });
  });

  describe("applyAccuracyGatingToAll", () => {
    it("applies gating to all actions in array", () => {
      const actions: PriorityAction[] = [
        createTestAction("tracking_issue", "CRITICAL"),
        createTestAction("some_action", "URGENT"),
        createTestAction("another_action", "MEDIUM"),
      ];
      const context = createContextWithConfidence("low");

      const results = applyAccuracyGatingToAll(actions, context);

      expect(results).toHaveLength(3);
      expect(results[0].tier).toBe("CRITICAL"); // exempt
      expect(results[1].tier).toBe("HIGH"); // demoted
      expect(results[2].tier).toBe("LOW"); // demoted
    });

    it("handles empty array", () => {
      const context = createContextWithConfidence("high");
      const results = applyAccuracyGatingToAll([], context);
      expect(results).toEqual([]);
    });
  });

  describe("createGatedAction", () => {
    it("creates action from legacy priority format", () => {
      const legacyAction = {
        priority: 1,
        text: "CRITICAL: Verify conversion tracking immediately",
        id: "tracking_check",
      };
      const context = createContextWithConfidence("high");

      const result = createGatedAction(legacyAction, context);

      expect(result.id).toBe("tracking_check");
      expect(result.tier).toBe("CRITICAL");
      expect(result.description).toBe(legacyAction.text);
      expect(result.confidenceLevel).toBe("high");
    });

    it("extracts title from text before colon", () => {
      const legacyAction = {
        priority: 2,
        text: "Check landing page: Review for conversion friction points",
      };

      const result = createGatedAction(legacyAction, null);

      expect(result.title).toBe("Check landing page");
    });

    it("generates ID if not provided", () => {
      const legacyAction = {
        priority: 3,
        text: "Some action description",
      };

      const result = createGatedAction(legacyAction, null);

      expect(result.id).toMatch(/^action-\d+-/);
    });

    it("applies gating when context is provided", () => {
      const legacyAction = {
        priority: 2, // URGENT
        text: "Check something",
        id: "check_action",
      };
      const context = createContextWithConfidence("low");

      const result = createGatedAction(legacyAction, context);

      expect(result.tier).toBe("HIGH"); // demoted from URGENT
      expect(result.accuracyGated).toBe(true);
    });

    it("returns ungated action when context is null", () => {
      const legacyAction = {
        priority: 2,
        text: "Check something",
        id: "check_action",
      };

      const result = createGatedAction(legacyAction, null);

      expect(result.tier).toBe("URGENT");
      expect(result.accuracyGated).toBe(false);
      expect(result.confidenceLevel).toBe("unknown");
    });
  });

  describe("getGatingSummary", () => {
    it("returns correct counts", () => {
      const actions: PriorityAction[] = [
        {
          ...createTestAction("a1", "HIGH"),
          originalTier: "URGENT",
          accuracyGated: true,
        },
        {
          ...createTestAction("a2", "LOW"),
          originalTier: "MEDIUM",
          accuracyGated: true,
        },
        createTestAction("a3", "CRITICAL"),
      ];

      const summary = getGatingSummary(actions);

      expect(summary.totalActions).toBe(3);
      expect(summary.gatedActions).toBe(2);
      expect(summary.demotedCount).toBe(2);
      expect(summary.promotedCount).toBe(0);
    });

    it("counts promoted actions", () => {
      const actions: PriorityAction[] = [
        {
          ...createTestAction("a1", "HIGH"),
          originalTier: "MEDIUM",
          accuracyGated: true,
        },
      ];

      const summary = getGatingSummary(actions);

      expect(summary.promotedCount).toBe(1);
      expect(summary.demotedCount).toBe(0);
    });

    it("calculates average confidence", () => {
      const actions: PriorityAction[] = [
        { ...createTestAction("a1", "HIGH"), confidenceLevel: "high" },
        { ...createTestAction("a2", "HIGH"), confidenceLevel: "high" },
        { ...createTestAction("a3", "MEDIUM"), confidenceLevel: "medium" },
      ];

      const summary = getGatingSummary(actions);

      expect(summary.averageConfidence).toBe("high");
    });

    it("returns unknown confidence when all are unknown", () => {
      const actions: PriorityAction[] = [
        createTestAction("a1", "HIGH"),
        createTestAction("a2", "MEDIUM"),
      ];

      const summary = getGatingSummary(actions);

      expect(summary.averageConfidence).toBe("unknown");
    });

    it("handles empty array", () => {
      const summary = getGatingSummary([]);

      expect(summary.totalActions).toBe(0);
      expect(summary.gatedActions).toBe(0);
      expect(summary.averageConfidence).toBe("unknown");
    });
  });

  describe("hasSignificantGating", () => {
    it("returns true when URGENT action is demoted", () => {
      const actions: PriorityAction[] = [
        {
          ...createTestAction("a1", "HIGH"),
          originalTier: "URGENT",
          accuracyGated: true,
        },
      ];

      expect(hasSignificantGating(actions)).toBe(true);
    });

    it("returns true when HIGH action is demoted", () => {
      const actions: PriorityAction[] = [
        {
          ...createTestAction("a1", "LOW"),
          originalTier: "HIGH",
          accuracyGated: true,
        },
      ];

      expect(hasSignificantGating(actions)).toBe(true);
    });

    it("returns false when only MEDIUM or LOW actions are demoted", () => {
      const actions: PriorityAction[] = [
        {
          ...createTestAction("a1", "LOW"),
          originalTier: "MEDIUM",
          accuracyGated: true,
        },
      ];

      expect(hasSignificantGating(actions)).toBe(false);
    });

    it("returns false when no gating occurred", () => {
      const actions: PriorityAction[] = [
        createTestAction("a1", "CRITICAL"),
        createTestAction("a2", "URGENT"),
      ];

      expect(hasSignificantGating(actions)).toBe(false);
    });

    it("returns false for empty array", () => {
      expect(hasSignificantGating([])).toBe(false);
    });
  });
});
