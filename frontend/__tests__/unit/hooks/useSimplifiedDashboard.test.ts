/**
 * @jest-environment jsdom
 */

/**
 * Tests for useSimplifiedDashboard hook
 *
 * This hook manages dashboard data fetching including:
 * - Dashboard configuration loading
 * - Simplified dashboard data fetching
 * - LLM strategy extraction
 * - Error handling
 */

import { renderHook, act, waitFor } from "@testing-library/react";
import { useSimplifiedDashboard } from "../../../hooks/useSimplifiedDashboard";

// Mock fetch
const mockFetch = jest.fn();
global.fetch = mockFetch;

// Mock console.error to avoid noise in tests
const originalConsoleError = console.error;
beforeAll(() => {
  console.error = jest.fn();
});
afterAll(() => {
  console.error = originalConsoleError;
});

describe("useSimplifiedDashboard", () => {
  beforeEach(() => {
    mockFetch.mockClear();
  });

  const mockConfigResponse = {
    config: {
      mode: "essentials",
      widgets: [],
      selection: ["w1", "w2"],
      order: ["w2", "w1"],
      llmStrategy: {
        uiTone: "balanced" as const,
        nextSteps: ["Step 1", "Step 2"],
        recommendedDataSources: ["google_ads", "meta_ads"],
      },
    },
  };

  const mockSimplifiedDataResponse = {
    data: {
      performanceSummary: {
        spend: 1000,
        impressions: 50000,
        clicks: 2500,
        conversions: 100,
      },
      forecastBlock: {
        isReady: true,
        conversions: { p50: 120 },
      },
      recommendations: [
        { id: 1, title: "Recommendation 1" },
        { id: 2, title: "Recommendation 2" },
      ],
    },
  };

  describe("initialization and data fetching", () => {
    it("should start in loading state", () => {
      mockFetch.mockImplementation(() => new Promise(() => {})); // Never resolves

      const { result } = renderHook(() => useSimplifiedDashboard());

      expect(result.current.isLoading).toBe(true);
      expect(result.current.dashboardConfig).toBeNull();
      expect(result.current.simplifiedData).toBeNull();
    });

    it("should fetch dashboard config on mount", async () => {
      mockFetch
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve(mockConfigResponse),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve(mockSimplifiedDataResponse),
        });

      const { result } = renderHook(() => useSimplifiedDashboard());

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(mockFetch).toHaveBeenCalledWith("/api/dashboard/config");
      expect(result.current.dashboardConfig).toBeDefined();
    });

    it("should fetch simplified data when mode is essentials", async () => {
      mockFetch
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve(mockConfigResponse),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve(mockSimplifiedDataResponse),
        });

      const { result } = renderHook(() => useSimplifiedDashboard());

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(mockFetch).toHaveBeenCalledWith("/api/dashboard/simplified-data");
      expect(result.current.simplifiedData).toEqual(
        mockSimplifiedDataResponse.data
      );
    });

    it("should extract LLM strategy from config", async () => {
      mockFetch
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve(mockConfigResponse),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve(mockSimplifiedDataResponse),
        });

      const { result } = renderHook(() => useSimplifiedDashboard());

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.llmStrategy).toEqual({
        uiTone: "balanced",
        nextSteps: ["Step 1", "Step 2"],
        recommendedDataSources: ["google_ads", "meta_ads"],
      });
    });
  });

  describe("error handling", () => {
    it("should handle config fetch error", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
      });

      const { result } = renderHook(() => useSimplifiedDashboard());

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.error).toBe(
        "Failed to fetch dashboard configuration"
      );
    });

    it("should handle simplified data fetch error", async () => {
      mockFetch
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve(mockConfigResponse),
        })
        .mockResolvedValueOnce({
          ok: false,
          status: 500,
        });

      const { result } = renderHook(() => useSimplifiedDashboard());

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.error).toBe(
        "Failed to fetch simplified dashboard data"
      );
    });

    it("should handle network error", async () => {
      mockFetch.mockRejectedValueOnce(new Error("Network error"));

      const { result } = renderHook(() => useSimplifiedDashboard());

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.error).toBe("Network error");
    });

    it("should clear error on clearError call", async () => {
      mockFetch.mockRejectedValueOnce(new Error("Some error"));

      const { result } = renderHook(() => useSimplifiedDashboard());

      await waitFor(() => {
        expect(result.current.error).toBe("Some error");
      });

      act(() => {
        result.current.clearError();
      });

      expect(result.current.error).toBeNull();
    });
  });

  describe("onConfigLoaded callback", () => {
    it("should call onConfigLoaded with config", async () => {
      const onConfigLoaded = jest.fn();

      mockFetch
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve(mockConfigResponse),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve(mockSimplifiedDataResponse),
        });

      renderHook(() => useSimplifiedDashboard(onConfigLoaded));

      await waitFor(() => {
        expect(onConfigLoaded).toHaveBeenCalledWith(mockConfigResponse.config);
      });
    });
  });

  describe("fetchWidgetData", () => {
    it("should refetch simplified data for a widget", async () => {
      mockFetch
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve(mockConfigResponse),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve(mockSimplifiedDataResponse),
        });

      const { result } = renderHook(() => useSimplifiedDashboard());

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      // Reset mock for widget refresh
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            data: {
              ...mockSimplifiedDataResponse.data,
              performanceSummary: { spend: 2000 },
            },
          }),
      });

      await act(async () => {
        await result.current.fetchWidgetData("ad_performance_overview");
      });

      expect(result.current.simplifiedData?.performanceSummary).toEqual({
        spend: 2000,
      });
    });

    it("should throw on widget fetch error", async () => {
      mockFetch
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve(mockConfigResponse),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve(mockSimplifiedDataResponse),
        });

      const { result } = renderHook(() => useSimplifiedDashboard());

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
      });

      await expect(
        result.current.fetchWidgetData("ad_performance_overview")
      ).rejects.toThrow();
    });
  });

  describe("fetchDashboardData manual refresh", () => {
    it("should allow manual data refresh", async () => {
      mockFetch
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve(mockConfigResponse),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve(mockSimplifiedDataResponse),
        });

      const { result } = renderHook(() => useSimplifiedDashboard());

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      // Setup for refresh
      mockFetch
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve(mockConfigResponse),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              data: {
                ...mockSimplifiedDataResponse.data,
                performanceSummary: { spend: 3000 },
              },
            }),
        });

      await act(async () => {
        await result.current.fetchDashboardData();
      });

      expect(result.current.simplifiedData?.performanceSummary).toEqual({
        spend: 3000,
      });
    });
  });
});
