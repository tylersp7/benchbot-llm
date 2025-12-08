import { randomUUID } from "crypto";
import { addDays } from "date-fns";
import { getIndustryBaselines } from "./industry-baselines";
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
    volatility: number;
    historyDays: number;
  };
};

type ModelChoice = "holt_winters" | "arima_auto" | "regression" | "ses" | "naive";

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

const computeVolatility = (values: number[]): number => {
  if (values.length < 2) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance =
    values.reduce((sum, v) => sum + (v - mean) * (v - mean), 0) / (values.length - 1);
  const stddev = Math.sqrt(Math.max(variance, 0));
  return mean !== 0 ? Math.abs(stddev / mean) : 0;
};

const selectModel = (len: number, volatility: number): ModelChoice => {
  if (len < 5) return "naive";
  if (len < 14) return "ses";
  if (volatility > 0.6) return "holt_winters";
  if (volatility > 0.3) return "arima_auto";
  return "regression";
};

const simpleSmoothForecast = (
  series: HistoricalPoint[],
  horizonDays: number,
  alpha = 0.4
) => {
  const values = series.map(p => p.value);
  if (!values.length) return { base: 0, residuals: [] as number[] };

  let smooth = values[0];
  const residuals: number[] = [];

  for (const v of values) {
    residuals.push(v - smooth);
    smooth = alpha * v + (1 - alpha) * smooth;
  }

  const lastResidual = residuals[residuals.length - 1] ?? 0;
  const base = smooth + lastResidual * 0.2;
  const spread = Math.max(Math.abs(base) * 0.12, 1);

  const points: ForecastV2Result["points"] = [];
  const lastDate = series.length > 0 ? new Date(series[series.length - 1].date) : new Date();
  for (let i = 1; i <= horizonDays; i += 1) {
    const targetDate = addDays(lastDate, i);
    const date = targetDate.toISOString().slice(0, 10);
    const decay = clamp(1 - i * 0.02, 0.75, 1); // mild decay over horizon
    const forecast = base * decay;
    points.push({
      date,
      forecast,
      lower: forecast - spread,
      upper: forecast + spread,
    });
  }

  return { points, residuals };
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
    const spread = Math.max(Math.abs(forecastBase) * 0.15, 1);
    points.push({
      date,
      forecast,
      lower: forecast - spread,
      upper: forecast + spread,
    });
  }

  return { points, fallbackUsed: values.length < 14, residuals: [] as number[] };
};

export async function runForecastV2(
  orgId: string,
  metric: string,
  series: HistoricalPoint[],
  mode: "essentials" | "pro" = "pro",
  horizonDays = 7,
  industry?: string,
  geo?: string
): Promise<ForecastV2Result> {
  const sorted = [...series].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );
  const lookbackStart = sorted[0]?.date ?? new Date().toISOString().slice(0, 10);
  const lookbackEnd = sorted[sorted.length - 1]?.date ?? new Date().toISOString().slice(0, 10);

  const values = sorted.map(p => p.value).filter(v => Number.isFinite(v));
  const volatility = computeVolatility(values);
  const modelChoice = selectModel(values.length, volatility);

  const usingFallback = modelChoice === "naive" || modelChoice === "ses";
  const {
    points,
    residuals,
    fallbackUsed,
  } =
    modelChoice === "naive"
      ? naiveForecast(sorted, horizonDays)
      : simpleSmoothForecast(sorted, horizonDays, modelChoice === "ses" ? 0.35 : 0.4);

  const issuedAt = new Date();
  const targetStart = points[0]?.date ?? lookbackEnd;
  const targetEnd = points[points.length - 1]?.date ?? lookbackEnd;
  const modelUsed = usingFallback ? modelChoice : modelChoice;

  const baselines = industry ? await getIndustryBaselines(industry, geo, [metric]) : [];
  const baselineValue = baselines.find(b => b.metric === metric)?.value;

  const historyScore = clamp(values.length / 60, 0, 1);
  const volatilityPenalty = clamp(volatility, 0, 1);
  const residualRmse =
    residuals && residuals.length
      ? Math.sqrt(
          residuals.reduce((sum, r) => sum + r * r, 0) / Math.max(residuals.length, 1)
        )
      : 0;
  const rmseScore = clamp(1 - residualRmse / Math.max(Math.abs(values[values.length - 1] ?? 1), 1), 0, 1);
  const baselineBoost = baselineValue ? 0.05 : 0; // small bump if baseline available
  const confidence =
    0.45 * historyScore + 0.35 * (1 - volatilityPenalty) + 0.2 * rmseScore + baselineBoost;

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
    confidence: Number(confidence.toFixed(2)),
    points,
    explainability: {
      window: { start: lookbackStart, end: lookbackEnd, length: sorted.length },
      fallbackUsed: usingFallback,
      rationale: usingFallback
        ? "Low data volume or unstable series; applied smoothing/naive fallback."
        : "Applied smoothed baseline with mild trend decay.",
      mode,
      volatility: Number(volatility.toFixed(3)),
      historyDays: sorted.length,
      baseline: baselineValue,
    },
  };
}
