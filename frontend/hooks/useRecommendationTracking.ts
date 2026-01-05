/**
 * useRecommendationTracking Hook
 *
 * Records user interactions with recommendations to the database
 * to enable the D3 data feedback loop:
 * 1. Click-through rate tracking
 * 2. Action rate measurement
 * 3. Outcome-based effectiveness scoring
 *
 * This data feeds back into recommendation ranking to surface
 * the most historically effective recommendations.
 *
 * @module hooks/useRecommendationTracking
 */

import { useCallback, useRef, useEffect } from "react";
import type { SimplifiedRecommendation } from "../types/simplified-dashboard";

type InteractionType = "viewed" | "clicked" | "dismissed" | "acted_upon";

interface TrackingPayload {
  recommendationId: string;
  recommendationType: string;
  recommendationCategory?: string;
  platform?: string;
  interactionType: InteractionType;
  contextMetrics?: Record<string, unknown>;
  recommendationDetails?: Record<string, unknown>;
}

interface UseRecommendationTrackingOptions {
  /** Batch interactions and send periodically (default: true) */
  batchMode?: boolean;
  /** Batch flush interval in ms (default: 5000) */
  batchInterval?: number;
  /** Enable debug logging (default: false) */
  debug?: boolean;
}

/**
 * Hook for tracking recommendation interactions
 *
 * @example
 * ```tsx
 * const { trackView, trackClick, trackDismiss, trackAction } = useRecommendationTracking();
 *
 * // Track when recommendation is viewed
 * useEffect(() => {
 *   recommendations.forEach(rec => trackView(rec));
 * }, [recommendations]);
 *
 * // Track clicks
 * <button onClick={() => trackClick(rec)}>Take Action</button>
 * ```
 */
export function useRecommendationTracking(
  options: UseRecommendationTrackingOptions = {}
) {
  const { batchMode = true, batchInterval = 5000, debug = false } = options;

  // Batch queue for interactions
  const batchQueue = useRef<TrackingPayload[]>([]);
  // Track which recommendations have been viewed to avoid duplicates
  const viewedIds = useRef<Set<string>>(new Set());
  // Flush timer
  const flushTimer = useRef<NodeJS.Timeout | null>(null);

  /**
   * Send interactions to the API
   */
  const sendInteractions = useCallback(
    async (interactions: TrackingPayload[]) => {
      if (interactions.length === 0) return;

      if (debug) {
        console.log(
          "[useRecommendationTracking] Sending interactions:",
          interactions
        );
      }

      try {
        const response = await fetch("/api/recommendations/interactions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            interactions.length === 1 ? interactions[0] : { interactions }
          ),
        });

        if (!response.ok) {
          const error = await response.json().catch(() => ({}));
          console.error("[useRecommendationTracking] Failed to send:", error);
        } else if (debug) {
          console.log(
            "[useRecommendationTracking] Successfully sent",
            interactions.length,
            "interactions"
          );
        }
      } catch (error) {
        console.error("[useRecommendationTracking] Network error:", error);
      }
    },
    [debug]
  );

  /**
   * Flush the batch queue
   */
  const flushBatch = useCallback(() => {
    if (batchQueue.current.length > 0) {
      const toSend = [...batchQueue.current];
      batchQueue.current = [];
      sendInteractions(toSend);
    }
  }, [sendInteractions]);

  /**
   * Queue an interaction (or send immediately if not batching)
   */
  const queueInteraction = useCallback(
    (payload: TrackingPayload) => {
      if (batchMode) {
        batchQueue.current.push(payload);

        // Set up flush timer if not already running
        if (!flushTimer.current) {
          flushTimer.current = setTimeout(() => {
            flushBatch();
            flushTimer.current = null;
          }, batchInterval);
        }
      } else {
        sendInteractions([payload]);
      }
    },
    [batchMode, batchInterval, flushBatch, sendInteractions]
  );

  /**
   * Convert a SimplifiedRecommendation to a tracking payload
   */
  const buildPayload = useCallback(
    (
      rec: SimplifiedRecommendation,
      interactionType: InteractionType
    ): TrackingPayload => {
      return {
        recommendationId: String(rec.id),
        recommendationType: rec.category ?? "general",
        recommendationCategory: rec.category,
        platform: rec.platform,
        interactionType,
        contextMetrics: {
          priority: rec.priority,
          urgency: rec.urgency,
          impactScore: rec.impactScore,
          confidenceScore: rec.confidenceScore,
        },
        recommendationDetails: {
          title: rec.title,
          estimatedImpact: rec.estimatedImpact,
          locked: rec.locked,
        },
      };
    },
    []
  );

  /**
   * Track when a recommendation is viewed
   * Deduplicates by recommendation ID within the session
   */
  const trackView = useCallback(
    (rec: SimplifiedRecommendation) => {
      const id = String(rec.id);
      if (viewedIds.current.has(id)) return;

      viewedIds.current.add(id);
      queueInteraction(buildPayload(rec, "viewed"));
    },
    [queueInteraction, buildPayload]
  );

  /**
   * Track when a recommendation is clicked
   */
  const trackClick = useCallback(
    (rec: SimplifiedRecommendation) => {
      queueInteraction(buildPayload(rec, "clicked"));
    },
    [queueInteraction, buildPayload]
  );

  /**
   * Track when a recommendation is dismissed
   */
  const trackDismiss = useCallback(
    (rec: SimplifiedRecommendation) => {
      queueInteraction(buildPayload(rec, "dismissed"));
    },
    [queueInteraction, buildPayload]
  );

  /**
   * Track when a user acts on a recommendation
   * This is the strongest signal for recommendation effectiveness
   */
  const trackAction = useCallback(
    (rec: SimplifiedRecommendation) => {
      queueInteraction(buildPayload(rec, "acted_upon"));
    },
    [queueInteraction, buildPayload]
  );

  /**
   * Track multiple recommendations as viewed (batch)
   */
  const trackViewBatch = useCallback(
    (recs: SimplifiedRecommendation[]) => {
      recs.forEach(rec => trackView(rec));
    },
    [trackView]
  );

  // Flush on unmount
  useEffect(() => {
    return () => {
      if (flushTimer.current) {
        clearTimeout(flushTimer.current);
      }
      // Flush any remaining interactions
      if (batchQueue.current.length > 0) {
        const toSend = [...batchQueue.current];
        batchQueue.current = [];
        // Use sendBeacon for reliability on unmount
        if (navigator.sendBeacon) {
          const body = JSON.stringify(
            toSend.length === 1 ? toSend[0] : { interactions: toSend }
          );
          navigator.sendBeacon("/api/recommendations/interactions", body);
        } else {
          sendInteractions(toSend);
        }
      }
    };
  }, [sendInteractions]);

  return {
    trackView,
    trackClick,
    trackDismiss,
    trackAction,
    trackViewBatch,
    flushBatch,
  };
}

export default useRecommendationTracking;
