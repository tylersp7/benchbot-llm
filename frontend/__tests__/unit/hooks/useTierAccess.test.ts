/**
 * useTierAccess Hook Tests
 *
 * Tests the subscription tier access hook that provides
 * feature gating and upgrade CTA information.
 */

import { renderHook, act, waitFor } from "@testing-library/react";
import {
  useTierAccess,
  __resetCacheForTesting,
} from "../../../hooks/useTierAccess";
import type { TierAccessResponse } from "@/pages/api/org/tier-access";

// Mock fetch
const mockFetch = jest.fn();
global.fetch = mockFetch;

describe("useTierAccess", () => {
  const mockProResponse: TierAccessResponse = {
    ok: true,
    tier: "pro",
    limits: {
      tier: "pro",
      maxDataSources: -1,
      maxTeamMembers: 10,
      maxRecommendationsUnlocked: -1,
      canAccessSimulator: true,
      canExportReports: true,
      canUseApi: true,
      canWhiteLabel: false,
      forecastDays: 90,
    },
    features: {
      simulator: true,
      reports: true,
      api: true,
      whiteLabel: false,
    },
    quotas: {
      dataSources: { max: -1, unlimited: true },
      teamMembers: { max: 10, unlimited: false },
      recommendations: { max: -1, unlimited: true },
      forecastDays: 90,
    },
    upgradeCTAs: {
      dataSources: {
        title: "Unlimited Data Sources",
        description: "Connect all your platforms",
        targetTier: "enterprise",
      },
      recommendations: {
        title: "Unlock All Insights",
        description: "Get unlimited recommendations",
        targetTier: "pro",
      },
      simulator: {
        title: "Budget Simulator",
        description: "Run what-if scenarios",
        targetTier: "pro",
      },
      reports: {
        title: "Export Reports",
        description: "Generate PDF reports",
        targetTier: "pro",
      },
      api: {
        title: "API Access",
        description: "Integrate with your tools",
        targetTier: "enterprise",
      },
    },
  };

  const mockFreeResponse: TierAccessResponse = {
    ok: true,
    tier: "free",
    limits: {
      tier: "free",
      maxDataSources: 1,
      maxTeamMembers: 1,
      maxRecommendationsUnlocked: 3,
      canAccessSimulator: false,
      canExportReports: false,
      canUseApi: false,
      canWhiteLabel: false,
      forecastDays: 7,
    },
    features: {
      simulator: false,
      reports: false,
      api: false,
      whiteLabel: false,
    },
    quotas: {
      dataSources: { max: 1, unlimited: false },
      teamMembers: { max: 1, unlimited: false },
      recommendations: { max: 3, unlimited: false },
      forecastDays: 7,
    },
    upgradeCTAs: {
      dataSources: {
        title: "Connect More Platforms",
        description: "Upgrade to connect more",
        targetTier: "essentials",
      },
      recommendations: {
        title: "Unlock More Insights",
        description: "See all recommendations",
        targetTier: "essentials",
      },
      simulator: {
        title: "Budget Simulator",
        description: "Run what-if scenarios",
        targetTier: "pro",
      },
      reports: {
        title: "Export Reports",
        description: "Generate PDF reports",
        targetTier: "pro",
      },
      api: {
        title: "API Access",
        description: "Integrate with your tools",
        targetTier: "enterprise",
      },
    },
  };

  beforeEach(() => {
    jest.clearAllMocks();
    // Reset module-level cache before each test
    __resetCacheForTesting();
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockProResponse),
    });
  });

  describe("initial loading", () => {
    it("starts in loading state", () => {
      const { result } = renderHook(() => useTierAccess());
      expect(result.current.loading).toBe(true);
      expect(result.current.ready).toBe(false);
    });

    it("fetches tier access on mount", async () => {
      renderHook(() => useTierAccess());

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith("/api/org/tier-access");
      });
    });

    it("sets ready to true after successful fetch", async () => {
      const { result } = renderHook(() => useTierAccess());

      await waitFor(() => {
        expect(result.current.ready).toBe(true);
        expect(result.current.loading).toBe(false);
      });
    });
  });

  describe("tier data", () => {
    it("returns tier from response", async () => {
      const { result } = renderHook(() => useTierAccess());

      await waitFor(() => {
        expect(result.current.tier).toBe("pro");
      });
    });

    it("returns null tier when loading", () => {
      const { result } = renderHook(() => useTierAccess());
      expect(result.current.tier).toBe(null);
    });
  });

  describe("feature access", () => {
    it("returns correct feature flags for pro tier", async () => {
      const { result } = renderHook(() => useTierAccess());

      await waitFor(() => {
        expect(result.current.canAccessSimulator).toBe(true);
        expect(result.current.canExportReports).toBe(true);
        expect(result.current.canUseApi).toBe(true);
        expect(result.current.canWhiteLabel).toBe(false);
      });
    });

    it("returns false for all features on free tier", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockFreeResponse),
      });

      const { result } = renderHook(() => useTierAccess());

      await waitFor(() => {
        expect(result.current.canAccessSimulator).toBe(false);
        expect(result.current.canExportReports).toBe(false);
        expect(result.current.canUseApi).toBe(false);
        expect(result.current.canWhiteLabel).toBe(false);
      });
    });
  });

  describe("quotas", () => {
    it("returns correct quotas for pro tier", async () => {
      const { result } = renderHook(() => useTierAccess());

      await waitFor(() => {
        expect(result.current.maxDataSources).toBe(-1);
        expect(result.current.maxTeamMembers).toBe(10);
        expect(result.current.maxRecommendations).toBe(-1);
        expect(result.current.forecastDays).toBe(90);
      });
    });

    it("returns limited quotas for free tier", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockFreeResponse),
      });

      const { result } = renderHook(() => useTierAccess());

      await waitFor(() => {
        expect(result.current.maxDataSources).toBe(1);
        expect(result.current.maxTeamMembers).toBe(1);
        expect(result.current.maxRecommendations).toBe(3);
        expect(result.current.forecastDays).toBe(7);
      });
    });
  });

  describe("isRecommendationLocked", () => {
    it("returns false for unlocked recommendations on pro tier", async () => {
      const { result } = renderHook(() => useTierAccess());

      await waitFor(() => {
        expect(result.current.isRecommendationLocked(0)).toBe(false);
        expect(result.current.isRecommendationLocked(10)).toBe(false);
        expect(result.current.isRecommendationLocked(100)).toBe(false);
      });
    });

    it("returns true for locked recommendations on free tier", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockFreeResponse),
      });

      const { result } = renderHook(() => useTierAccess());

      await waitFor(() => {
        expect(result.current.isRecommendationLocked(0)).toBe(false);
        expect(result.current.isRecommendationLocked(1)).toBe(false);
        expect(result.current.isRecommendationLocked(2)).toBe(false);
        expect(result.current.isRecommendationLocked(3)).toBe(true);
        expect(result.current.isRecommendationLocked(4)).toBe(true);
      });
    });

    it("returns true while loading", () => {
      const { result } = renderHook(() => useTierAccess());
      expect(result.current.isRecommendationLocked(0)).toBe(true);
    });
  });

  describe("isTierAtLeast", () => {
    it("returns true for same tier", async () => {
      const { result } = renderHook(() => useTierAccess());

      await waitFor(() => {
        expect(result.current.isTierAtLeast("pro")).toBe(true);
      });
    });

    it("returns true for lower tiers", async () => {
      const { result } = renderHook(() => useTierAccess());

      await waitFor(() => {
        expect(result.current.isTierAtLeast("free")).toBe(true);
        expect(result.current.isTierAtLeast("essentials")).toBe(true);
      });
    });

    it("returns false for higher tiers", async () => {
      const { result } = renderHook(() => useTierAccess());

      await waitFor(() => {
        expect(result.current.isTierAtLeast("enterprise")).toBe(false);
      });
    });

    it("returns false while loading", () => {
      const { result } = renderHook(() => useTierAccess());
      expect(result.current.isTierAtLeast("free")).toBe(false);
    });
  });

  describe("getUpgradeCTA", () => {
    it("returns CTA for feature", async () => {
      const { result } = renderHook(() => useTierAccess());

      await waitFor(() => {
        const cta = result.current.getUpgradeCTA("simulator");
        expect(cta).not.toBeNull();
        expect(cta?.title).toBe("Budget Simulator");
        expect(cta?.targetTier).toBe("pro");
      });
    });

    it("returns null while loading", () => {
      const { result } = renderHook(() => useTierAccess());
      expect(result.current.getUpgradeCTA("simulator")).toBeNull();
    });

    it("returns CTAs for all features", async () => {
      const { result } = renderHook(() => useTierAccess());

      await waitFor(() => {
        expect(result.current.getUpgradeCTA("dataSources")).not.toBeNull();
        expect(result.current.getUpgradeCTA("recommendations")).not.toBeNull();
        expect(result.current.getUpgradeCTA("simulator")).not.toBeNull();
        expect(result.current.getUpgradeCTA("reports")).not.toBeNull();
        expect(result.current.getUpgradeCTA("api")).not.toBeNull();
      });
    });
  });

  describe("refresh", () => {
    it("refetches tier data when cache is stale", async () => {
      const { result } = renderHook(() => useTierAccess());

      await waitFor(() => {
        expect(result.current.ready).toBe(true);
      });

      // Initial fetch should have been called
      expect(mockFetch).toHaveBeenCalledWith("/api/org/tier-access");
      expect(mockFetch).toHaveBeenCalledTimes(1);

      // Calling refresh within TTL should still use cache (no new fetch)
      await act(async () => {
        await result.current.refresh();
      });

      // Should not have made a second fetch due to cache
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });
  });

  describe("error handling", () => {
    it("sets error on fetch failure", async () => {
      const consoleSpy = jest
        .spyOn(console, "error")
        .mockImplementation(() => {});
      // Reset and set new mock behavior
      mockFetch.mockReset();
      mockFetch.mockRejectedValue(new Error("Network error"));

      const { result } = renderHook(() => useTierAccess());

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
        expect(result.current.error).toBe("Network error");
      });

      consoleSpy.mockRestore();
    });

    it("sets error on non-ok response", async () => {
      const consoleSpy = jest
        .spyOn(console, "error")
        .mockImplementation(() => {});
      // Reset and set new mock behavior
      mockFetch.mockReset();
      mockFetch.mockResolvedValue({
        ok: false,
        status: 500,
      });

      const { result } = renderHook(() => useTierAccess());

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
        expect(result.current.error).toBe("HTTP 500");
      });

      consoleSpy.mockRestore();
    });

    it("returns default values on error", async () => {
      const consoleSpy = jest
        .spyOn(console, "error")
        .mockImplementation(() => {});
      // Reset and set new mock behavior
      mockFetch.mockReset();
      mockFetch.mockRejectedValue(new Error("Network error"));

      const { result } = renderHook(() => useTierAccess());

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      // Should return safe defaults
      expect(result.current.canAccessSimulator).toBe(false);
      expect(result.current.maxDataSources).toBe(1);
      expect(result.current.tier).toBeNull();

      consoleSpy.mockRestore();
    });
  });

  describe("caching", () => {
    it("uses cached data for subsequent hook instances", async () => {
      // First hook instance - make sure mock is set up
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(mockProResponse),
      });

      const { result: result1 } = renderHook(() => useTierAccess());

      await waitFor(() => {
        expect(result1.current.ready).toBe(true);
      });

      // First fetch should have been made
      expect(mockFetch).toHaveBeenCalledTimes(1);

      // Second hook instance should use cached data
      const { result: result2 } = renderHook(() => useTierAccess());

      // Wait for second hook to initialize
      await waitFor(() => {
        expect(result2.current.tier).toBe("pro");
      });

      // Should still only have one fetch due to caching
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it("skips fetching when disabled", () => {
      const { result } = renderHook(() =>
        useTierAccess({ enabled: false })
      );

      expect(result.current.loading).toBe(false);
      expect(result.current.ready).toBe(false);
      expect(mockFetch).not.toHaveBeenCalled();
    });
  });
});
