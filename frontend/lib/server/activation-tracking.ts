/**
 * Activation Tracking
 *
 * Records activation milestones to measure time-to-first-insight.
 * Uses the record_activation_milestone() database function.
 */

import { withPgClient } from "@/lib/server/db";

export type ActivationMilestone = "connection" | "sync" | "recommendation_viewed";

/**
 * Record an activation milestone for an org.
 * Safe to call multiple times - only the first occurrence is recorded.
 *
 * @param orgId - The organization ID
 * @param milestone - The milestone type
 */
export async function recordActivationMilestone(
  orgId: string,
  milestone: ActivationMilestone
): Promise<void> {
  try {
    await withPgClient(async client => {
      await client.query(
        `SELECT record_activation_milestone($1, $2)`,
        [orgId, milestone]
      );
    });
  } catch (error) {
    // Log but don't throw - activation tracking should never block the main flow
    console.warn(
      `[Activation] Failed to record milestone '${milestone}' for org ${orgId}:`,
      error
    );
  }
}

/**
 * Get activation metrics for an org.
 */
export async function getActivationMetrics(orgId: string): Promise<{
  firstConnectionAt: Date | null;
  firstSyncAt: Date | null;
  firstRecommendationViewedAt: Date | null;
  timeToFirstConnectionSeconds: number | null;
  timeToFirstSyncSeconds: number | null;
  timeToFirstInsightSeconds: number | null;
} | null> {
  return withPgClient(async client => {
    const result = await client.query<{
      first_connection_at: Date | null;
      first_sync_at: Date | null;
      first_recommendation_viewed_at: Date | null;
      time_to_first_connection_seconds: number | null;
      time_to_first_sync_seconds: number | null;
      time_to_first_insight_seconds: number | null;
    }>(
      `SELECT first_connection_at, first_sync_at, first_recommendation_viewed_at,
              time_to_first_connection_seconds, time_to_first_sync_seconds,
              time_to_first_insight_seconds
       FROM activation_metrics
       WHERE org_id = $1`,
      [orgId]
    );

    if (result.rows.length === 0) {
      return null;
    }

    const row = result.rows[0];
    return {
      firstConnectionAt: row.first_connection_at,
      firstSyncAt: row.first_sync_at,
      firstRecommendationViewedAt: row.first_recommendation_viewed_at,
      timeToFirstConnectionSeconds: row.time_to_first_connection_seconds,
      timeToFirstSyncSeconds: row.time_to_first_sync_seconds,
      timeToFirstInsightSeconds: row.time_to_first_insight_seconds,
    };
  });
}
