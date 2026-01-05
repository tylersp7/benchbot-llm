// TEMP FIX: Disabled server-only causing Vercel runtime errors
// import 'server-only';
import { addDays, differenceInCalendarDays } from "date-fns";
import type { PoolClient } from "pg";
import { withPgClient } from "@/lib/server/db";

type ForecastMetric = "spend" | "leads" | "conversions";

const metricColumn: Record<ForecastMetric, string> = {
  spend: "spend",
  leads: "leads",
  conversions: "conversions",
};

/**
 * Query actual metric values using the unified fallback pattern.
 * Prefers normalized_metrics_unified, falls back to facts_daily.
 * See docs/DATABASE_ARCHITECTURE.md for details.
 */
const queryActualMetrics = async (
  client: PoolClient,
  orgId: string,
  metric: ForecastMetric,
  targetStart: Date,
  targetEnd: Date
): Promise<Map<string, number>> => {
  const formatISODateLocal = (value: Date): string =>
    value.toISOString().slice(0, 10);
  const actualMap = new Map<string, number>();

  // Try normalized_metrics_unified first (preferred for OAuth-connected sources)
  const normalized = await client.query<{
    date: Date;
    value: string | null;
  }>(
    `
      SELECT date, SUM(metric_value)::numeric AS value
      FROM normalized_metrics_unified
      WHERE org_id = $1
        AND metric_type = $2
        AND date BETWEEN $3 AND $4
      GROUP BY date
    `,
    [orgId, metric, targetStart, targetEnd]
  );

  if (normalized.rowCount && normalized.rowCount > 0) {
    for (const row of normalized.rows) {
      const dayKey = formatISODateLocal(new Date(row.date));
      actualMap.set(dayKey, Number(row.value ?? 0));
    }
    return actualMap;
  }

  // Fallback to facts_daily for backwards compatibility (CSV uploads)
  const legacy = await client.query<{
    day: Date;
    value: string | null;
  }>(
    `
      SELECT day, SUM(${metricColumn[metric]})::numeric AS value
      FROM facts_daily
      WHERE org_id = $1
        AND day BETWEEN $2 AND $3
      GROUP BY day
    `,
    [orgId, targetStart, targetEnd]
  );

  for (const row of legacy.rows) {
    const dayKey = formatISODateLocal(new Date(row.day));
    actualMap.set(dayKey, Number(row.value ?? 0));
  }

  return actualMap;
};

interface AccuracyJobResult {
  processed: number;
  completed: number;
  skipped: number;
}

const toDate = (value: string | Date): Date =>
  typeof value === "string" ? new Date(value) : value;

const formatISODate = (value: Date): string => value.toISOString().slice(0, 10);

const pinballLoss = (
  actual: number,
  forecast: number,
  quantile: number
): number => {
  const diff = actual - forecast;
  return (quantile - (diff < 0 ? 1 : 0)) * diff;
};

const LOG9 = Math.log(9);

const calculateCrps = (
  actual: number,
  p10: number,
  p50: number,
  p90: number
): number => {
  if (
    !Number.isFinite(actual) ||
    !Number.isFinite(p10) ||
    !Number.isFinite(p50) ||
    !Number.isFinite(p90)
  ) {
    return 0;
  }

  const sorted = [p10, p50, p90]
    .map(value => (Number.isFinite(value) ? value : 0))
    .sort((a, b) => a - b);
  const [q10Raw, q50Raw, q90Raw] = sorted;
  let q10 = q10Raw ?? p10;
  let q50 = q50Raw ?? p50;
  let q90 = q90Raw ?? p90;

  if (q90 - q10 < 1e-6) {
    q10 = q50 = q90 = (q10 + q90) / 2;
  }

  let scale = Math.abs(q90 - q10) / (2 * LOG9);
  if (!Number.isFinite(scale) || scale < 1e-6) {
    scale = Math.max(1, Math.abs(q50)) * 0.05;
  }

  let location = (q90 + q10) / 2;
  location = Number.isFinite(q50) ? (location + q50) / 2 : location;

  const cdf = (x: number): number => {
    const exponent = -(x - location) / scale;
    if (exponent > 35) {
      return 0;
    }
    if (exponent < -35) {
      return 1;
    }
    return 1 / (1 + Math.exp(exponent));
  };

  const min = Math.min(actual, q10, q50, q90) - Math.abs(scale) * 10;
  const max = Math.max(actual, q10, q50, q90) + Math.abs(scale) * 10;
  const steps = 400;
  const dx = (max - min) / steps;

  let sum = 0;
  for (let i = 0; i <= steps; i += 1) {
    const x = min + i * dx;
    const F = cdf(x);
    const H = x >= actual ? 1 : 0;
    const integrand = (F - H) * (F - H);
    const weight = i === 0 || i === steps ? 0.5 : 1;
    sum += integrand * weight;
  }

  return sum * dx;
};

