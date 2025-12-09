// TEMP FIX: Disabled server-only causing Vercel runtime errors
// import 'server-only';
import { addDays, differenceInCalendarDays } from "date-fns";
import type { PoolClient } from "pg";
import { ensureOrgAndUser } from "@/lib/server/identity";

export interface ForecastWindow {
  orgId: string;
  userId: string;
  periodStart: Date;
  periodEnd: Date;
  client: PoolClient;
}

interface MetricConfig {
  key: MetricKey;
  column: string;
  requiresRatio?: boolean;
  numerator?: string;
  denominator?: string;
}

type MetricKey = "spend" | "leads" | "conversions";

const METRICS: MetricConfig[] = [
  { key: "spend", column: "spend" },
  { key: "leads", column: "leads" },
  { key: "conversions", column: "conversions" },
];

interface ForecastPoint {
  day: Date;
  p10: number;
  p50: number;
  p90: number;
}

const horizonDays = 7;
const lookbackDays = 180;

const average = (values: number[]): number =>
  values.length === 0
    ? 0
    : values.reduce((sum, value) => sum + value, 0) / values.length;

const clamp = (value: number): number => (Number.isFinite(value) ? value : 0);

const deriveForecastPoints = (values: number[], base: Date): ForecastPoint[] => {
  const mean = average(values);
  const safeMean = clamp(mean);
  const targets: ForecastPoint[] = [];
  for (let i = 0; i < horizonDays; i += 1) {
    targets.push({
      day: addDays(base, i),
      p10: Math.max(0, safeMean * 0.9),
      p50: Math.max(0, safeMean),
      p90: Math.max(0, safeMean * 1.1),
    });
  }
  return targets;
};

const queryMetricSeries = async (
  client: PoolClient,
  orgId: string,
  metric: MetricConfig,
  start: Date,
  end: Date
): Promise<number[]> => {
  // Prefer normalized metrics so forecasts become channel-aware and work beyond ads-only pipelines.
  const normalized = await client.query<{ value: string | null }>(
    `
      SELECT SUM(metric_value)::numeric AS value
        FROM normalized_metrics_unified
       WHERE org_id = $1
         AND metric_type = $2
         AND date BETWEEN $3 AND $4
       GROUP BY date
       ORDER BY date ASC
    `,
    [orgId, metric.key, start, end]
  );

  if (normalized.rowCount && normalized.rowCount > 0) {
    return normalized.rows.map(row => Number(row.value ?? 0));
  }

  // Fallback to legacy facts_daily for backwards compatibility
  const result = await client.query<{
    value: string | null;
  }>(
    `
      SELECT SUM(${metric.column})::numeric AS value
      FROM facts_daily
      WHERE org_id = $1
        AND day BETWEEN $2 AND $3
      GROUP BY day
      ORDER BY day ASC
    `,
    [orgId, start, end]
  );

  return result.rows.map(row => Number(row.value ?? 0));
};

export interface ForecastRunRecord {
  runId: string;
  metric: MetricKey;
}

export const buildForecastRunsForWindow = async ({
  orgId,
  userId,
  periodStart,
  periodEnd,
  client,
}: ForecastWindow): Promise<ForecastRunRecord[]> => {
  await ensureOrgAndUser(client, orgId, userId);

  const lookbackStart = addDays(periodStart, -lookbackDays);
  const lookbackEnd = periodEnd;
  const targetStart = addDays(periodEnd, 1);
  const targetEnd = addDays(targetStart, horizonDays - 1);
  const horizon = differenceInCalendarDays(targetEnd, targetStart) + 1;

  const issuedAt = new Date();
  const runRecords: ForecastRunRecord[] = [];

  for (const metric of METRICS) {
    const series = await queryMetricSeries(
      client,
      orgId,
      metric,
      lookbackStart,
      lookbackEnd
    );

    const points = deriveForecastPoints(series, targetStart);
    const runInsert = await client.query<{
      id: string;
    }>(
      `
        INSERT INTO forecast_runs (
          id,
          org_id,
          metric,
          horizon_days,
          issued_at,
          target_start,
          target_end,
          lookback_start,
          lookback_end,
          model_version,
          params,
          created_by
        )
        VALUES (
          gen_random_uuid(),
          $1,
          $2,
          $3,
          $4,
          $5,
          $6,
          $7,
          $8,
          $9,
          $10::jsonb,
          $11
        )
        RETURNING id
      `,
      [
        orgId,
        metric.key,
        horizon,
        issuedAt,
        targetStart,
        targetEnd,
        lookbackStart,
        lookbackEnd,
        "v1-simple-average",
        JSON.stringify({
          strategy: "moving_average",
          lookbackDays,
          horizonDays,
        }),
        userId,
      ]
    );

    const runId = runInsert.rows[0]?.id;
    if (!runId) continue;

    if (points.length > 0) {
      const valueClauses: string[] = [];
      const params: unknown[] = [];
      points.forEach((point, index) => {
        valueClauses.push(
          `($${index * 5 + 1}, $${index * 5 + 2}, $${index * 5 + 3}, $${index * 5 + 4}, $${index * 5 + 5})`
        );
        params.push(
          runId,
          point.day,
          point.p10,
          point.p50,
          point.p90
        );
      });

      await client.query(
        `
          INSERT INTO forecast_series_points (run_id, day, p10, p50, p90)
          VALUES ${valueClauses.join(",")}
          ON CONFLICT (run_id, day) DO UPDATE SET
            p10 = EXCLUDED.p10,
            p50 = EXCLUDED.p50,
            p90 = EXCLUDED.p90
        `,
        params
      );
    }

    await client.query(
      `
        INSERT INTO forecast_accuracy_samples (
          org_id,
          run_id,
          metric,
          horizon_days,
          issued_at,
          target_start,
          target_end,
          status
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending')
        ON CONFLICT (org_id, run_id) DO NOTHING
      `,
      [orgId, runId, metric.key, horizon, issuedAt, targetStart, targetEnd]
    );

    runRecords.push({
      runId,
      metric: metric.key,
    });
  }

  return runRecords;
};
