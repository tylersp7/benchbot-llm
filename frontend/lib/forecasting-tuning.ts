import type { ForecastingResult, TrendProjection } from "./forecasting";

export interface IntervalTuning {
  metric: string;
  horizonDays: number;
  crps: number | null;
  intervalScale: number;
  computedAt: string;
}

const DEFAULT_SCALE = 1;

const parseHorizon = (period: string, fallback: number): number => {
  const match = period.match(/\d+/);
  if (!match) {
    return fallback;
  }
  const value = Number.parseInt(match[0] ?? "", 10);
  return Number.isFinite(value) ? value : fallback;
};

const makeKey = (metric: string, horizon: number): string =>
  `${metric.toLowerCase()}::${horizon}`;

const scaleAroundAnchor = (
  value: number,
  anchor: number | undefined,
  scale: number
): number => {
  if (!Number.isFinite(value) || !Number.isFinite(anchor ?? NaN)) {
    return value;
  }

  const delta = value - (anchor as number);
  return (anchor as number) + delta * scale;
};

const applyProjectionScale = (
  projection: TrendProjection,
  scale: number
): void => {
  if (!Number.isFinite(scale) || scale === DEFAULT_SCALE) {
    return;
  }

  if (projection.quantiles) {
    const { p10, p50, p90 } = projection.quantiles;
    if (Array.isArray(p10) && Array.isArray(p50) && p10.length === p50.length) {
      projection.quantiles.p10 = p10.map((value, index) =>
        scaleAroundAnchor(value, p50[index], scale)
      );
    }
    if (Array.isArray(p90) && Array.isArray(p50) && p90.length === p50.length) {
      projection.quantiles.p90 = p90.map((value, index) =>
        scaleAroundAnchor(value, p50[index], scale)
      );
    }
  }

  if (Number.isFinite(projection.confidence)) {
    const newConfidence = projection.confidence / scale;
    projection.confidence = Math.max(0, Math.min(1, newConfidence));
  }

  projection.diagnostics = {
    ...projection.diagnostics,
    intervalScaleApplied: scale,
  };
};

export function applyIntervalTuningToForecast(
  forecasting: ForecastingResult | undefined,
  tuningRows: IntervalTuning[]
): void {
  if (!forecasting || tuningRows.length === 0) {
    return;
  }

  const tuningMap = new Map<string, IntervalTuning>();
  tuningRows.forEach(row => {
    const key = makeKey(row.metric, row.horizonDays);
    tuningMap.set(key, row);
  });

  forecasting.trend_projections.forEach(projection => {
    const horizon = parseHorizon(
      projection.period,
      projection.projected_values.length
    );
    const key = makeKey(projection.metric_name, horizon);
    const tuning = tuningMap.get(key);

    if (!tuning) {
      return;
    }

    const scale =
      Number.isFinite(tuning.intervalScale) && tuning.intervalScale > 0
        ? tuning.intervalScale
        : DEFAULT_SCALE;

    applyProjectionScale(projection, scale);
  });
}
