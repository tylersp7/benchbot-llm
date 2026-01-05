/**
 * Forecast Accuracy Metrics Computation
 *
 * REASONING:
 * Implements core accuracy metrics (MAPE, sMAPE, pinball loss, interval coverage)
 * for measuring forecast quality. These metrics enable automatic confidence
 * adjustment based on historical performance.
 *
 * DESIGN DECISIONS:
 * - Use ε = 1e-6 to prevent division by zero in MAPE/sMAPE
 * - Winsorize extreme errors to prevent single outliers from dominating
 * - Support partial results when some days are missing
 * - Use pinball loss for quantile quality assessment
 * - Target interval coverage of 0.80 (80% of actuals within P10-P90 band)
 *
 * FORMULAS:
 * - MAPE: (1/n) * Σ |A_t - F_t| / (|A_t| + ε)
 * - sMAPE: (1/n) * Σ |A_t - F_t| / ((|A_t| + |F_t|)/2 + ε)
 * - Pinball Loss: max(q·(A-F), (q-1)·(A-F))
 * - Coverage: fraction of days where P10 ≤ A ≤ P90
 */

const EPSILON = 1e-6; // Prevent division by zero

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

/**
 * Compute Mean Absolute Percentage Error (MAPE)
 *
 * MAPE measures point forecast accuracy on a 0-1 scale.
 * Lower is better (0 = perfect forecast).
 *
 * NOTES:
 * - Uses epsilon to handle near-zero actuals
 * - Winsorizes errors at 200% to prevent single outliers from dominating
 * - Returns null if arrays are empty or invalid
 */
export function computeMAPE(
  actuals: number[],
  forecasts: number[]
): number | null {
  if (
    !actuals ||
    !forecasts ||
    actuals.length === 0 ||
    actuals.length !== forecasts.length
  ) {
    return null;
  }

  let sumError = 0;
  let count = 0;

  for (let i = 0; i < actuals.length; i++) {
    const actualCandidate = actuals[i];
    const forecastCandidate = forecasts[i];

    if (
      !isFiniteNumber(actualCandidate) ||
      !isFiniteNumber(forecastCandidate)
    ) {
      continue;
    }

    const actual = actualCandidate;
    const forecast = forecastCandidate;

    // Compute absolute percentage error
    const denominator = Math.abs(actual) + EPSILON;
    let ape = Math.abs(actual - forecast) / denominator;

    // Winsorize at 200% to prevent single outliers from dominating
    ape = Math.min(ape, 2.0);

    sumError += ape;
    count++;
  }

  if (count === 0) return null;

  return sumError / count;
}

/**
 * Compute Symmetric Mean Absolute Percentage Error (sMAPE)
 *
 * sMAPE is more stable than MAPE when actuals are near zero.
 * Returns values on 0-1 scale (lower is better).
 *
 * ADVANTAGES:
 * - Symmetric: over-forecasts and under-forecasts treated equally
 * - More stable near zero than MAPE
 * - Bounded to [0, 2] range (we normalize to [0, 1])
 */
export function computeSMAPE(
  actuals: number[],
  forecasts: number[]
): number | null {
  if (
    !actuals ||
    !forecasts ||
    actuals.length === 0 ||
    actuals.length !== forecasts.length
  ) {
    return null;
  }

  let sumError = 0;
  let count = 0;

  for (let i = 0; i < actuals.length; i++) {
    const actualCandidate = actuals[i];
    const forecastCandidate = forecasts[i];

    if (
      !isFiniteNumber(actualCandidate) ||
      !isFiniteNumber(forecastCandidate)
    ) {
      continue;
    }

    const actual = actualCandidate;
    const forecast = forecastCandidate;

    // Compute symmetric absolute percentage error
    const numerator = Math.abs(actual - forecast);
    const denominator = (Math.abs(actual) + Math.abs(forecast)) / 2 + EPSILON;
    let sape = numerator / denominator;

    // Winsorize at 2.0 to prevent extreme errors
    sape = Math.min(sape, 2.0);

    sumError += sape;
    count++;
  }

  if (count === 0) return null;

  // Normalize to [0, 1] scale (divide by 2 since max is 2.0)
  return sumError / count / 2;
}

