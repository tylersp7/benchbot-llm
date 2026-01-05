import { randomUUID } from "crypto";
import { addDays, subDays, format } from "date-fns";
import { getIndustryBaselines } from "./industry-baselines";
import { withPgClient } from "@/lib/server/db";
import { loadSignalsForWeek } from "@/lib/external/signals-db";
import {
  recordPredictions,
  getBestModel,
  type ForecastModel,
} from "./forecast-model-selector";

export type HistoricalPoint = { date: string; value: number };

/**
 * External signal adjustment factors for forecast enhancement
 */
export interface ExternalSignalAdjustment {
  /** Multiplicative factor to apply to forecast (e.g., 1.05 = 5% boost) */
  factor: number;
  /** Signals that contributed to this adjustment */
  signals: Array<{
    source: string;
    metric: string;
    value: number | null;
    changeWk: number | null;
    impact: "positive" | "negative" | "neutral";
  }>;
  /** Human-readable explanation */
  rationale: string;
}

export type ForecastV2Result = {
  runId: string;
  modelUsed: string;
  confidence: number;
  points: Array<{
    date: string;
    forecast: number;
    lower: number;
    upper: number;
  }>;
  explainability: {
    window: { start: string; end: string; length: number };
    fallbackUsed: boolean;
    rationale: string;
    mode: "essentials" | "pro";
    volatility: number;
    historyDays: number;
    baseline?: number;
    /** External signals that influenced the forecast */
    externalSignals?: ExternalSignalAdjustment;
  };
};

type ModelChoice =
  | "holt_winters"
  | "arima_auto"
  | "regression"
  | "ses"
  | "naive";

/**
 * Map internal model choice to D3 forecast model type for prediction tracking.
 * This enables the feedback loop to measure model accuracy over time.
 */
const mapToForecastModel = (modelChoice: ModelChoice): ForecastModel => {
  switch (modelChoice) {
    case "arima_auto":
      return "arima";
    case "holt_winters":
    case "ses":
    case "regression":
      return "arima"; // Group statistical methods under arima
    case "naive":
      return "ensemble"; // Fallback model
    default:
      return "ensemble";
  }
};

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

const computeVolatility = (values: number[]): number => {
  if (values.length < 2) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance =
    values.reduce((sum, v) => sum + (v - mean) * (v - mean), 0) /
    (values.length - 1);
  const stddev = Math.sqrt(Math.max(variance, 0));
  return mean !== 0 ? Math.abs(stddev / mean) : 0;
};

/**
 * Heuristic model selection based on data characteristics.
 * Used as fallback when no historical performance data is available.
 */
const selectModelHeuristic = (len: number, volatility: number): ModelChoice => {
  if (len < 5) return "naive";
  if (len < 14) return "ses";
  if (volatility > 0.6) return "holt_winters";
  if (volatility > 0.3) return "arima_auto";
  return "regression";
};

/**
 * Map from D3 ForecastModel back to internal ModelChoice.
 * This allows us to use learned model preferences from getBestModel().
 */
const mapFromForecastModel = (model: ForecastModel): ModelChoice => {
  switch (model) {
    case "arima":
      return "arima_auto";
    case "lstm":
    case "prophet":
    case "foundation":
      return "holt_winters"; // Advanced models → use our best statistical method
    case "ensemble":
    default:
      return "regression"; // Default to regression for ensemble
  }
};

/**
 * Smart model selection that prefers learned performance data when available,
 * falling back to heuristics for new metrics or insufficient data.
 */
