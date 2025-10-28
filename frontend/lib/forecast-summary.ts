import type { ForecastingResult, TrendProjection } from "./forecasting";

export interface ForecastConfidenceInterval {
  lower: number;
  median: number;
  upper: number;
}

export interface ForecastSummaryEntry {
  metric: string;
  period: string;
  modelUsed: string;
  trendDirection: TrendProjection["trend_direction"];
  growthRate: number;
  confidence: number | null;
  confidenceInterval: ForecastConfidenceInterval | null;
  reason: string;
  seasonality: string;
}

const getLatestValue = (values?: number[]): number | null => {
  if (!values || values.length === 0) {
    return null;
  }
  const value = values[values.length - 1];
  return value ?? null;
};

const formatGrowthReason = (
  trendDirection: TrendProjection["trend_direction"],
  growthRate: number
): string => {
  if (!Number.isFinite(growthRate)) {
    return "Trend direction based on recent trajectory is inconclusive.";
  }

  const rate = growthRate.toFixed(1);
  switch (trendDirection) {
    case "increasing":
      return `Projected to grow approximately ${rate}% across the selected horizon.`;
    case "decreasing":
      return `Projected to decline approximately ${rate}% across the selected horizon.`;
    default:
      return `Projected to remain relatively stable (expected change ${rate}%).`;
  }
};

const formatSeasonality = (
  diagnostics?: TrendProjection["diagnostics"]
): string => {
  if (!diagnostics) return "No material seasonal pattern detected.";

  const directAdjustment =
    typeof diagnostics.seasonalAdjustment === "number"
      ? diagnostics.seasonalAdjustment
      : null;
  const transferAdjustment =
    typeof diagnostics.transferLearning?.seasonalAdjustment === "number"
      ? diagnostics.transferLearning.seasonalAdjustment
      : null;

  const adjustment = directAdjustment ?? transferAdjustment;

  if (adjustment && Math.abs(adjustment) > 0.01) {
    const pct = (adjustment * 100).toFixed(1);
    return adjustment > 0
      ? `Seasonality adds roughly ${pct}% to projected values.`
      : `Seasonality trims roughly ${Math.abs(Number(pct)).toFixed(1)}% from projected values.`;
  }

  return "No material seasonal pattern detected.";
};

const describeModel = (projection: TrendProjection): string => {
  const foundation = projection.diagnostics?.foundationModel;
  if (foundation?.provider) {
    return `foundation:${foundation.provider}`;
  }

  const transfer = projection.diagnostics?.transferLearning;
  if (transfer) {
    const global = transfer.globalContribution ?? 0;
    const local = transfer.localContribution ?? 0;
    return `transfer_learning:${Math.round(global * 100)}-${Math.round(local * 100)}`;
  }

  return projection.method ?? "traditional";
};

const buildReason = (projection: TrendProjection): string => {
  const pieces: string[] = [];
  pieces.push(
    formatGrowthReason(projection.trend_direction, projection.growth_rate ?? 0)
  );

  const foundation = projection.diagnostics?.foundationModel;
  if (foundation?.provider) {
    const provider = foundation.provider;
    const version = foundation.modelVersion
      ? ` (v${foundation.modelVersion})`
      : "";
    pieces.push(`Forecast generated via ${provider}${version}.`);
  }

  const transfer = projection.diagnostics?.transferLearning;
  if (transfer && typeof transfer.globalContribution === "number") {
    const globalPct = Math.round(transfer.globalContribution * 100);
    const localPct = Math.round((transfer.localContribution ?? 0) * 100);
    pieces.push(
      `Blend includes ${globalPct}% global signal and ${localPct}% local signal.`
    );
  }

  return pieces.join(" ");
};

export const buildForecastSummaries = (
  projections: TrendProjection[]
): ForecastSummaryEntry[] => {
  return projections.map(projection => {
    const quantiles = projection.quantiles;
    const confidenceInterval: ForecastConfidenceInterval | null = quantiles
      ? {
          lower:
            getLatestValue(quantiles.p10) ?? getLatestValue(quantiles.p50) ?? 0,
          median:
            getLatestValue(quantiles.p50) ?? getLatestValue(quantiles.p90) ?? 0,
          upper:
            getLatestValue(quantiles.p90) ?? getLatestValue(quantiles.p50) ?? 0,
        }
      : null;

    return {
      metric: projection.metric_name,
      period: projection.period,
      modelUsed: describeModel(projection),
      trendDirection: projection.trend_direction,
      growthRate: projection.growth_rate ?? 0,
      confidence: projection.confidence ?? null,
      confidenceInterval,
      reason: buildReason(projection),
      seasonality: formatSeasonality(projection.diagnostics),
    };
  });
};

export const buildForecastSummariesFromResult = (
  forecast: ForecastingResult
): ForecastSummaryEntry[] => buildForecastSummaries(forecast.trend_projections);
