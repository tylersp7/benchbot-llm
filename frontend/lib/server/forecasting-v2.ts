import { randomUUID } from "crypto";
import { addDays } from "date-fns";
import { withPgClient } from "@/lib/server/db";

export type HistoricalPoint = { date: string; value: number };

export type ForecastV2Result = {
  runId: string;
  modelUsed: string;
  confidence: number;
  points: Array<{ date: string; forecast: number; lower: number; upper: number }>;
  explainability: {
    window: { start: string; end: string; length: number };
    fallbackUsed: boolean;
    rationale: string;
    mode: "essentials" | "pro";
  };
};

const naiveForecast = (series: HistoricalPoint[], horizonDays: number) => {
  const values = series.map(point => point.value).filter(v => Number.isFinite(v));
  const avg = values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : 0;
  const fallback = values[values.length - 1] ?? avg;
  const forecastBase = Number.isFinite(avg) && avg > 0 ? avg : fallback;
  const points: ForecastV2Result["points"] = [];

  const lastDate = series.length > 0 ? new Date(series[series.length - 1].date) : new Date();
  for (let i = 1; i <= horizonDays; i += 1) {
    const targetDate = addDays(lastDate, i);
    const date = targetDate.toISOString().slice(0, 10);
    const forecast = forecastBase;
    const spread = Math.max(forecastBase * 0.1, 1);
    points.push({
      date,
      forecast,
      lower: forecast - spread,
      upper: forecast + spread,
    });
  }

  return { points, fallbackUsed: values.length < 14 };
};

export async function runForecastV2(
  orgId: string,
  metric: string,
  series: HistoricalPoint[],
  mode: "essentials" | "pro" = "pro",
  horizonDays = 7
): Promise<ForecastV2Result> {
  const sorted = [...series].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );
  const lookbackStart = sorted[0]?.date ?? new Date().toISOString().slice(0, 10);
  const lookbackEnd = sorted[sorted.length - 1]?.date ?? new Date().toISOString().slice(0, 10);

  const { points, fallbackUsed } = naiveForecast(sorted, horizonDays);
  const issuedAt = new Date();
  const targetStart = points[0]?.date ?? lookbackEnd;
  const targetEnd = points[points.length - 1]?.date ?? lookbackEnd;
  const modelUsed = fallbackUsed ? "naive_fallback" : "avg_baseline";

  const runId = randomUUID();

  await withPgClient(async client => {
    await client.query("BEGIN");
    try {
      await client.query(
        `INSERT INTO forecast_runs
         (id, org_id, metric, horizon_days, issued_at, target_start, target_end, lookback_start, lookback_end, model_version, params)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
        [
          runId,
          orgId,
          metric,
          horizonDays,
          issuedAt.toISOString(),
          targetStart,
          targetEnd,
          lookbackStart,
          lookbackEnd,
          modelUsed,
          { mode, fallbackUsed },
        ]
      );

      for (const point of points) {
        await client.query(
          `INSERT INTO forecast_series_points (run_id, day, p10, p50, p90)
           VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (run_id, day) DO UPDATE SET p10 = EXCLUDED.p10, p50 = EXCLUDED.p50, p90 = EXCLUDED.p90`,
          [runId, point.date, point.lower, point.forecast, point.upper]
        );
      }

      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  });

  return {
    runId,
    modelUsed,
    confidence: 0.65,
    points,
    explainability: {
      window: { start: lookbackStart, end: lookbackEnd, length: sorted.length },
      fallbackUsed,
      rationale: fallbackUsed
        ? "Low data volume detected; using naive forecast."
        : "Average-based baseline forecast.",
      mode,
    },
  };
}