/**
 * Compute Pinball Loss for a specific quantile
 *
 * REASONING:
 * Pinball loss measures how well quantile forecasts (P10, P50, P90) perform.
 * It asymmetrically penalizes over/under-forecasting based on the quantile.
 *
 * FORMULA:
 * L_q(A, F) = max(q·(A-F), (q-1)·(A-F))
 *
 * where q is the quantile (0.1 for P10, 0.5 for P50, 0.9 for P90)
 *
 * INTERPRETATION:
 * - Lower is better (0 = perfect quantile forecast)
 * - For P10: penalizes under-forecasting more (should be optimistic)
 * - For P90: penalizes over-forecasting more (should be pessimistic)
 * - For P50: symmetric penalty (like MAE)
 */
export function computePinballLoss(
  actuals: number[],
  forecasts: number[],
  quantile: number
): number | null {
  if (
    !actuals ||
    !forecasts ||
    actuals.length === 0 ||
    actuals.length !== forecasts.length
  ) {
    return null;
  }

  if (quantile < 0 || quantile > 1) {
    throw new Error(`Invalid quantile: ${quantile}. Must be between 0 and 1.`);
  }

  let sumLoss = 0;
  let count = 0;

  for (let i = 0; i < actuals.length; i++) {
    const actualCandidate = actuals[i];
    const forecastCandidate = forecasts[i];

    if (
      !isFiniteNumber(actualCandidate) ||
      !isFiniteNumber(forecastCandidate)
    ) {
      continue;
    }

    const actual = actualCandidate;
    const forecast = forecastCandidate;

    const error = actual - forecast;
    const loss = Math.max(quantile * error, (quantile - 1) * error);

    sumLoss += loss;
    count++;
  }

  if (count === 0) return null;

  return sumLoss / count;
}

/**
 * Compute interval coverage (fraction of actuals within prediction interval)
 *
 * REASONING:
 * Measures how often actuals fall within the [P10, P90] prediction interval.
 * Target coverage is 0.80 (80% of days should be within the band).
 *
 * INTERPRETATION:
 * - 0.80: Perfect calibration (target value)
 * - > 0.80: Intervals too wide (overconfident)
 * - < 0.80: Intervals too narrow (underconfident)
 *
 * RETURNS:
 * - Number between 0 and 1 (fraction of days within interval)
 * - null if arrays are empty or invalid
 */
export function computeIntervalCoverage(
  actuals: number[],
  lowerBounds: number[],
  upperBounds: number[]
): number | null {
  if (
    !actuals ||
    !lowerBounds ||
    !upperBounds ||
    actuals.length === 0 ||
    actuals.length !== lowerBounds.length ||
    actuals.length !== upperBounds.length
  ) {
    return null;
  }

  let withinInterval = 0;
  let count = 0;

  for (let i = 0; i < actuals.length; i++) {
    const actualCandidate = actuals[i];
    const lowerCandidate = lowerBounds[i];
    const upperCandidate = upperBounds[i];

    if (
      !isFiniteNumber(actualCandidate) ||
      !isFiniteNumber(lowerCandidate) ||
      !isFiniteNumber(upperCandidate)
    ) {
      continue;
    }

    const actual = actualCandidate;
    const lower = lowerCandidate;
    const upper = upperCandidate;

    // Check if actual is within [lower, upper] interval
    if (actual >= lower && actual <= upper) {
      withinInterval++;
    }

    count++;
  }

  if (count === 0) return null;

  return withinInterval / count;
}

/**
 * Compute all accuracy metrics for a sample
 *
 * REASONING:
 * Convenience function to compute all metrics at once.
 * Returns partial results if some metrics can't be computed.
 *
 * USAGE:
 * Called when backfilling actuals into pending samples to compute
 * accuracy metrics for the completed forecast.
 */
export interface AccuracyMetrics {
  mape: number | null;
  smape: number | null;
  pinballLossP10: number | null;
  pinballLossP50: number | null;
  pinballLossP90: number | null;
  intervalCoverage: number | null;
}

