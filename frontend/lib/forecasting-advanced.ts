/**
 * BenchBot Advanced Forecasting Models
 *
 * SPEC: BenchBot_Forecast_Enhancements_Spec.md
 * PURPOSE: Implements specialized forecasting models for sparse/intermittent demand
 *
 * KEY FEATURES:
 * - Intermittent series detection (>30% zeros)
 * - Croston's method for intermittent demand
 * - Syntetos-Boylan Approximation (SBA)
 * - Data quality scoring
 * - Model selection with rolling-origin evaluation
 *
 * REASONING:
 * Marketing campaigns often have sparse conversion data (many zero-days).
 * Traditional models (SES, ARIMA) perform poorly on intermittent series.
 * Croston/SBA are specifically designed for this pattern.
 */

export interface DataQualityMetrics {
  score: number; // 0-1 composite score
  missingness: number; // proportion of missing/null values
  variance: number; // coefficient of variation
  sampleSize: number; // number of data points
  zeroRate: number; // proportion of zero values
  isIntermittent: boolean; // >30% zeros
}

export interface ModelPerformance {
  modelName: string;
  mae: number; // Mean Absolute Error
  rmse: number; // Root Mean Squared Error
  smape: number; // Symmetric Mean Absolute Percentage Error (0-100)
  runtime: number; // milliseconds
}

export interface EnsembleForecast {
  point: number; // weighted average forecast
  p10: number; // 10th percentile
  p50: number; // median
  p90: number; // 90th percentile
  models: ModelPerformance[]; // contributing models
  weights: Record<string, number>; // model weights
  confidence: number; // 0-1
}

/**
 * Detect intermittent demand series
 *
 * SPEC: Section 1 - Intermittent Series Detection
 * THRESHOLD: >30% zero values
 */
export function detectIntermittent(series: number[]): boolean {
  if (series.length === 0) return false;

  const zeroCount = series.filter(val => val === 0).length;
  const zeroRate = zeroCount / series.length;

  return zeroRate > 0.3;
}

/**
 * Compute data quality score
 *
 * SPEC: Section 1 - Data Quality Score
 * FACTORS:
 * - Missingness (missing/null values) - weight: 0.3
 * - Variance (coefficient of variation) - weight: 0.3
 * - Sample size adequacy - weight: 0.2
 * - Zero rate (intermittency) - weight: 0.2
 */
export function computeDataQuality(
  series: number[],
  originalLength?: number
): DataQualityMetrics {
  const validSeries = series.filter(val => !isNaN(val) && val !== null);
  const n = validSeries.length;
  const originalN = originalLength ?? n;

  // Missingness score (1 = no missing, 0 = all missing)
  const missingnessRate = originalN > 0 ? (originalN - n) / originalN : 0;
  const missingnessScore = 1 - missingnessRate;

  // Variance score (coefficient of variation normalized)
  const mean = validSeries.reduce((sum, val) => sum + val, 0) / n;
  const variance =
    validSeries.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / n;
  const stdDev = Math.sqrt(variance);
  const cv = mean > 0 ? stdDev / mean : 0; // coefficient of variation
  const varianceScore = Math.max(0, 1 - Math.min(1, cv / 2)); // normalize (high CV = low score)

  // Sample size score (1 = >=30, 0 = <7)
  const sampleSizeScore =
    n >= 30 ? 1 : n < 7 ? 0 : (n - 7) / (30 - 7);

  // Zero rate (intermittency)
  const zeroCount = validSeries.filter(val => val === 0).length;
  const zeroRate = n > 0 ? zeroCount / n : 0;
  const zeroScore = 1 - zeroRate; // fewer zeros = better quality for traditional models

  // Composite score (weighted average)
  const compositeScore =
    0.3 * missingnessScore +
    0.3 * varianceScore +
    0.2 * sampleSizeScore +
    0.2 * zeroScore;

  return {
    score: Math.max(0, Math.min(1, compositeScore)),
    missingness: missingnessRate,
    variance: cv,
    sampleSize: n,
    zeroRate,
    isIntermittent: detectIntermittent(validSeries),
  };
}

