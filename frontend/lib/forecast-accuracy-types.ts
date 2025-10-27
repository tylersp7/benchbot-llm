/**
 * Forecast Accuracy Tracking Data Models
 *
 * REASONING:
 * This module defines the core data structures for tracking forecast accuracy over time.
 * It enables continuous measurement of how well BenchBot's forecasts match reality,
 * allowing for automatic confidence adjustment based on historical performance.
 *
 * DESIGN DECISIONS:
 * - Use lightweight JSON-based storage (no database dependency)
 * - Track accuracy at multiple horizons (7, 14, 28 days)
 * - Support partial results when some days are missing
 * - Include multiple accuracy metrics (MAPE, sMAPE, pinball loss, coverage)
 * - Status field tracks sample lifecycle (pending → complete/partial)
 */

/**
 * AccuracySample: A single historical forecast with its actual outcome
 *
 * Lifecycle:
 * 1. Created with status='pending' when forecast is issued
 * 2. Backfilled with actuals at T+7/14/28 days
 * 3. Status updated to 'complete' or 'partial' based on data availability
 * 4. Accuracy metrics computed (MAPE, sMAPE, pinball loss, coverage)
 */
export interface AccuracySample {
  // Identification
  id: string;                          // Unique ID: `${clientSlug}_${metric}_${horizonDays}_${issuedAt}`
  clientSlug: string;                  // Client identifier
  metric: 'leads' | 'conversions' | 'spend' | 'cpl' | 'cvr';  // Tracked metric
  horizonDays: 7 | 14 | 28;            // Forecast horizon

  // Temporal context
  issuedAt: string;                    // ISO date when forecast was issued (YYYY-MM-DD)
  targetStart: string;                 // Start date of forecast window (YYYY-MM-DD)
  targetEnd: string;                   // End date of forecast window (YYYY-MM-DD)

  // Forecast values
  forecastP50: number[];               // Point forecast (median) - daily values
  forecastP10?: number[];              // Lower bound (10th percentile)
  forecastP90?: number[];              // Upper bound (90th percentile)

  // Actual values (backfilled)
  actual: number[];                    // Actual observed values - daily values

  // Status tracking
  status: 'pending' | 'complete' | 'partial';  // Sample completeness status

  // Computed accuracy metrics (calculated after backfill)
  mape?: number | null;                // Mean Absolute Percentage Error (0-1 scale)
  smape?: number | null;               // Symmetric MAPE (0-1 scale, more stable near zero)
  pinballLossP10?: number | null;      // Pinball loss for P10 quantile
  pinballLossP50?: number | null;      // Pinball loss for P50 quantile (median)
  pinballLossP90?: number | null;      // Pinball loss for P90 quantile
  intervalCoverage?: number | null;    // Fraction of days where actual fell within [P10, P90] (target: 0.80)
}

export interface CompletedAccuracySample extends AccuracySample {
  status: 'complete';
  mape: number | null;
  smape: number | null;
  pinballLossP10?: number | null;
  pinballLossP50?: number | null;
  pinballLossP90?: number | null;
  intervalCoverage?: number | null;
}

export interface PartialAccuracySample extends AccuracySample {
  status: 'partial';
  mape?: number | null;
  smape?: number | null;
  pinballLossP10?: number | null;
  pinballLossP50?: number | null;
  pinballLossP90?: number | null;
  intervalCoverage?: number | null;
}

export type CompletedOrPartialSample = CompletedAccuracySample | PartialAccuracySample;

/**
 * ForecastAccuracySummary: Aggregated accuracy stats for a metric/horizon
 *
 * REASONING:
 * Rolling window aggregation (last 4-8 completed samples) provides stable
 * accuracy estimates while remaining responsive to recent changes.
 * Includes winsorization to prevent single outliers from distorting results.
 */
export interface ForecastAccuracySummary {
  metric: string;                      // Metric name
  horizonDays: number;                 // Forecast horizon
  sampleCount: number;                 // Number of completed samples in window

  // Aggregated accuracy metrics
  avgMAPE: number;                     // Average MAPE across samples
  avgsMAPE: number;                    // Average sMAPE across samples
  avgCoverage: number;                 // Average interval coverage

