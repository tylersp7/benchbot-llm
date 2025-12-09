import { withPgClient } from "./db";

export type NormalizedCoverage = {
  channels: string[];
  metrics: string[];
};

/**
 * Fetch normalized metric coverage for an org. Used to drive widget visibility
 * and UX hints without requiring a full sync first.
 */
export const getNormalizedCoverage = async (
  orgId: string,
  lookbackDays = 90
): Promise<NormalizedCoverage> => {
  const result = await withPgClient(client =>
    client.query<{ channel: string; metric_type: string }>(
      `SELECT channel, metric_type
         FROM normalized_metrics_unified
        WHERE org_id = $1
          AND date >= (current_date - ($2::int) * interval '1 day')`,
      [orgId, lookbackDays]
    )
  );

  const channels = Array.from(new Set(result.rows.map(row => row.channel)));
  const metrics = Array.from(new Set(result.rows.map(row => row.metric_type)));

  return { channels, metrics };
};