/**
 * Croston's Method for Intermittent Demand Forecasting
 *
 * SPEC: Section 2 - Baseline Models (Croston for intermittent series)
 *
 * ALGORITHM:
 * 1. Separate series into non-zero demands and inter-demand intervals
 * 2. Apply SES to both independently (alpha typically 0.1-0.2)
 * 3. Forecast = SES(demand) / SES(interval)
 *
 * USE CASE: Sparse conversion data, sporadic lead generation
 */
export class CrostonForecaster {
  private alpha: number; // smoothing parameter

  constructor(alpha: number = 0.2) {
    this.alpha = alpha;
  }

  /**
   * Fit and forecast using Croston's method
   */
  forecast(series: number[], horizon: number = 7): number[] {
    const validSeries = series.filter(val => !isNaN(val) && val !== null);

    if (validSeries.length < 2) {
      // Insufficient data - return naive forecast
      const mean = validSeries.length > 0 ? validSeries[0] : 0;
      return Array(horizon).fill(mean);
    }

    // Separate demands and intervals
    const demands: number[] = [];
    const intervals: number[] = [];
    let intervalCounter = 0;

    for (let i = 0; i < validSeries.length; i++) {
      intervalCounter++;
      if (validSeries[i] > 0) {
        demands.push(validSeries[i]);
        intervals.push(intervalCounter);
        intervalCounter = 0;
      }
    }

    if (demands.length === 0) {
      // All zeros - forecast zero
      return Array(horizon).fill(0);
    }

    // Simple Exponential Smoothing (SES) for demands
    let demandSmooth = demands[0];
    for (let i = 1; i < demands.length; i++) {
      demandSmooth = this.alpha * demands[i] + (1 - this.alpha) * demandSmooth;
    }

    // SES for intervals
    let intervalSmooth = intervals.length > 0 ? intervals[0] : 1;
    for (let i = 1; i < intervals.length; i++) {
      intervalSmooth =
        this.alpha * intervals[i] + (1 - this.alpha) * intervalSmooth;
    }

    // Croston forecast = demand / interval
    const forecast = demandSmooth / Math.max(1, intervalSmooth);

    return Array(horizon).fill(forecast);
  }

  /**
   * Compute confidence intervals using historical variance
   */
  forecastWithCI(
    series: number[],
    horizon: number = 7,
    confidenceLevel: number = 0.8
  ): { point: number[]; p10: number[]; p50: number[]; p90: number[] } {
    const pointForecast = this.forecast(series, horizon);
    const validSeries = series.filter(val => !isNaN(val) && val !== null && val > 0);

    if (validSeries.length === 0) {
      return {
        point: pointForecast,
        p10: pointForecast,
        p50: pointForecast,
        p90: pointForecast,
      };
    }

    // Estimate variance from non-zero observations
    const mean = validSeries.reduce((sum, val) => sum + val, 0) / validSeries.length;
    const variance =
      validSeries.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) /
      validSeries.length;
    const stdDev = Math.sqrt(variance);

    // Confidence intervals (simplified - use normal approximation)
    const z10 = -1.28; // 10th percentile
    const z90 = 1.28; // 90th percentile

    const p10 = pointForecast.map(p => Math.max(0, p + z10 * stdDev));
    const p90 = pointForecast.map(p => p + z90 * stdDev);

    return {
      point: pointForecast,
      p10,
      p50: pointForecast, // median = point estimate
      p90,
    };
  }
}

/**
 * Syntetos-Boylan Approximation (SBA)
 *
 * SPEC: Section 2 - Baseline Models (SBA for intermittent series)
 *
 * IMPROVEMENT OVER CROSTON:
 * Corrects Croston's bias by applying adjustment factor based on
 * coefficient of variation of inter-demand intervals.
 *
 * FORMULA: SBA = Croston * (1 - alpha/2)
 */