  // Quality indicators
  lastUpdated: string;                 // ISO timestamp of last update
  confidencePenalty: number;           // Applied penalty (0-1, where 1 = 60% reduction)

  // Additional diagnostics
  minMAPE?: number;                    // Best MAPE in window
  maxMAPE?: number;                    // Worst MAPE in window
  medianMAPE?: number;                 // Median MAPE (winsorized)
}

/**
 * ConfidenceCalibration: Details of how confidence was adjusted
 *
 * REASONING:
 * Transparency in confidence adjustment helps users understand why
 * the system is more or less confident in a particular forecast.
 */
export interface ConfidenceCalibration {
  baseScore: number;                   // Original confidence score (0-100)
  adjustedScore: number;               // Confidence after accuracy penalty (0-100)
  penalty: number;                     // Applied penalty (0-1)

  // Penalty components
  mapePenalty: number;                 // Penalty from MAPE (0-1)
  coveragePenalty: number;             // Penalty from coverage gap (-0.10 to 0.25)

  // Source data
  recentMAPE: number | null;           // Recent MAPE from accuracy summary
  recentCoverage: number | null;       // Recent coverage from accuracy summary
  sampleCount: number;                 // Number of samples used in calculation

  // Integration with reliability warnings
  reliabilityWarnings?: string[];      // Active warnings from Spec #1
  reliabilityCapped?: boolean;         // True if capped at 60 due to low reliability
}

/**
 * AccuracyStore: Interface for accuracy sample persistence
 *
 * DESIGN DECISIONS:
 * - Abstract storage interface for testability
 * - Supports both localStorage (client) and filesystem (server)
 * - Simple CRUD operations with filtering by client/metric/horizon
 */
export interface AccuracyStore {
  // CRUD operations
  save(sample: AccuracySample): Promise<void>;
  get(id: string): Promise<AccuracySample | null>;
  list(filters?: {
    clientSlug?: string;
    metric?: string;
    horizonDays?: number;
    status?: 'pending' | 'complete' | 'partial';
  }): Promise<AccuracySample[]>;
  delete(id: string): Promise<void>;

  // Bulk operations
  saveBatch(samples: AccuracySample[]): Promise<void>;

  // Summary operations
  getSummary(clientSlug: string, metric: string, horizonDays: number): Promise<ForecastAccuracySummary | null>;
  saveSummary(summary: ForecastAccuracySummary, clientSlug: string): Promise<void>;
}

/**
 * Helper function to generate unique sample ID
 */
export function generateSampleId(
  clientSlug: string,
  metric: string,
  horizonDays: number,
  issuedAt: string
): string {
  return `${clientSlug}_${metric}_${horizonDays}d_${issuedAt}`;
}

export const isCompletedSample = (
  sample: AccuracySample
): sample is CompletedAccuracySample => sample.status === 'complete';

export const isPartialSample = (
  sample: AccuracySample
): sample is PartialAccuracySample => sample.status === 'partial';

export const isPendingSample = (sample: AccuracySample): boolean =>
  sample.status === 'pending';

/**
 * Helper function to validate AccuracySample
 */
export function isValidAccuracySample(obj: unknown): obj is AccuracySample {
  if (typeof obj !== 'object' || obj === null) {
    return false;
  }

  const sample = obj as Partial<AccuracySample> & {
    metric?: unknown;
    horizonDays?: unknown;
    status?: unknown;
  };

  return (
    typeof sample.id === 'string' &&
    typeof sample.clientSlug === 'string' &&
    ['leads', 'conversions', 'spend', 'cpl', 'cvr'].includes(sample.metric as string) &&
    [7, 14, 28].includes(sample.horizonDays as number) &&
    typeof sample.issuedAt === 'string' &&
    typeof sample.targetStart === 'string' &&
    typeof sample.targetEnd === 'string' &&
    Array.isArray(sample.forecastP50) &&
    Array.isArray(sample.actual) &&
    ['pending', 'complete', 'partial'].includes(sample.status as string)
  );
}