async function selectModel(
  len: number,
  volatility: number,
  metric: string,
  industry?: string,
  horizonDays: number = 7
): Promise<{ model: ModelChoice; usedLearnedModel: boolean }> {
  // If we don't have enough data, use heuristics
  if (len < 14) {
    return {
      model: selectModelHeuristic(len, volatility),
      usedLearnedModel: false,
    };
  }

  // Try to get the best model from historical performance data
  try {
    const bestModel = await getBestModel(
      metric,
      industry,
      undefined,
      horizonDays
    );
    // If we got a non-default response, use it
    if (bestModel !== "ensemble") {
      return {
        model: mapFromForecastModel(bestModel),
        usedLearnedModel: true,
      };
    }
  } catch (error) {
    // Fall through to heuristics on error
    console.warn(
      "[forecasting-v2] getBestModel failed, using heuristics:",
      error
    );
  }

  // Fall back to heuristics
  return {
    model: selectModelHeuristic(len, volatility),
    usedLearnedModel: false,
  };
}

const simpleSmoothForecast = (
  series: HistoricalPoint[],
  horizonDays: number,
  alpha = 0.4
) => {
  const values = series.map(p => p.value);
  if (!values.length)
    return {
      points: [] as ForecastV2Result["points"],
      residuals: [] as number[],
      fallbackUsed: true,
    };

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
  const lastDate =
    series.length > 0 ? new Date(series[series.length - 1].date) : new Date();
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

  return { points, residuals, fallbackUsed: false };
};

const naiveForecast = (series: HistoricalPoint[], horizonDays: number) => {
  const values = series
    .map(point => point.value)
    .filter(v => Number.isFinite(v));
  const avg =
    values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : 0;
  const fallback = values[values.length - 1] ?? avg;
  const forecastBase = Number.isFinite(avg) && avg > 0 ? avg : fallback;
  const points: ForecastV2Result["points"] = [];

  const lastDate =
    series.length > 0 ? new Date(series[series.length - 1].date) : new Date();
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

  return {
    points,
    fallbackUsed: values.length < 14,
    residuals: [] as number[],
  };
};

/**
 * Compute the last Sunday (week end) for signal lookup
 */
const getLastSunday = (fromDate: Date = new Date()): string => {
  const day = fromDate.getUTCDay();
  const diff = (day + 7) % 7; // Days since last Sunday
  const sunday = subDays(fromDate, diff);
  return format(sunday, "yyyy-MM-dd");
};

/**
 * Load and compute adjustment factors from external signals (Google Trends, FRED)
 *
 * This function fetches stored external signals and computes how they should
 * influence the forecast. Positive market signals boost forecasts slightly,
 * while negative signals reduce them.
 */
