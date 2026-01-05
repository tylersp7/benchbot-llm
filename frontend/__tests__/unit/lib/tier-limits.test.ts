/**
 * Tests for tier-limits utility
 */

import {
  SubscriptionTier,
  TierLimits,
  isTierAtLeast,
  getUpgradeCTA,
  clearTierLimitsCache,
} from "@/lib/server/tier-limits";

// Mock the database module
jest.mock("@/lib/server/db", () => ({
  withPgClient: jest.fn(),
}));

import { withPgClient } from "@/lib/server/db";

const mockWithPgClient = withPgClient as jest.Mock;

describe("tier-limits", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearTierLimitsCache();
  });

  describe("isTierAtLeast", () => {
    it("returns true when tier equals minTier", () => {
      expect(isTierAtLeast("free", "free")).toBe(true);
      expect(isTierAtLeast("essentials", "essentials")).toBe(true);
      expect(isTierAtLeast("pro", "pro")).toBe(true);
      expect(isTierAtLeast("enterprise", "enterprise")).toBe(true);
    });

    it("returns true when tier is higher than minTier", () => {
      expect(isTierAtLeast("essentials", "free")).toBe(true);
      expect(isTierAtLeast("pro", "free")).toBe(true);
      expect(isTierAtLeast("pro", "essentials")).toBe(true);
      expect(isTierAtLeast("enterprise", "free")).toBe(true);
      expect(isTierAtLeast("enterprise", "essentials")).toBe(true);
      expect(isTierAtLeast("enterprise", "pro")).toBe(true);
    });

    it("returns false when tier is lower than minTier", () => {
      expect(isTierAtLeast("free", "essentials")).toBe(false);
      expect(isTierAtLeast("free", "pro")).toBe(false);
      expect(isTierAtLeast("free", "enterprise")).toBe(false);
      expect(isTierAtLeast("essentials", "pro")).toBe(false);
      expect(isTierAtLeast("essentials", "enterprise")).toBe(false);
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

    it("returns correct CTA for reports", () => {
      const cta = getUpgradeCTA("reports");
      expect(cta.title).toBe("Export Custom Reports");
      expect(cta.targetTier).toBe("essentials");
    });

    it("returns correct CTA for api", () => {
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

  describe("getTierLimits", () => {
    const { getTierLimits } = require("@/lib/server/tier-limits");

    it("returns limits from database when available", async () => {
      mockWithPgClient.mockImplementation(async fn => {
        const mockClient = {
          query: jest.fn().mockResolvedValue({
            rows: [
              {
                tier: "free",
                max_data_sources: 2,
                max_team_members: 2,
                max_recommendations_unlocked: 2,
                forecast_days: 14,
                can_access_simulator: false,
                can_export_reports: false,
                can_use_api: false,
                can_white_label: false,
              },
              {
                tier: "pro",
                max_data_sources: -1,
                max_team_members: -1,
                max_recommendations_unlocked: -1,
                forecast_days: 90,
                can_access_simulator: true,
                can_export_reports: true,
                can_use_api: true,
                can_white_label: true,
              },
            ],
          }),
        };
        return fn(mockClient);
      });

      const limits = await getTierLimits();

      expect(limits.free.maxDataSources).toBe(2);
      expect(limits.free.forecastDays).toBe(14);
      expect(limits.pro.maxDataSources).toBe(-1);
      expect(limits.pro.canAccessSimulator).toBe(true);
    });

    it("returns defaults when database fails", async () => {
      mockWithPgClient.mockRejectedValue(new Error("DB connection failed"));

      const limits = await getTierLimits();

      // Should return default values
      expect(limits.free.maxDataSources).toBe(1);
      expect(limits.free.maxTeamMembers).toBe(1);
      expect(limits.free.forecastDays).toBe(7);
      expect(limits.pro.maxDataSources).toBe(-1);
    });

    it("caches results on subsequent calls", async () => {
      let callCount = 0;
      mockWithPgClient.mockImplementation(async fn => {
        callCount++;
        const mockClient = {
          query: jest.fn().mockResolvedValue({ rows: [] }),
        };
        return fn(mockClient);
      });

      await getTierLimits();
      await getTierLimits();
      await getTierLimits();

      expect(callCount).toBe(1);
    });
  });

  describe("getOrgTier", () => {
    const { getOrgTier } = require("@/lib/server/tier-limits");

    it("returns org tier from database", async () => {
      mockWithPgClient.mockImplementation(async fn => {
        const mockClient = {
          query: jest.fn().mockResolvedValue({
            rows: [{ subscription_tier: "pro" }],
          }),
        };
        return fn(mockClient);
      });

      const tier = await getOrgTier("org-123");
      expect(tier).toBe("pro");
    });

    it("returns free when org not found", async () => {
      mockWithPgClient.mockImplementation(async fn => {
        const mockClient = {
          query: jest.fn().mockResolvedValue({ rows: [] }),
        };
        return fn(mockClient);
      });

      const tier = await getOrgTier("org-not-found");
      expect(tier).toBe("free");
    });

    it("returns free when database fails", async () => {
      mockWithPgClient.mockRejectedValue(new Error("DB error"));

      const tier = await getOrgTier("org-123");
      expect(tier).toBe("free");
    });

    it("returns free when tier is invalid", async () => {
      mockWithPgClient.mockImplementation(async fn => {
        const mockClient = {
          query: jest.fn().mockResolvedValue({
            rows: [{ subscription_tier: "invalid_tier" }],
          }),
        };
        return fn(mockClient);
      });

      const tier = await getOrgTier("org-123");
      expect(tier).toBe("free");
    });
  });

  describe("getOrgLimits", () => {
    const { getOrgLimits } = require("@/lib/server/tier-limits");

    it("returns correct limits for org tier", async () => {
      // First call gets tier, second gets limits
      let queryCount = 0;
      mockWithPgClient.mockImplementation(async fn => {
        const mockClient = {
          query: jest.fn().mockImplementation(() => {
            queryCount++;
            if (queryCount === 1) {
              // getOrgTier query
              return { rows: [{ subscription_tier: "essentials" }] };
            }
            // getTierLimits query
            return { rows: [] };
          }),
        };
        return fn(mockClient);
      });

      const limits = await getOrgLimits("org-123");

      expect(limits.tier).toBe("essentials");
      expect(limits.maxDataSources).toBe(5);
      expect(limits.canAccessSimulator).toBe(true);
    });
  });

  describe("canAddDataSource", () => {
    const { canAddDataSource } = require("@/lib/server/tier-limits");

    it("allows adding when under limit", async () => {
      let queryCount = 0;
      mockWithPgClient.mockImplementation(async fn => {
        const mockClient = {
          query: jest.fn().mockImplementation(() => {
            queryCount++;
            if (queryCount === 1)
              return { rows: [{ subscription_tier: "free" }] };
            if (queryCount === 2) return { rows: [] }; // tier_limits
            return { rows: [{ count: "0" }] }; // current count
          }),
        };
        return fn(mockClient);
      });

      const result = await canAddDataSource("org-123");
      expect(result.allowed).toBe(true);
    });

    it("blocks adding when at limit", async () => {
      let queryCount = 0;
      mockWithPgClient.mockImplementation(async fn => {
        const mockClient = {
          query: jest.fn().mockImplementation(() => {
            queryCount++;
            if (queryCount === 1)
              return { rows: [{ subscription_tier: "free" }] };
            if (queryCount === 2) return { rows: [] }; // tier_limits
            return { rows: [{ count: "1" }] }; // current count = limit
          }),
        };
        return fn(mockClient);
      });

      const result = await canAddDataSource("org-123");
      expect(result.allowed).toBe(false);
      expect(result.reason).toContain("free plan allows up to 1 data source");
    });

    it("always allows for unlimited tiers", async () => {
      let queryCount = 0;
      mockWithPgClient.mockImplementation(async fn => {
        const mockClient = {
          query: jest.fn().mockImplementation(() => {
            queryCount++;
            if (queryCount === 1)
              return { rows: [{ subscription_tier: "pro" }] };
            return { rows: [] }; // tier_limits
          }),
        };
        return fn(mockClient);
      });

      const result = await canAddDataSource("org-123");
      expect(result.allowed).toBe(true);
    });
  });

  describe("canAddTeamMember", () => {
    const { canAddTeamMember } = require("@/lib/server/tier-limits");

    it("allows adding when under limit", async () => {
      let queryCount = 0;
      mockWithPgClient.mockImplementation(async fn => {
        const mockClient = {
          query: jest.fn().mockImplementation(() => {
            queryCount++;
            if (queryCount === 1)
              return { rows: [{ subscription_tier: "essentials" }] };
            if (queryCount === 2) return { rows: [] }; // tier_limits
            return { rows: [{ count: "3" }] }; // current count
          }),
        };
        return fn(mockClient);
      });

      const result = await canAddTeamMember("org-123");
      expect(result.allowed).toBe(true);
    });

    it("blocks adding when at limit", async () => {
      let queryCount = 0;
      mockWithPgClient.mockImplementation(async fn => {
        const mockClient = {
          query: jest.fn().mockImplementation(() => {
            queryCount++;
            if (queryCount === 1)
              return { rows: [{ subscription_tier: "essentials" }] };
            if (queryCount === 2) return { rows: [] }; // tier_limits
            return { rows: [{ count: "5" }] }; // current count = limit
          }),
        };
        return fn(mockClient);
      });

      const result = await canAddTeamMember("org-123");
      expect(result.allowed).toBe(false);
      expect(result.reason).toContain(
        "essentials plan allows up to 5 team members"
      );
    });
  });

  describe("canAccessFeature", () => {
    const { canAccessFeature } = require("@/lib/server/tier-limits");

    it("allows simulator for essentials tier", async () => {
      let queryCount = 0;
      mockWithPgClient.mockImplementation(async fn => {
        const mockClient = {
          query: jest.fn().mockImplementation(() => {
            queryCount++;
            if (queryCount === 1)
              return { rows: [{ subscription_tier: "essentials" }] };
            return { rows: [] }; // tier_limits
          }),
        };
        return fn(mockClient);
      });

      const result = await canAccessFeature("org-123", "simulator");
      expect(result.allowed).toBe(true);
    });

    it("blocks simulator for free tier", async () => {
      let queryCount = 0;
      mockWithPgClient.mockImplementation(async fn => {
        const mockClient = {
          query: jest.fn().mockImplementation(() => {
            queryCount++;
            if (queryCount === 1)
              return { rows: [{ subscription_tier: "free" }] };
            return { rows: [] }; // tier_limits
          }),
        };
        return fn(mockClient);
      });

      const result = await canAccessFeature("org-123", "simulator");
      expect(result.allowed).toBe(false);
      expect(result.reason).toContain(
        "Scenario Simulator requires essentials or higher"
      );
    });

    it("blocks API access for essentials tier", async () => {
      let queryCount = 0;
      mockWithPgClient.mockImplementation(async fn => {
        const mockClient = {
          query: jest.fn().mockImplementation(() => {
            queryCount++;
            if (queryCount === 1)
              return { rows: [{ subscription_tier: "essentials" }] };
            return { rows: [] }; // tier_limits
          }),
        };
        return fn(mockClient);
      });

      const result = await canAccessFeature("org-123", "api");
      expect(result.allowed).toBe(false);
      expect(result.reason).toContain("API access requires pro or higher");
    });

    it("allows all features for pro tier", async () => {
      let queryCount = 0;
      mockWithPgClient.mockImplementation(async fn => {
        const mockClient = {
          query: jest.fn().mockImplementation(() => {
            queryCount++;
            if (queryCount === 1)
              return { rows: [{ subscription_tier: "pro" }] };
            return { rows: [] }; // tier_limits
          }),
        };
        return fn(mockClient);
      });

      const features = ["simulator", "reports", "api", "white_label"] as const;
      for (const feature of features) {
        clearTierLimitsCache();
        queryCount = 0;
        const result = await canAccessFeature("org-123", feature);
        expect(result.allowed).toBe(true);
      }
    });
  });

  describe("isRecommendationLocked", () => {
    const { isRecommendationLocked } = require("@/lib/server/tier-limits");

    it("returns false for first recommendation on free tier", async () => {
      let queryCount = 0;
      mockWithPgClient.mockImplementation(async fn => {
        const mockClient = {
          query: jest.fn().mockImplementation(() => {
            queryCount++;
            if (queryCount === 1)
              return { rows: [{ subscription_tier: "free" }] };
            return { rows: [] }; // tier_limits
          }),
        };
        return fn(mockClient);
      });

      const locked = await isRecommendationLocked("org-123", 0);
      expect(locked).toBe(false);
    });

    it("returns true for second recommendation on free tier", async () => {
      let queryCount = 0;
      mockWithPgClient.mockImplementation(async fn => {
        const mockClient = {
          query: jest.fn().mockImplementation(() => {
            queryCount++;
            if (queryCount === 1)
              return { rows: [{ subscription_tier: "free" }] };
            return { rows: [] }; // tier_limits
          }),
        };
        return fn(mockClient);
      });

      const locked = await isRecommendationLocked("org-123", 1);
      expect(locked).toBe(true);
    });

    it("returns false for all recommendations on pro tier", async () => {
      let queryCount = 0;
      mockWithPgClient.mockImplementation(async fn => {
        const mockClient = {
          query: jest.fn().mockImplementation(() => {
            queryCount++;
            if (queryCount === 1)
              return { rows: [{ subscription_tier: "pro" }] };
            return { rows: [] }; // tier_limits
          }),
        };
        return fn(mockClient);
      });

      for (let i = 0; i < 10; i++) {
        clearTierLimitsCache();
        queryCount = 0;
        const locked = await isRecommendationLocked("org-123", i);
        expect(locked).toBe(false);
      }
    });
  });

  describe("getForecastDaysAllowed", () => {
    const { getForecastDaysAllowed } = require("@/lib/server/tier-limits");

    it("returns 7 days for free tier", async () => {
      let queryCount = 0;
      mockWithPgClient.mockImplementation(async fn => {
        const mockClient = {
          query: jest.fn().mockImplementation(() => {
            queryCount++;
            if (queryCount === 1)
              return { rows: [{ subscription_tier: "free" }] };
            return { rows: [] }; // tier_limits
          }),
        };
        return fn(mockClient);
      });

      const days = await getForecastDaysAllowed("org-123");
      expect(days).toBe(7);
    });

    it("returns 30 days for essentials tier", async () => {
      let queryCount = 0;
      mockWithPgClient.mockImplementation(async fn => {
        const mockClient = {
          query: jest.fn().mockImplementation(() => {
            queryCount++;
            if (queryCount === 1)
              return { rows: [{ subscription_tier: "essentials" }] };
            return { rows: [] }; // tier_limits
          }),
        };
        return fn(mockClient);
      });

      const days = await getForecastDaysAllowed("org-123");
      expect(days).toBe(30);
    });

    it("returns 90 days for pro tier", async () => {
      let queryCount = 0;
      mockWithPgClient.mockImplementation(async fn => {
        const mockClient = {
          query: jest.fn().mockImplementation(() => {
            queryCount++;
            if (queryCount === 1)
              return { rows: [{ subscription_tier: "pro" }] };
            return { rows: [] }; // tier_limits
          }),
        };
        return fn(mockClient);
      });

      const days = await getForecastDaysAllowed("org-123");
      expect(days).toBe(90);
    });

    it("returns 180 days for enterprise tier", async () => {
      let queryCount = 0;
      mockWithPgClient.mockImplementation(async fn => {
        const mockClient = {
          query: jest.fn().mockImplementation(() => {
            queryCount++;
            if (queryCount === 1)
              return { rows: [{ subscription_tier: "enterprise" }] };
            return { rows: [] }; // tier_limits
          }),
        };
        return fn(mockClient);
      });

      const days = await getForecastDaysAllowed("org-123");
      expect(days).toBe(180);
    });
  });
});