export const processForecastAccuracy = async (): Promise<AccuracyJobResult> => {
  return withPgClient(async client => {
    await client.query("BEGIN");
    try {
      const samples = await client.query<{
        id: string;
        org_id: string;
        run_id: string;
        metric: ForecastMetric;
        target_start: Date;
        target_end: Date;
      }>(
        `
          SELECT id, org_id, run_id, metric, target_start, target_end
          FROM forecast_accuracy_samples
          WHERE status IN ('pending', 'partial')
            AND target_end <= CURRENT_DATE
          FOR UPDATE SKIP LOCKED
        `
      );

      if (samples.rows.length === 0) {
        await client.query("COMMIT");
        return { processed: 0, completed: 0, skipped: 0 };
      }

      let completed = 0;
      let skipped = 0;

      for (const sample of samples.rows) {
        const targetStart = toDate(sample.target_start);
        const targetEnd = toDate(sample.target_end);
        const horizon = differenceInCalendarDays(targetEnd, targetStart) + 1;

        const forecastPoints = await client.query<{
          day: Date;
          p10: string | null;
          p50: string | null;
          p90: string | null;
        }>(
          `
            SELECT day, p10, p50, p90
            FROM forecast_series_points
            WHERE run_id = $1
            ORDER BY day ASC
          `,
          [sample.run_id]
        );

        if (forecastPoints.rows.length === 0) {
          skipped += 1;
          continue;
        }

        // Use unified fallback pattern (normalized_metrics_unified -> facts_daily)
        const actualMap = await queryActualMetrics(
          client,
          sample.org_id,
          sample.metric,
          targetStart,
          targetEnd
        );

        let mapeSum = 0;
        let smapeSum = 0;
        let pinballP10Sum = 0;
        let pinballP50Sum = 0;
        let pinballP90Sum = 0;
        let coverageCount = 0;
        let actualDays = 0;
        let crpsSum = 0;
        let crpsCount = 0;
        let actualTotal = 0;
        let totalP10 = 0;
        let totalP50 = 0;
        let totalP90 = 0;

        const forecastMap = new Map<
          string,
          (typeof forecastPoints.rows)[number]
        >();
        for (const point of forecastPoints.rows) {
          forecastMap.set(formatISODate(new Date(point.day)), point);
        }

        for (let offset = 0; offset < horizon; offset += 1) {
          const day = addDays(targetStart, offset);
          const dayKey = formatISODate(day);
          const actual = actualMap.get(dayKey) ?? 0;
          const forecast = forecastMap.get(dayKey);

          if (!forecast) {
            continue;
          }

          const rawP50 = forecast.p50;
          const p50 = Number(rawP50 ?? 0);
          const p10 = Number(forecast.p10 ?? rawP50 ?? p50);
          const p90 = Number(forecast.p90 ?? rawP50 ?? p50);

          actualTotal += actual;
          totalP10 += p10;
          totalP50 += p50;
          totalP90 += p90;

          if (actual > 0) {
            const error = Math.abs(actual - p50) / actual;
            mapeSum += error;
            actualDays += 1;
          }

          const denominator = Math.abs(actual) + Math.abs(p50);
          if (denominator > 0) {
            const smape = (200 * Math.abs(actual - p50)) / denominator;
            smapeSum += smape;
          }

          pinballP10Sum += pinballLoss(actual, p10, 0.1);
          pinballP50Sum += pinballLoss(actual, p50, 0.5);
          pinballP90Sum += pinballLoss(actual, p90, 0.9);

          if (actual >= Math.min(p10, p90) && actual <= Math.max(p10, p90)) {
            coverageCount += 1;
          }

          const dailyCrps = calculateCrps(actual, p10, p50, p90);
          if (Number.isFinite(dailyCrps)) {
            crpsSum += dailyCrps;
            crpsCount += 1;
          }
        }

        const mape = actualDays > 0 ? mapeSum / actualDays : null;
        const smape = horizon > 0 ? smapeSum / horizon : null;
        const pinballP10 = horizon > 0 ? pinballP10Sum / horizon : null;
        const pinballP50 = horizon > 0 ? pinballP50Sum / horizon : null;
        const pinballP90 = horizon > 0 ? pinballP90Sum / horizon : null;
        const coverage = horizon > 0 ? coverageCount / horizon : null;
        const crps = crpsCount > 0 ? crpsSum / crpsCount : null;

        await client.query(
          `
            UPDATE forecast_accuracy_samples
            SET status = 'complete',
                mape = $2,
                smape = $3,
                pinball_p10 = $4,
                pinball_p50 = $5,
                pinball_p90 = $6,
                interval_coverage = $7,
                actual_days = $8,
                crps = $9,
                actual_total = $10,
                forecast_total_p10 = $11,
                forecast_total_p50 = $12,
                forecast_total_p90 = $13,
                computed_at = now()
            WHERE id = $1
          `,
          [
            sample.id,
            mape,
            smape,
            pinballP10,
            pinballP50,
            pinballP90,
            coverage,
            actualDays,
            crps,
            actualTotal,
            totalP10,
            totalP50,
            totalP90,
          ]
        );

        completed += 1;
      }

      await client.query("COMMIT");
      return {
        processed: samples.rows.length,
        completed,
        skipped,
      };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  });
};