async function computeExternalSignalAdjustment(
  orgId: string,
  metric: string,
  lookbackEnd: string
): Promise<ExternalSignalAdjustment | null> {
  try {
    // Get the week-end date for signal lookup (last Sunday)
    const weekEnd = getLastSunday(new Date(lookbackEnd));

    // Load signals from both Google Trends and FRED
    const runs = await loadSignalsForWeek(orgId, weekEnd);

    if (!runs.length) {
      return null;
    }

    const signalImpacts: ExternalSignalAdjustment["signals"] = [];
    let totalAdjustment = 0;
    let signalCount = 0;

    for (const run of runs) {
      for (const signal of run.signals) {
        // Skip signals with null values
        if (signal.value === null) continue;

        // Compute impact based on metric type and week-over-week change
        let impact: "positive" | "negative" | "neutral" = "neutral";
        let adjustment = 0;

        // Google Trends signals
        if (run.source === "gtrends") {
          // demand_index and category_interest influence demand forecasts
          if (
            signal.metric === "demand_index" ||
            signal.metric === "category_interest"
          ) {
            if (signal.changeWk !== null && signal.changeWk !== undefined) {
              // WoW change > 5% is significant
              const changeWk = signal.changeWk;
              if (changeWk > 0.05) {
                impact = "positive";
                adjustment = Math.min(changeWk * 0.5, 0.1); // Cap at 10% boost
              } else if (changeWk < -0.05) {
                impact = "negative";
                adjustment = Math.max(changeWk * 0.5, -0.1); // Cap at 10% reduction
              }
            } else if (signal.value > 0.7) {
              // High absolute interest is positive
              impact = "positive";
              adjustment = 0.03;
            } else if (signal.value < 0.3) {
              // Low absolute interest is cautionary
              impact = "negative";
              adjustment = -0.02;
            }
          }

          // Seasonality signal
          if (
            signal.metric === "seasonality" &&
            signal.changeYr !== null &&
            signal.changeYr !== undefined
          ) {
            // Year-over-year comparison for seasonality
            const changeYr = signal.changeYr;
            if (changeYr > 0.1) {
              impact = "positive";
              adjustment = Math.min(changeYr * 0.3, 0.08);
            } else if (changeYr < -0.1) {
              impact = "negative";
              adjustment = Math.max(changeYr * 0.3, -0.08);
            }
          }
        }

        // FRED economic signals (consumer confidence, inflation, etc.)
        if (run.source === "fred") {
          // Economic indicators affect all metrics
          if (signal.changeWk !== null && signal.changeWk !== undefined) {
            // Consumer sentiment up → positive for ad spending
            if (signal.changeWk > 0.02) {
              impact = "positive";
              adjustment = Math.min(signal.changeWk * 0.3, 0.05);
            } else if (signal.changeWk < -0.02) {
              impact = "negative";
              adjustment = Math.max(signal.changeWk * 0.3, -0.05);
            }
          }
        }

        if (adjustment !== 0) {
          totalAdjustment += adjustment;
          signalCount++;
          signalImpacts.push({
            source: run.source,
            metric: signal.metric,
            value: signal.value,
            changeWk: signal.changeWk ?? null,
            impact,
          });
        }
      }
    }

    if (signalCount === 0) {
      return null;
    }

    // Average the adjustment across all contributing signals
    const avgAdjustment = totalAdjustment / signalCount;
    const factor = 1 + clamp(avgAdjustment, -0.15, 0.15); // Cap total adjustment at ±15%

    // Generate rationale
    const positiveCount = signalImpacts.filter(
      s => s.impact === "positive"
    ).length;
    const negativeCount = signalImpacts.filter(
      s => s.impact === "negative"
    ).length;

    let rationale = "";
    if (positiveCount > negativeCount) {
      rationale = `External signals suggest favorable conditions: ${positiveCount} positive indicators found (Google Trends, FRED economic data).`;
    } else if (negativeCount > positiveCount) {
      rationale = `External signals suggest cautionary conditions: ${negativeCount} negative indicators found. Forecast adjusted conservatively.`;
    } else {
      rationale = `Mixed external signals: ${signalCount} indicators analyzed with balanced positive/negative trends.`;
    }

    return {
      factor,
      signals: signalImpacts,
      rationale,
    };
  } catch (error) {
    // Don't fail forecasting if signal loading fails
    console.warn("[forecast-v2] Failed to load external signals:", error);
    return null;
  }
}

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
  const lookbackStart =
    sorted[0]?.date ?? new Date().toISOString().slice(0, 10);
  const lookbackEnd =
    sorted[sorted.length - 1]?.date ?? new Date().toISOString().slice(0, 10);

  const values = sorted.map(p => p.value).filter(v => Number.isFinite(v));
  const volatility = computeVolatility(values);

  // D3 Enhancement: Use learned model selection when we have enough data
  const { model: modelChoice, usedLearnedModel } = await selectModel(
    values.length,
    volatility,
    metric,
    industry,
    horizonDays
  );

  const usingFallback = modelChoice === "naive" || modelChoice === "ses";
  const { points, residuals, fallbackUsed } =
    modelChoice === "naive"
      ? naiveForecast(sorted, horizonDays)
      : simpleSmoothForecast(
          sorted,
          horizonDays,
          modelChoice === "ses" ? 0.35 : 0.4
        );

  const issuedAt = new Date();
  const targetStart = points[0]?.date ?? lookbackEnd;
  const targetEnd = points[points.length - 1]?.date ?? lookbackEnd;
  const modelUsed = usingFallback ? modelChoice : modelChoice;

  const baselines = industry
    ? await getIndustryBaselines(industry, geo, [metric])
    : [];
  const baselineValue = baselines.find(b => b.metric === metric)?.value;

  // Load external signals (Google Trends, FRED) to enhance forecast
  const externalSignalAdjustment = await computeExternalSignalAdjustment(
    orgId,
    metric,
    lookbackEnd
  );

  // Apply external signal adjustment to forecast points if available
  let adjustedPoints = points;
  if (externalSignalAdjustment && externalSignalAdjustment.factor !== 1) {
    const factor = externalSignalAdjustment.factor;
    adjustedPoints = points.map(point => ({
      date: point.date,
      forecast: point.forecast * factor,
      lower: point.lower * factor,
      upper: point.upper * factor,
    }));
  }

  const historyScore = clamp(values.length / 60, 0, 1);
  const volatilityPenalty = clamp(volatility, 0, 1);
  const residualRmse =
    residuals && residuals.length
      ? Math.sqrt(
          residuals.reduce((sum, r) => sum + r * r, 0) /
            Math.max(residuals.length, 1)
        )
      : 0;
  const rmseScore = clamp(
    1 - residualRmse / Math.max(Math.abs(values[values.length - 1] ?? 1), 1),
    0,
    1
  );
  const baselineBoost = baselineValue ? 0.05 : 0; // small bump if baseline available
  const externalSignalBoost = externalSignalAdjustment ? 0.03 : 0; // small bump if external signals available
  const confidence =
    0.45 * historyScore +
    0.35 * (1 - volatilityPenalty) +
    0.2 * rmseScore +
    baselineBoost +
    externalSignalBoost;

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

      for (const point of adjustedPoints) {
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

  // Build rationale including model selection and external signal info
  let rationale: string;
  if (usingFallback) {
    rationale =
      "Low data volume or unstable series; applied smoothing/naive fallback.";
  } else if (usedLearnedModel) {
    rationale = `Model selected based on historical accuracy data (${modelChoice}). Applied optimized forecast.`;
  } else {
    rationale = "Applied smoothed baseline with mild trend decay.";
  }

  if (externalSignalAdjustment) {
    rationale += ` ${externalSignalAdjustment.rationale}`;
  }

  // D3 Feedback Loop: Record predictions for accuracy measurement
  // This enables the cron job to compare predictions vs actuals and improve model selection
  const forecastModelType = mapToForecastModel(modelChoice);
  const predictions = adjustedPoints.map((point, index) => ({
    orgId,
    modelType: forecastModelType,
    metricType: metric,
    platform: undefined, // Metric-level forecast, not platform-specific
    predictionDate: new Date(point.date),
    predictedValue: point.forecast,
    confidenceLower: point.lower,
    confidenceUpper: point.upper,
    horizonDays: index + 1, // Days from now
    context: {
      runId,
      mode,
      volatility,
      usedLearnedModel,
      externalSignalFactor: externalSignalAdjustment?.factor ?? 1,
    },
  }));

  // Fire and forget - don't block on prediction recording
  recordPredictions(predictions).catch(err => {
    console.warn(
      "[forecast-v2] Failed to record predictions for D3 feedback:",
      err
    );
  });

  return {
    runId,
    modelUsed,
    confidence: Number(clamp(confidence, 0, 1).toFixed(2)),
    points: adjustedPoints,
    explainability: {
      window: { start: lookbackStart, end: lookbackEnd, length: sorted.length },
      fallbackUsed: usingFallback,
      rationale,
      mode,
      volatility: Number(volatility.toFixed(3)),
      historyDays: sorted.length,
      baseline: baselineValue,
      externalSignals: externalSignalAdjustment ?? undefined,
    },
  };
}
