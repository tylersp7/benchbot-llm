import { addDays, differenceInCalendarDays } from "date-fns";
import { withPgClient } from "../db/client";

type ForecastMetric = "spend" | "leads" | "conversions";

const metricColumn: Record<ForecastMetric, string> = {
  spend: "spend",
  leads: "leads",
  conversions: "conversions",
};

interface AccuracyJobResult {
  processed: number;
  completed: number;
  skipped: number;
}

const toDate = (value: string | Date): Date =>
  typeof value === "string" ? new Date(value) : value;

const pinballLoss = (actual: number, forecast: number, quantile: number): number => {
  const diff = actual - forecast;
  return (quantile - (diff < 0 ? 1 : 0)) * diff;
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

        const actuals = await client.query<{
          day: Date;
          value: string | null;
        }>(
          `
            SELECT day, SUM(${metricColumn[sample.metric]})::numeric AS value
            FROM facts_daily
            WHERE org_id = $1
              AND day BETWEEN $2 AND $3
            GROUP BY day
          `,
          [sample.org_id, targetStart, targetEnd]
        );

        const actualMap = new Map<string, number>();
        for (const row of actuals.rows) {
          actualMap.set(new Date(row.day).toISOString().split("T")[0], Number(row.value ?? 0));
        }

        let mapeSum = 0;
        let smapeSum = 0;
        let pinballP10Sum = 0;
        let pinballP50Sum = 0;
        let pinballP90Sum = 0;
        let coverageCount = 0;
        let actualDays = 0;

        for (let offset = 0; offset < horizon; offset += 1) {
          const day = addDays(targetStart, offset);
          const dayKey = day.toISOString().split("T")[0];
          const actual = actualMap.get(dayKey) ?? 0;
          const forecast = forecastPoints.rows.find(
            point => point.day.toISOString().split("T")[0] === dayKey
          );

          if (!forecast) {
            continue;
          }

          const p50 = Number(forecast.p50 ?? 0);
          const p10 = Number(forecast.p10 ?? p50);
          const p90 = Number(forecast.p90 ?? p50);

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
        }

        const mape = actualDays > 0 ? mapeSum / actualDays : null;
        const smape = horizon > 0 ? smapeSum / horizon : null;
        const pinballP10 = horizon > 0 ? pinballP10Sum / horizon : null;
        const pinballP50 = horizon > 0 ? pinballP50Sum / horizon : null;
        const pinballP90 = horizon > 0 ? pinballP90Sum / horizon : null;
        const coverage = horizon > 0 ? coverageCount / horizon : null;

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