export class SBAForecaster {
  private alpha: number;
  private crostonForecaster: CrostonForecaster;

  constructor(alpha: number = 0.2) {
    this.alpha = alpha;
    this.crostonForecaster = new CrostonForecaster(alpha);
  }

  /**
   * Fit and forecast using SBA method
   */
  forecast(series: number[], horizon: number = 7): number[] {
    const crostonForecast = this.crostonForecaster.forecast(series, horizon);

    // SBA adjustment factor
    const adjustmentFactor = 1 - this.alpha / 2;

    return crostonForecast.map(val => val * adjustmentFactor);
  }

  /**
   * Forecast with confidence intervals
   */
  forecastWithCI(
    series: number[],
    horizon: number = 7,
    confidenceLevel: number = 0.8
  ): { point: number[]; p10: number[]; p50: number[]; p90: number[] } {
    const crostonCI = this.crostonForecaster.forecastWithCI(
      series,
      horizon,
      confidenceLevel
    );

    const adjustmentFactor = 1 - this.alpha / 2;

    return {
      point: crostonCI.point.map(val => val * adjustmentFactor),
      p10: crostonCI.p10.map(val => val * adjustmentFactor),
      p50: crostonCI.p50.map(val => val * adjustmentFactor),
      p90: crostonCI.p90.map(val => val * adjustmentFactor),
    };
  }
}

/**
 * Rolling-origin evaluation for model selection
 *
 * SPEC: Section 2 - Model Selection Layer
 *
 * ALGORITHM:
 * 1. Split series into train/test using expanding window
 * 2. Fit model on train, forecast test
 * 3. Compute MAE, sMAPE across multiple origins
 * 4. Return average performance
 */
export function rollingOriginEval(
  series: number[],
  forecaster: { forecast: (series: number[], horizon: number) => number[] },
  horizon: number = 7,
  minTrainSize: number = 14
): ModelPerformance {
  const validSeries = series.filter(val => !isNaN(val) && val !== null);

  if (validSeries.length < minTrainSize + horizon) {
    // Insufficient data for rolling evaluation
    return {
      modelName: forecaster.constructor.name,
      mae: Infinity,
      rmse: Infinity,
      smape: 100,
      runtime: 0,
    };
  }

  const errors: number[] = [];
  const percentageErrors: number[] = [];
  const startTime = Date.now();

  // Perform rolling-origin evaluation
  const numOrigins = Math.min(5, Math.floor((validSeries.length - minTrainSize) / horizon));

  for (let i = 0; i < numOrigins; i++) {
    const trainEnd = minTrainSize + i * horizon;
    const testEnd = Math.min(trainEnd + horizon, validSeries.length);

    const trainSeries = validSeries.slice(0, trainEnd);
    const testSeries = validSeries.slice(trainEnd, testEnd);

    const forecastValues = forecaster.forecast(trainSeries, testSeries.length);

    // Compute errors
    for (let j = 0; j < testSeries.length; j++) {
      const actual = testSeries[j];
      const predicted = forecastValues[j];

      errors.push(Math.abs(actual - predicted));

      // sMAPE (symmetric MAPE)
      const denominator = (Math.abs(actual) + Math.abs(predicted)) / 2;
      if (denominator > 0) {
        percentageErrors.push((Math.abs(actual - predicted) / denominator) * 100);
      }
    }
  }

  const runtime = Date.now() - startTime;

  // Compute metrics
  const mae = errors.length > 0 ? errors.reduce((sum, e) => sum + e, 0) / errors.length : Infinity;
  const rmse =
    errors.length > 0
      ? Math.sqrt(errors.reduce((sum, e) => sum + e * e, 0) / errors.length)
      : Infinity;
  const smape =
    percentageErrors.length > 0
      ? percentageErrors.reduce((sum, e) => sum + e, 0) / percentageErrors.length
      : 100;

  return {
    modelName: forecaster.constructor.name,
    mae,
    rmse,
    smape,
    runtime,
  };
}
