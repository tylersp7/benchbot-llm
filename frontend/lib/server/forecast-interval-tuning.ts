// TEMP FIX: Disabled server-only causing Vercel runtime errors
// import 'server-only';
import { withPgClient } from "./db";

export interface IntervalTuning {
  metric: string;
  horizonDays: number;
  crps: number | null;
  intervalScale: number;
  computedAt: string;
}

export async function fetchIntervalTuning(
  orgId: string
): Promise<IntervalTuning[]> {
  if (!orgId) {
    return [];
  }

  const rows = await withPgClient(async client => {
    const result = await client.query<{
      metric: string;
      horizon_days: number;
      crps: number | null;
      interval_scale: number;
      computed_at: Date;
    }>(
      `SELECT metric, horizon_days, crps, interval_scale, computed_at
       FROM forecast_interval_tuning
       WHERE org_id = $1`,
      [orgId]
    );

    return result.rows.map(row => ({
      metric: row.metric,
      horizonDays: row.horizon_days,
      crps: row.crps,
      intervalScale: Number(row.interval_scale ?? 1),
      computedAt: row.computed_at.toISOString(),
    }));
  });

  return rows;
}

export interface IntervalTuningUpsert {
  orgId: string;
  metric: string;
  horizonDays: number;
  crps: number | null;
  intervalScale: number;
}

export async function upsertIntervalTuning(
  rows: IntervalTuningUpsert[]
): Promise<number> {
  if (rows.length === 0) {
    return 0;
  }

  const now = new Date().toISOString();
  let affected = 0;

  await withPgClient(async client => {
    for (const row of rows) {
      const result = await client.query(
        `INSERT INTO forecast_interval_tuning (org_id, metric, horizon_days, crps, interval_scale, computed_at)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (org_id, metric, horizon_days)
         DO UPDATE SET
           crps = EXCLUDED.crps,
           interval_scale = EXCLUDED.interval_scale,
           computed_at = EXCLUDED.computed_at`,
        [
          row.orgId,
          row.metric,
          row.horizonDays,
          row.crps,
          row.intervalScale,
          now,
        ]
      );

      affected += result.rowCount ?? 0;
    }
  });

  return affected;
}
