/**
 * Unit tests for priority-types.ts
 *
 * Tests the 6-tier priority system display utilities.
 */

import {
  PRIORITY_ORDER,
  legacyPriorityToTier,
  tierToLegacyPriority,
  getTierDisplay,
  sortByPriority,
  filterByMinTier,
  groupByTier,
  type PriorityTier,
  type PriorityAction,
  type ConfidenceLevel,
  type SignalContribution,
} from "@/lib/priority-types";

// Helper to create test actions
function createTestAction(
  tier: PriorityTier,
  id = `action-${tier}`
): PriorityAction {
  return {
    id,
    tier,
    title: `Test ${tier} action`,
    description: `Description for ${tier} action`,
    signals: [],
    confidenceLevel: "unknown" as ConfidenceLevel,
    accuracyGated: false,
  };
}

describe("priority-types", () => {
  describe("PRIORITY_ORDER", () => {
    it("defines correct order for all 6 tiers", () => {
      expect(PRIORITY_ORDER.CRITICAL).toBe(1);
      expect(PRIORITY_ORDER.URGENT).toBe(2);
      expect(PRIORITY_ORDER.HIGH).toBe(3);
      expect(PRIORITY_ORDER.MEDIUM).toBe(4);
      expect(PRIORITY_ORDER.LOW).toBe(5);
      expect(PRIORITY_ORDER.INFORMATIONAL).toBe(6);
    });

    it("has lower number for higher priority", () => {
      expect(PRIORITY_ORDER.CRITICAL).toBeLessThan(PRIORITY_ORDER.URGENT);
      expect(PRIORITY_ORDER.URGENT).toBeLessThan(PRIORITY_ORDER.HIGH);
      expect(PRIORITY_ORDER.HIGH).toBeLessThan(PRIORITY_ORDER.MEDIUM);
      expect(PRIORITY_ORDER.MEDIUM).toBeLessThan(PRIORITY_ORDER.LOW);
      expect(PRIORITY_ORDER.LOW).toBeLessThan(PRIORITY_ORDER.INFORMATIONAL);
    });
  });

  describe("legacyPriorityToTier", () => {
    it("maps priority 1 to CRITICAL", () => {
      expect(legacyPriorityToTier(1)).toBe("CRITICAL");
    });

    it("maps priority 2 to URGENT", () => {
      expect(legacyPriorityToTier(2)).toBe("URGENT");
    });

    it("maps priority 3 to HIGH", () => {
      expect(legacyPriorityToTier(3)).toBe("HIGH");
    });

    it("maps priority 4 to MEDIUM", () => {
      expect(legacyPriorityToTier(4)).toBe("MEDIUM");
    });

    it("maps priority 5 to LOW", () => {
      expect(legacyPriorityToTier(5)).toBe("LOW");
    });

    it("maps unknown priorities to INFORMATIONAL", () => {
      expect(legacyPriorityToTier(6)).toBe("INFORMATIONAL");
      expect(legacyPriorityToTier(0)).toBe("INFORMATIONAL");
      expect(legacyPriorityToTier(100)).toBe("INFORMATIONAL");
    });
  });

  describe("tierToLegacyPriority", () => {
    it("converts CRITICAL to 1", () => {
      expect(tierToLegacyPriority("CRITICAL")).toBe(1);
    });

    it("converts URGENT to 2", () => {
      expect(tierToLegacyPriority("URGENT")).toBe(2);
    });

    it("converts HIGH to 3", () => {
      expect(tierToLegacyPriority("HIGH")).toBe(3);
    });

    it("converts MEDIUM to 4", () => {
      expect(tierToLegacyPriority("MEDIUM")).toBe(4);
    });

    it("converts LOW to 5", () => {
      expect(tierToLegacyPriority("LOW")).toBe(5);
    });

    it("converts INFORMATIONAL to 6", () => {
      expect(tierToLegacyPriority("INFORMATIONAL")).toBe(6);
    });

    it("is inverse of legacyPriorityToTier", () => {
      for (let i = 1; i <= 5; i++) {
        const tier = legacyPriorityToTier(i);
        expect(tierToLegacyPriority(tier)).toBe(i);
      }
    });
  });

  describe("getTierDisplay", () => {
    it("returns display properties for CRITICAL", () => {
      const display = getTierDisplay("CRITICAL");
      expect(display.label).toBe("Critical");
      expect(display.color).toBeDefined();
      expect(display.bgColor).toBeDefined();
      expect(display.icon).toBeDefined();
    });

    it("returns display properties for URGENT", () => {
      const display = getTierDisplay("URGENT");
      expect(display.label).toBe("Urgent");
    });

    it("returns display properties for HIGH", () => {
      const display = getTierDisplay("HIGH");
      expect(display.label).toBe("High");
    });

    it("returns display properties for MEDIUM", () => {
      const display = getTierDisplay("MEDIUM");
      expect(display.label).toBe("Medium");
    });

    it("returns display properties for LOW", () => {
      const display = getTierDisplay("LOW");
      expect(display.label).toBe("Low");
    });

    it("returns display properties for INFORMATIONAL", () => {
      const display = getTierDisplay("INFORMATIONAL");
      expect(display.label).toBe("Info");
    });

    it("returns distinct colors for each tier", () => {
      const tiers: PriorityTier[] = [
        "CRITICAL",
        "URGENT",
        "HIGH",
        "MEDIUM",
        "LOW",
        "INFORMATIONAL",
      ];
      const colors = tiers.map((tier) => getTierDisplay(tier).color);
      const uniqueColors = new Set(colors);
      expect(uniqueColors.size).toBe(tiers.length);
    });
  });

  describe("sortByPriority", () => {
    it("sorts actions by priority tier", () => {
      const actions: PriorityAction[] = [
        createTestAction("LOW"),
        createTestAction("CRITICAL"),
        createTestAction("MEDIUM"),
        createTestAction("URGENT"),
      ];

      const sorted = sortByPriority(actions);

      expect(sorted[0].tier).toBe("CRITICAL");
      expect(sorted[1].tier).toBe("URGENT");
      expect(sorted[2].tier).toBe("MEDIUM");
      expect(sorted[3].tier).toBe("LOW");
    });

    it("does not mutate original array", () => {
      const actions: PriorityAction[] = [
        createTestAction("LOW"),
        createTestAction("CRITICAL"),
      ];
      const original = [...actions];

      sortByPriority(actions);

      expect(actions).toEqual(original);
    });

    it("handles empty array", () => {
      expect(sortByPriority([])).toEqual([]);
    });

    it("handles single action", () => {
      const actions = [createTestAction("HIGH")];
      const sorted = sortByPriority(actions);
      expect(sorted).toHaveLength(1);
      expect(sorted[0].tier).toBe("HIGH");
    });
  });

  describe("filterByMinTier", () => {
    it("filters actions by minimum tier", () => {
      const actions: PriorityAction[] = [
        createTestAction("CRITICAL"),
        createTestAction("URGENT"),
        createTestAction("HIGH"),
        createTestAction("MEDIUM"),
        createTestAction("LOW"),
        createTestAction("INFORMATIONAL"),
      ];

      const filtered = filterByMinTier(actions, "HIGH");

      expect(filtered).toHaveLength(3);
      expect(filtered.map((a) => a.tier)).toEqual([
        "CRITICAL",
        "URGENT",
        "HIGH",
      ]);
    });

    it("includes all actions when min is INFORMATIONAL", () => {
      const actions: PriorityAction[] = [
        createTestAction("CRITICAL"),
        createTestAction("INFORMATIONAL"),
      ];

      const filtered = filterByMinTier(actions, "INFORMATIONAL");

      expect(filtered).toHaveLength(2);
    });

    it("only includes CRITICAL when min is CRITICAL", () => {
      const actions: PriorityAction[] = [
        createTestAction("CRITICAL"),
        createTestAction("URGENT"),
      ];

      const filtered = filterByMinTier(actions, "CRITICAL");

      expect(filtered).toHaveLength(1);
      expect(filtered[0].tier).toBe("CRITICAL");
    });

    it("handles empty array", () => {
      expect(filterByMinTier([], "HIGH")).toEqual([]);
    });
  });

  describe("groupByTier", () => {
    it("groups actions by tier", () => {
      const actions: PriorityAction[] = [
        createTestAction("CRITICAL", "c1"),
        createTestAction("CRITICAL", "c2"),
        createTestAction("HIGH", "h1"),
        createTestAction("LOW", "l1"),
      ];

      const groups = groupByTier(actions);

      expect(groups.CRITICAL).toHaveLength(2);
      expect(groups.CRITICAL[0].id).toBe("c1");
      expect(groups.CRITICAL[1].id).toBe("c2");
      expect(groups.HIGH).toHaveLength(1);
      expect(groups.LOW).toHaveLength(1);
      expect(groups.URGENT).toHaveLength(0);
      expect(groups.MEDIUM).toHaveLength(0);
      expect(groups.INFORMATIONAL).toHaveLength(0);
    });

    it("returns all tier keys even when empty", () => {
      const groups = groupByTier([]);

      expect(Object.keys(groups)).toEqual([
        "CRITICAL",
        "URGENT",
        "HIGH",
        "MEDIUM",
        "LOW",
        "INFORMATIONAL",
      ]);
    });

    it("preserves action order within tier", () => {
      const actions: PriorityAction[] = [
        createTestAction("HIGH", "first"),
        createTestAction("HIGH", "second"),
        createTestAction("HIGH", "third"),
      ];

      const groups = groupByTier(actions);

      expect(groups.HIGH.map((a) => a.id)).toEqual(["first", "second", "third"]);
    });
  });

  describe("type exports", () => {
    it("exports PriorityTier type", () => {
      const tier: PriorityTier = "CRITICAL";
      expect(tier).toBeDefined();
    });

    it("exports ConfidenceLevel type", () => {
      const level: ConfidenceLevel = "high";
      expect(level).toBeDefined();
    });

    it("exports SignalContribution interface", () => {
      const signal: SignalContribution = {
        source: "leads_count",
        value: 10,
        impact: "positive",
        weight: 1.0,
      };
      expect(signal.source).toBe("leads_count");
    });

    it("exports PriorityAction interface", () => {
      const action: PriorityAction = {
        id: "test",
        tier: "HIGH",
        title: "Test",
        description: "Test description",
        signals: [],
        confidenceLevel: "medium",
        accuracyGated: false,
      };
      expect(action.tier).toBe("HIGH");
    });
  });
});
