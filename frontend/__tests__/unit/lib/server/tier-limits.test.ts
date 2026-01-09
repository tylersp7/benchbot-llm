/**
 * Tests for tier-limits utility functions
 */

import {
  isTierAtLeast,
  getUpgradeCTA,
  getUpgradeCTAWithTracking,
  type SubscriptionTier,
  type UpgradeTriggerFeature,
} from "@/lib/server/tier-limits";

describe("tier-limits", () => {
  describe("isTierAtLeast", () => {
    it("returns true when tier equals minimum", () => {
      expect(isTierAtLeast("free", "free")).toBe(true);
      expect(isTierAtLeast("essentials", "essentials")).toBe(true);
      expect(isTierAtLeast("pro", "pro")).toBe(true);
      expect(isTierAtLeast("enterprise", "enterprise")).toBe(true);
    });

    it("returns true when tier is above minimum", () => {
      expect(isTierAtLeast("essentials", "free")).toBe(true);
      expect(isTierAtLeast("pro", "free")).toBe(true);
      expect(isTierAtLeast("pro", "essentials")).toBe(true);
      expect(isTierAtLeast("enterprise", "free")).toBe(true);
      expect(isTierAtLeast("enterprise", "pro")).toBe(true);
    });

    it("returns false when tier is below minimum", () => {
      expect(isTierAtLeast("free", "essentials")).toBe(false);
      expect(isTierAtLeast("free", "pro")).toBe(false);
      expect(isTierAtLeast("essentials", "pro")).toBe(false);
      expect(isTierAtLeast("pro", "enterprise")).toBe(false);
    });
  });

  describe("getUpgradeCTA", () => {
    it("returns correct CTA for data_sources", () => {
      const cta = getUpgradeCTA("data_sources");
      expect(cta.title).toBe("Connect More Platforms");
      expect(cta.targetTier).toBe("essentials");
      expect(cta.description).toContain("connect additional ad platforms");
    });

    it("returns correct CTA for team_members", () => {
      const cta = getUpgradeCTA("team_members");
      expect(cta.title).toBe("Grow Your Team");
      expect(cta.targetTier).toBe("essentials");
    });

    it("returns correct CTA for recommendations", () => {
      const cta = getUpgradeCTA("recommendations");
      expect(cta.title).toBe("Unlock All Recommendations");
      expect(cta.targetTier).toBe("essentials");
    });

    it("returns correct CTA for simulator", () => {
      const cta = getUpgradeCTA("simulator");
      expect(cta.title).toBe("Access Scenario Simulator");
      expect(cta.targetTier).toBe("essentials");
    });

    it("returns correct CTA for api (requires pro)", () => {
      const cta = getUpgradeCTA("api");
      expect(cta.title).toBe("Enable API Access");
      expect(cta.targetTier).toBe("pro");
    });

    it("returns correct CTA for forecast", () => {
      const cta = getUpgradeCTA("forecast");
      expect(cta.title).toBe("Extend Forecast Horizon");
      expect(cta.targetTier).toBe("essentials");
    });
  });

  describe("getUpgradeCTAWithTracking", () => {
    it("includes CTA info plus trigger feature", () => {
      const result = getUpgradeCTAWithTracking(
        "recommendations",
        "locked_recommendation"
      );

      expect(result.title).toBe("Unlock All Recommendations");
      expect(result.targetTier).toBe("essentials");
      expect(result.triggerFeature).toBe("locked_recommendation");
    });

    it("works with different trigger features", () => {
      const features: UpgradeTriggerFeature[] = [
        "locked_recommendation",
        "data_source_limit",
        "team_member_limit",
        "forecast_limit",
        "simulator_locked",
        "reports_locked",
        "api_locked",
        "pricing_page",
        "settings_billing",
      ];

      features.forEach(trigger => {
        const result = getUpgradeCTAWithTracking("data_sources", trigger);
        expect(result.triggerFeature).toBe(trigger);
        expect(result.title).toBeDefined();
      });
    });
  });
});
