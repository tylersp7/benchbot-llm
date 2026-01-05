/**
 * Guidance Experiment Unit Tests
 *
 * Tests for the A/B testing infrastructure for zero-lead guidance.
 */

import {
  assignGuidanceVariant,
  getVariantDisplayName,
  getVariantMessaging,
  isExperimentActive,
  GUIDANCE_EXPERIMENT_KEY,
  GUIDANCE_EXPERIMENT_CONFIG,
  VARIANT_MESSAGING,
  type GuidanceVariant,
} from "../../../lib/guidance-experiment";

describe("Guidance Experiment", () => {
  describe("assignGuidanceVariant", () => {
    it("returns a valid variant for any org ID", () => {
      const validVariants: GuidanceVariant[] = [
        "control",
        "actionable",
        "educational",
      ];
      const testOrgIds = [
        "org_123",
        "org_456",
        "org_abc",
        "test-org-1",
        "a",
        "very-long-organization-identifier-12345",
      ];

      testOrgIds.forEach(orgId => {
        const variant = assignGuidanceVariant(orgId);
        expect(validVariants).toContain(variant);
      });
    });

    it("returns consistent variant for same org ID", () => {
      const orgId = "org_consistent_test";
      const firstAssignment = assignGuidanceVariant(orgId);

      // Call multiple times
      for (let i = 0; i < 10; i++) {
        expect(assignGuidanceVariant(orgId)).toBe(firstAssignment);
      }
    });

    it("distributes variants across different org IDs", () => {
      const variants: Record<GuidanceVariant, number> = {
        control: 0,
        actionable: 0,
        educational: 0,
      };

      // Test with 300 org IDs to get reasonable distribution
      for (let i = 0; i < 300; i++) {
        const variant = assignGuidanceVariant(`org_${i}`);
        variants[variant]++;
      }

      // Each variant should have at least some representation (>10%)
      expect(variants.control).toBeGreaterThan(30);
      expect(variants.actionable).toBeGreaterThan(30);
      expect(variants.educational).toBeGreaterThan(30);
    });

    it("handles edge case org IDs", () => {
      const edgeCases = ["", " ", "0", "-1", "null", "undefined"];

      edgeCases.forEach(orgId => {
        const variant = assignGuidanceVariant(orgId);
        expect(["control", "actionable", "educational"]).toContain(variant);
      });
    });
  });

  describe("getVariantDisplayName", () => {
    it("returns correct display names", () => {
      expect(getVariantDisplayName("control")).toBe("Control (Default)");
      expect(getVariantDisplayName("actionable")).toBe("Actionable");
      expect(getVariantDisplayName("educational")).toBe("Educational");
    });
  });

  describe("getVariantMessaging", () => {
    it("returns messaging for control variant", () => {
      const messaging = getVariantMessaging("control");
      expect(messaging.headlines.gathering).toBe(
        "Gathering data — derived KPIs are temporarily hidden."
      );
      expect(messaging.headlines.limited).toBe(
        "Limited sample — keep traffic flowing to firm up CPL/CVR."
      );
      expect(messaging.actionPrefix).toBe("");
      expect(messaging.bulletStyle).toBe("default");
    });

    it("returns messaging for actionable variant", () => {
      const messaging = getVariantMessaging("actionable");
      expect(messaging.headlines.gathering).toContain("Complete these steps");
      expect(messaging.headlines.limited).toContain("Almost there");
      expect(messaging.actionPrefix).toBe("→ ");
      expect(messaging.bulletStyle).toBe("numbered");
    });

    it("returns messaging for educational variant", () => {
      const messaging = getVariantMessaging("educational");
      expect(messaging.headlines.gathering).toContain("Learning phase");
      expect(messaging.headlines.limited).toContain("Building confidence");
      expect(messaging.actionPrefix).toBe("💡 ");
      expect(messaging.bulletStyle).toBe("contextual");
    });
  });

  describe("isExperimentActive", () => {
    const originalEnv = process.env.GUIDANCE_EXPERIMENT_ACTIVE;

    afterEach(() => {
      if (originalEnv !== undefined) {
        process.env.GUIDANCE_EXPERIMENT_ACTIVE = originalEnv;
      } else {
        delete process.env.GUIDANCE_EXPERIMENT_ACTIVE;
      }
    });

    it("returns false when env var is not set", () => {
      delete process.env.GUIDANCE_EXPERIMENT_ACTIVE;
      expect(isExperimentActive()).toBe(false);
    });

    it("returns true when env var is 'true'", () => {
      process.env.GUIDANCE_EXPERIMENT_ACTIVE = "true";
      expect(isExperimentActive()).toBe(true);
    });

    it("returns false for any other value", () => {
      process.env.GUIDANCE_EXPERIMENT_ACTIVE = "false";
      expect(isExperimentActive()).toBe(false);

      process.env.GUIDANCE_EXPERIMENT_ACTIVE = "1";
      expect(isExperimentActive()).toBe(false);

      process.env.GUIDANCE_EXPERIMENT_ACTIVE = "yes";
      expect(isExperimentActive()).toBe(false);
    });
  });

  describe("GUIDANCE_EXPERIMENT_CONFIG", () => {
    it("has correct key", () => {
      expect(GUIDANCE_EXPERIMENT_KEY).toBe("zero-lead-guidance-v1");
      expect(GUIDANCE_EXPERIMENT_CONFIG.key).toBe(GUIDANCE_EXPERIMENT_KEY);
    });

    it("has all three variants configured", () => {
      const { variants } = GUIDANCE_EXPERIMENT_CONFIG;
      expect(variants.control).toBeDefined();
      expect(variants.actionable).toBeDefined();
      expect(variants.educational).toBeDefined();
    });

    it("variant weights sum to ~100", () => {
      const { variants } = GUIDANCE_EXPERIMENT_CONFIG;
      const totalWeight =
        variants.control.weight +
        variants.actionable.weight +
        variants.educational.weight;
      expect(totalWeight).toBe(100);
    });

    it("has primary metric defined", () => {
      expect(GUIDANCE_EXPERIMENT_CONFIG.primaryMetric).toBe(
        "guidance_action_ctr"
      );
    });

    it("has secondary metrics defined", () => {
      expect(GUIDANCE_EXPERIMENT_CONFIG.secondaryMetrics).toContain(
        "time_to_first_lead"
      );
      expect(GUIDANCE_EXPERIMENT_CONFIG.secondaryMetrics).toContain(
        "guidance_feedback_score"
      );
    });
  });

  describe("VARIANT_MESSAGING", () => {
    it("has messaging for all variants", () => {
      expect(VARIANT_MESSAGING.control).toBeDefined();
      expect(VARIANT_MESSAGING.actionable).toBeDefined();
      expect(VARIANT_MESSAGING.educational).toBeDefined();
    });

    it("each variant has headlines for both guidance states", () => {
      Object.values(VARIANT_MESSAGING).forEach(messaging => {
        expect(messaging.headlines.gathering).toBeTruthy();
        expect(messaging.headlines.limited).toBeTruthy();
      });
    });

    it("actionable variant uses arrow prefix", () => {
      expect(VARIANT_MESSAGING.actionable.actionPrefix).toBe("→ ");
    });

    it("educational variant uses lightbulb prefix", () => {
      expect(VARIANT_MESSAGING.educational.actionPrefix).toBe("💡 ");
    });
  });
});
