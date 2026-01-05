/**
 * useRecommendationTracking Hook Tests
 *
 * Tests the D3 data feedback loop hook that records user
 * interactions with recommendations to the database.
 */

import { renderHook, act, waitFor } from "@testing-library/react";
import { useRecommendationTracking } from "../../../hooks/useRecommendationTracking";
import type { SimplifiedRecommendation } from "../../../types/simplified-dashboard";

// Mock fetch
const mockFetch = jest.fn();
global.fetch = mockFetch;

// Mock navigator.sendBeacon
const mockSendBeacon = jest.fn();
Object.defineProperty(navigator, "sendBeacon", {
  value: mockSendBeacon,
  writable: true,
});

describe("useRecommendationTracking", () => {
  const mockRecommendation: SimplifiedRecommendation = {
    id: 1,
    title: "Increase Meta budget",
    reason: "Your Meta campaigns are performing well",
    category: "budget",
    platform: "meta",
    priority: 1,
    urgency: "high",
    impactScore: 4,
    confidenceScore: 3,
    estimatedImpact: "High",
  };

  const mockRecommendation2: SimplifiedRecommendation = {
    id: 2,
    title: "Reduce Google spend",
    reason: "Google CPL is too high",
    category: "bidding",
    platform: "google",
    priority: 2,
    urgency: "medium",
    impactScore: 3,
    confidenceScore: 4,
    estimatedImpact: "Medium",
  };

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ ok: true }),
    });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe("trackView", () => {
    it("records view interaction", async () => {
      const { result } = renderHook(() =>
        useRecommendationTracking({ batchMode: false })
      );

      await act(async () => {
        result.current.trackView(mockRecommendation);
      });

      expect(mockFetch).toHaveBeenCalledWith(
        "/api/recommendations/interactions",
        expect.objectContaining({
          method: "POST",
          headers: { "Content-Type": "application/json" },
        })
      );

      const body = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(body.recommendationId).toBe("1");
      expect(body.interactionType).toBe("viewed");
      expect(body.recommendationType).toBe("budget");
    });

    it("deduplicates view events for same recommendation", async () => {
      const { result } = renderHook(() =>
        useRecommendationTracking({ batchMode: false })
      );

      await act(async () => {
        result.current.trackView(mockRecommendation);
        result.current.trackView(mockRecommendation);
        result.current.trackView(mockRecommendation);
      });

      // Should only call once despite 3 track calls
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it("tracks different recommendations separately", async () => {
      const { result } = renderHook(() =>
        useRecommendationTracking({ batchMode: false })
      );

      await act(async () => {
        result.current.trackView(mockRecommendation);
        result.current.trackView(mockRecommendation2);
      });

      expect(mockFetch).toHaveBeenCalledTimes(2);
    });
  });

  describe("trackClick", () => {
    it("records click interaction", async () => {
      const { result } = renderHook(() =>
        useRecommendationTracking({ batchMode: false })
      );

      await act(async () => {
        result.current.trackClick(mockRecommendation);
      });

      const body = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(body.interactionType).toBe("clicked");
    });

    it("does not deduplicate clicks", async () => {
      const { result } = renderHook(() =>
        useRecommendationTracking({ batchMode: false })
      );

      await act(async () => {
        result.current.trackClick(mockRecommendation);
        result.current.trackClick(mockRecommendation);
      });

      expect(mockFetch).toHaveBeenCalledTimes(2);
    });
  });

  describe("trackDismiss", () => {
    it("records dismiss interaction", async () => {
      const { result } = renderHook(() =>
        useRecommendationTracking({ batchMode: false })
      );

      await act(async () => {
        result.current.trackDismiss(mockRecommendation);
      });

      const body = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(body.interactionType).toBe("dismissed");
    });
  });

  describe("trackAction", () => {
    it("records acted_upon interaction", async () => {
      const { result } = renderHook(() =>
        useRecommendationTracking({ batchMode: false })
      );

      await act(async () => {
        result.current.trackAction(mockRecommendation);
      });

      const body = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(body.interactionType).toBe("acted_upon");
    });
  });

  describe("trackViewBatch", () => {
    it("records multiple recommendations as viewed", async () => {
      const { result } = renderHook(() =>
        useRecommendationTracking({ batchMode: false })
      );

      await act(async () => {
        result.current.trackViewBatch([
          mockRecommendation,
          mockRecommendation2,
        ]);
      });

      expect(mockFetch).toHaveBeenCalledTimes(2);
    });
  });

  describe("batch mode", () => {
    it("queues interactions and sends after interval", async () => {
      const { result } = renderHook(() =>
        useRecommendationTracking({ batchMode: true, batchInterval: 1000 })
      );

      await act(async () => {
        result.current.trackClick(mockRecommendation);
        result.current.trackAction(mockRecommendation2);
      });

      // Should not have called yet
      expect(mockFetch).not.toHaveBeenCalled();

      // Advance timer
      await act(async () => {
        jest.advanceTimersByTime(1000);
      });

      // Now should have called with batch
      expect(mockFetch).toHaveBeenCalledTimes(1);

      const body = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(body.interactions).toHaveLength(2);
      expect(body.interactions[0].interactionType).toBe("clicked");
      expect(body.interactions[1].interactionType).toBe("acted_upon");
    });

    it("flushBatch sends immediately", async () => {
      const { result } = renderHook(() =>
        useRecommendationTracking({ batchMode: true, batchInterval: 5000 })
      );

      await act(async () => {
        result.current.trackClick(mockRecommendation);
        result.current.flushBatch();
      });

      expect(mockFetch).toHaveBeenCalledTimes(1);
    });
  });

  describe("payload structure", () => {
    it("includes context metrics", async () => {
      const { result } = renderHook(() =>
        useRecommendationTracking({ batchMode: false })
      );

      await act(async () => {
        result.current.trackClick(mockRecommendation);
      });

      const body = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(body.contextMetrics).toEqual({
        priority: 1,
        urgency: "high",
        impactScore: 4,
        confidenceScore: 3,
      });
    });

    it("includes recommendation details", async () => {
      const { result } = renderHook(() =>
        useRecommendationTracking({ batchMode: false })
      );

      await act(async () => {
        result.current.trackClick(mockRecommendation);
      });

      const body = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(body.recommendationDetails).toEqual({
        title: "Increase Meta budget",
        estimatedImpact: "High",
        locked: undefined,
      });
    });

    it("includes platform when available", async () => {
      const { result } = renderHook(() =>
        useRecommendationTracking({ batchMode: false })
      );

      await act(async () => {
        result.current.trackClick(mockRecommendation);
      });

      const body = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(body.platform).toBe("meta");
    });
  });

  describe("error handling", () => {
    it("handles fetch errors gracefully", async () => {
      const consoleSpy = jest
        .spyOn(console, "error")
        .mockImplementation(() => {});
      mockFetch.mockRejectedValueOnce(new Error("Network error"));

      const { result } = renderHook(() =>
        useRecommendationTracking({ batchMode: false })
      );

      await act(async () => {
        result.current.trackClick(mockRecommendation);
      });

      expect(consoleSpy).toHaveBeenCalledWith(
        "[useRecommendationTracking] Network error:",
        expect.any(Error)
      );

      consoleSpy.mockRestore();
    });

    it("handles non-ok responses", async () => {
      const consoleSpy = jest
        .spyOn(console, "error")
        .mockImplementation(() => {});
      mockFetch.mockResolvedValueOnce({
        ok: false,
        json: () => Promise.resolve({ error: "Invalid request" }),
      });

      const { result } = renderHook(() =>
        useRecommendationTracking({ batchMode: false })
      );

      await act(async () => {
        result.current.trackClick(mockRecommendation);
      });

      expect(consoleSpy).toHaveBeenCalledWith(
        "[useRecommendationTracking] Failed to send:",
        { error: "Invalid request" }
      );

      consoleSpy.mockRestore();
    });
  });

  describe("unmount behavior", () => {
    it("flushes remaining interactions on unmount using sendBeacon", async () => {
      const { result, unmount } = renderHook(() =>
        useRecommendationTracking({ batchMode: true, batchInterval: 10000 })
      );

      await act(async () => {
        result.current.trackClick(mockRecommendation);
      });

      // Should not have sent yet
      expect(mockFetch).not.toHaveBeenCalled();
      expect(mockSendBeacon).not.toHaveBeenCalled();

      // Unmount
      unmount();

      // Should use sendBeacon for reliability
      expect(mockSendBeacon).toHaveBeenCalledWith(
        "/api/recommendations/interactions",
        expect.any(String)
      );

      const body = JSON.parse(mockSendBeacon.mock.calls[0][1]);
      expect(body.interactionType).toBe("clicked");
    });
  });
});