export function computeAllMetrics(
  actuals: number[],
  forecastP50: number[],
  forecastP10?: number[],
  forecastP90?: number[]
): AccuracyMetrics {
  // Compute point forecast metrics (MAPE, sMAPE)
  const mape = computeMAPE(actuals, forecastP50);
  const smape = computeSMAPE(actuals, forecastP50);

  // Compute pinball losses for quantiles
  const pinballLossP50 = computePinballLoss(actuals, forecastP50, 0.5);
  const pinballLossP10 = forecastP10
    ? computePinballLoss(actuals, forecastP10, 0.1)
    : null;
  const pinballLossP90 = forecastP90
    ? computePinballLoss(actuals, forecastP90, 0.9)
    : null;

  // Compute interval coverage
  const intervalCoverage =
    forecastP10 && forecastP90
      ? computeIntervalCoverage(actuals, forecastP10, forecastP90)
      : null;

  return {
    mape,
    smape,
    pinballLossP10,
    pinballLossP50,
    pinballLossP90,
    intervalCoverage,
  };
}

/**
 * Winsorize an array of values
 *
 * REASONING:
 * Caps extreme values at specified percentiles to prevent outliers
 * from dominating aggregated metrics.
 *
 * USAGE:
 * Applied to MAPE values before computing rolling average to prevent
 * single bad forecasts from tanking confidence scores.
 */
export function winsorize(
  values: number[],
  lowerPercentile = 0.05,
  upperPercentile = 0.95
): number[] {
  if (values.length === 0) return [];

  // Sort values to find percentile thresholds
  const sorted = [...values].sort((a, b) => a - b);
  const safeIndex = (index: number) => {
    if (Number.isNaN(index)) return 0;
    return Math.min(Math.max(index, 0), sorted.length - 1);
  };
  const lowerIndex = safeIndex(Math.floor(values.length * lowerPercentile));
  const upperIndex = safeIndex(Math.ceil(values.length * upperPercentile) - 1);

  const lowerBound = sorted[lowerIndex];
  const upperBound = sorted[upperIndex];

  if (lowerBound === undefined || upperBound === undefined) {
    return [...values];
  }

  // Cap values at bounds
  return values.map(v => Math.max(lowerBound, Math.min(upperBound, v)));
}

/**
 * Compute median of an array
 *
 * REASONING:
 * More robust than mean for aggregating metrics with potential outliers.
 */
export function median(values: number[]): number | null {
  if (values.length === 0) return null;

  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const center = sorted[mid];

  if (center === undefined) {
    return null;
  }

  if (sorted.length % 2 === 0) {
    const left = sorted[mid - 1];
    if (left === undefined) {
      return center;
    }
    return (left + center) / 2;
  } else {
    return center;
  }
}

/**
 * Compute rolling window statistics for accuracy metrics
 *
 * REASONING:
 * Aggregates last N completed samples to compute summary statistics
 * with winsorization to prevent outliers from distorting results.
 *
 * PARAMETERS:
 * - values: Array of metric values (e.g., MAPE from last 8 samples)
 * - windowSize: Number of recent samples to include (default: 8)
 *
 * RETURNS:
 * - avg: Mean of winsorized values
 * - min: Minimum value in window
 * - max: Maximum value in window
 * - median: Median value (robust to outliers)
 */
export interface RollingStats {
  avg: number;
  min: number;
  max: number;
  median: number;
}

export function computeRollingStats(
  values: number[],
  windowSize = 8
): RollingStats | null {
  if (values.length === 0) return null;

  // Take last N samples
  const window = values.slice(-windowSize);
  if (window.length === 0) {
    return null;
  }

  // Winsorize to prevent outliers
  const winsorized = winsorize(window, 0.1, 0.9);
  if (winsorized.length === 0) {
    return null;
  }

  // Compute statistics
  const avg = winsorized.reduce((sum, v) => sum + v, 0) / winsorized.length;
  const min = Math.min(...window);
  const max = Math.max(...window);
  const med = median(window);

  return {
    avg,
    min,
    max,
    median: med ?? avg,
  };
}
