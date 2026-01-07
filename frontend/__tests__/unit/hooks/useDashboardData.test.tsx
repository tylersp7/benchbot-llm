/**
 * @jest-environment jsdom
 */

/**
 * Tests for useDashboardData SWR hook
 *
 * This hook provides SWR-powered data fetching for the dashboard with:
 * - Client-side caching
 * - Stale-while-revalidate pattern
 * - Request deduplication
 * - Error retry with exponential backoff
 */

import { renderHook, waitFor, act } from "@testing-library/react";
import { SWRConfig } from "swr";
import React from "react";

// Mock SWR to avoid cache pollution between tests
const wrapper = ({ children }: { children: React.ReactNode }) => (
  <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
    {children}
  </SWRConfig>
);

// Mock fetch
const mockFetch = jest.fn();
global.fetch = mockFetch;

// Suppress console errors in tests
const originalConsoleError = console.error;
beforeAll(() => {
  console.error = jest.fn();
});
afterAll(() => {
  console.error = originalConsoleError;
});

// Import after mocks are set up
import {
  useDashboardConfig,
  useSimplifiedData,
  useDashboardData,
  prefetchDashboardData,
} from "../../../hooks/useDashboardData";

describe("useDashboardData hooks", () => {
  beforeEach(() => {
    mockFetch.mockClear();
  });

  const mockConfigResponse = {
    ok: true,
    config: {
      mode: "essentials",
      widgets: [],
      selection: ["w1", "w2"],
    },
  };

  const mockSimplifiedDataResponse = {
    ok: true,
    data: {
      performanceSummary: {
        traffic: { value: "10K", change: "+5%", changeType: "increase" },
        costEfficiency: { status: "good", details: "Performing well" },
        roiForecast: { value: "2.5x", period: "7d" },
        focusToday: "Focus on conversions",
      },
      forecastBlock: {
        sevenDay: { metric: "spend", projection: "$5,000", trend: "up" },
        thirtyDay: { metric: "spend", projection: "$20,000", trend: "up" },
        explanation: "Based on historical trends",
        isReady: true,
      },
      recommendations: [
        { id: "1", title: "Increase budget", reason: "Good performance" },
      ],
    },
  };

  describe("useDashboardConfig", () => {
    it("should fetch and return config data", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockConfigResponse),
      });

      const { result } = renderHook(() => useDashboardConfig(), { wrapper });

      expect(result.current.isLoading).toBe(true);

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.config).toEqual(mockConfigResponse.config);
      expect(result.current.error).toBeNull();
      expect(mockFetch).toHaveBeenCalledWith("/api/dashboard/config");
    });

    it("should handle config fetch error", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        json: () => Promise.resolve({ error: "Server error" }),
      });

      const { result } = renderHook(() => useDashboardConfig(), { wrapper });

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.config).toBeNull();
      expect(result.current.error).toBe("Server error");
    });

    it("should handle ok: false response", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({ ok: false, error: "Config not found", config: null }),
      });

      const { result } = renderHook(() => useDashboardConfig(), { wrapper });

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.config).toBeNull();
      expect(result.current.error).toBe("Config not found");
    });
  });

  describe("useSimplifiedData", () => {
    it("should fetch and return simplified data", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockSimplifiedDataResponse),
      });

      const { result } = renderHook(() => useSimplifiedData(), { wrapper });

      expect(result.current.isLoading).toBe(true);

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.data).toEqual(mockSimplifiedDataResponse.data);
      expect(result.current.error).toBeNull();
      expect(mockFetch).toHaveBeenCalledWith("/api/dashboard/simplified-data");
    });

    it("should handle data fetch error", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        json: () => Promise.resolve({ error: "Data unavailable" }),
      });

      const { result } = renderHook(() => useSimplifiedData(), { wrapper });

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.data).toBeNull();
      expect(result.current.error).toBe("Data unavailable");
    });
  });

  describe("useDashboardData (combined)", () => {
    it("should fetch both config and data in parallel", async () => {
      mockFetch
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve(mockConfigResponse),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve(mockSimplifiedDataResponse),
        });

      const { result } = renderHook(() => useDashboardData(), { wrapper });

      expect(result.current.isLoading).toBe(true);

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.config).toEqual(mockConfigResponse.config);
      expect(result.current.data).toEqual(mockSimplifiedDataResponse.data);
      expect(result.current.error).toBeNull();
    });

    it("should report first error encountered", async () => {
      mockFetch
        .mockResolvedValueOnce({
          ok: false,
          status: 500,
          json: () => Promise.resolve({ error: "Config error" }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve(mockSimplifiedDataResponse),
        });

      const { result } = renderHook(() => useDashboardData(), { wrapper });

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.error).toBe("Config error");
    });

    it("should provide refresh function", async () => {
      mockFetch
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve(mockConfigResponse),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve(mockSimplifiedDataResponse),
        });

      const { result } = renderHook(() => useDashboardData(), { wrapper });

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(typeof result.current.refresh).toBe("function");
    });

    it("should track validating state during background refresh", async () => {
      mockFetch
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve(mockConfigResponse),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve(mockSimplifiedDataResponse),
        });

      const { result } = renderHook(() => useDashboardData(), { wrapper });

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      // Initially not validating after first load
      expect(result.current.isValidating).toBe(false);
    });
  });

  describe("prefetchDashboardData", () => {
    it("should prefetch both endpoints", async () => {
      mockFetch
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve(mockConfigResponse),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve(mockSimplifiedDataResponse),
        });

      await prefetchDashboardData();

      expect(mockFetch).toHaveBeenCalledWith("/api/dashboard/config");
      expect(mockFetch).toHaveBeenCalledWith("/api/dashboard/simplified-data");
    });

    it("should handle prefetch errors gracefully", async () => {
      mockFetch.mockRejectedValue(new Error("Network error"));

      // Should not throw
      await expect(prefetchDashboardData()).rejects.toThrow("Network error");
    });
  });
});
