/**
 * Forecast Accuracy Summary Aggregation
 *
 * REASONING:
 * Aggregates individual accuracy samples into rolling window summaries.
 * Uses last 4-8 completed samples to compute stable accuracy metrics
 * with winsorization to prevent outliers from distorting results.
 *
 * DESIGN DECISIONS:
 * - Rolling window: 4-8 samples (balance stability vs. responsiveness)
 * - Winsorization: 5th-95th percentile to cap extreme errors
 * - Status filtering: Only include 'complete' samples (exclude 'pending' and 'partial')
 * - Auto-update: Recompute summary when new samples are backfilled
 * - Separate summaries per metric/horizon combination
 *
 * PIPELINE:
 * 1. Fetch recent completed samples for metric/horizon
 * 2. Extract MAPE, sMAPE, coverage from each sample
 * 3. Winsorize to remove extreme outliers
 * 4. Compute rolling average and statistics
 * 5. Calculate confidence penalty based on aggregated metrics
 * 6. Persist summary for use in confidence adjustment
 */

import type {
  AccuracySample,
  ForecastAccuracySummary,
  AccuracyStore,
  CompletedAccuracySample,
} from "./forecast-accuracy-types";
import { isCompletedSample } from "./forecast-accuracy-types";
import { winsorize, median } from "./accuracy-metrics";
import { computeOverallPenalty } from "./confidence-adjustment";

const MIN_SAMPLES = 4; // Minimum samples for stable summary
const MAX_SAMPLES = 8; // Maximum samples in rolling window

const isDefinedNumber = (value: number | null | undefined): value is number =>
  value !== null && value !== undefined && Number.isFinite(value);

/**
 * Compute summary statistics from completed accuracy samples
 *
 * REASONING:
 * Aggregates last N completed samples into a summary with winsorization
 * to prevent single bad forecasts from tanking confidence scores.
 *
 * PARAMETERS:
 * - samples: Array of completed AccuracySample objects (sorted by issuedAt desc)
 * - windowSize: Number of recent samples to include (default: 8)
 *
 * RETURNS:
 * - ForecastAccuracySummary with aggregated metrics
 * - null if insufficient samples (< 4 needed for stable estimates)
 */
export function computeAccuracySummary(
  samples: AccuracySample[],
  metric: string,
  horizonDays: number,
  windowSize = MAX_SAMPLES
): ForecastAccuracySummary | null {
  // Filter to completed samples only
  const completedSamples: CompletedAccuracySample[] =
    samples.filter(isCompletedSample);

  // Check minimum sample count
  if (completedSamples.length < MIN_SAMPLES) {
    return null; // Not enough data for stable summary
  }

  // Take last N samples (most recent)
  const recentSamples = completedSamples.slice(0, windowSize);

  // Extract metrics from samples
  const mapeValues: number[] = [];
  const smapeValues: number[] = [];
  const coverageValues: number[] = [];

  for (const sample of recentSamples) {
    if (isDefinedNumber(sample.mape)) {
      mapeValues.push(sample.mape);
    }
    if (isDefinedNumber(sample.smape)) {
      smapeValues.push(sample.smape);
    }
    if (isDefinedNumber(sample.intervalCoverage)) {
      coverageValues.push(sample.intervalCoverage);
    }
  }

  // Check if we have enough valid metrics
  if (mapeValues.length < MIN_SAMPLES) {
    return null; // Not enough valid MAPE values
  }

  // Winsorize to prevent outliers from dominating
  const winsorizedMAPE = winsorize(mapeValues, 0.05, 0.95);
  const winsorizedSMAPE =
    smapeValues.length > 0 ? winsorize(smapeValues, 0.05, 0.95) : [];
  const winsorizedCoverage =
    coverageValues.length > 0 ? winsorize(coverageValues, 0.05, 0.95) : [];

  // Compute aggregated statistics
  const avgMAPE =
    winsorizedMAPE.reduce((sum, v) => sum + v, 0) / winsorizedMAPE.length;
  const avgsMAPE =
    winsorizedSMAPE.length > 0
      ? winsorizedSMAPE.reduce((sum, v) => sum + v, 0) / winsorizedSMAPE.length
      : avgMAPE; // Fallback to MAPE if sMAPE not available

  const avgCoverage =
    winsorizedCoverage.length > 0
      ? winsorizedCoverage.reduce((sum, v) => sum + v, 0) /
        winsorizedCoverage.length
      : 0.8; // Default to target if not available

  // Compute min/max/median for diagnostics
  const minMAPE = Math.min(...mapeValues);
  const maxMAPE = Math.max(...mapeValues);
  const medianMAPE = median(mapeValues);

  // Compute confidence penalty based on aggregated metrics
  const confidencePenalty = computeOverallPenalty(avgMAPE, avgCoverage);

  // Create summary object
  const summary: ForecastAccuracySummary = {
    metric,
    horizonDays,
    sampleCount: recentSamples.length,
    avgMAPE,
    avgsMAPE,
    avgCoverage,
    lastUpdated: new Date().toISOString(),
    confidencePenalty,
    minMAPE,
    maxMAPE,
    medianMAPE: medianMAPE ?? avgMAPE,
  };

  return summary;
}

/**
 * Update accuracy summary when new samples are backfilled
 *
 * REASONING:
 * Automatically recomputes summary when new actuals are backfilled.
 * Ensures confidence adjustments stay current with latest performance.
 *
 * PARAMETERS:
 * - store: AccuracyStore instance for persistence
 * - clientSlug: Client identifier
 * - metric: Metric name
 * - horizonDays: Forecast horizon
 *
 * SIDE EFFECTS:
 * - Fetches recent samples from store
 * - Computes new summary
 * - Persists updated summary to store
 *
 * RETURNS:
 * - Updated summary (or null if insufficient samples)
 */
export async function updateAccuracySummary(
  store: AccuracyStore,
  clientSlug: string,
  metric: string,
  horizonDays: number
): Promise<ForecastAccuracySummary | null> {
  // Fetch recent completed samples
  const samples = await store.list({
    clientSlug,
    metric,
    horizonDays,
    status: "complete",
  });

  // Compute new summary
  const summary = computeAccuracySummary(samples, metric, horizonDays);

  // Persist summary
  if (summary) {
    await store.saveSummary(summary, clientSlug);
  }

  return summary;
}

/**
 * Backfill actuals into pending accuracy samples
 *
 * REASONING:
 * At T+7/14/28 days, fetches actual data and updates pending samples.
 * Computes accuracy metrics and updates sample status to 'complete'.
 *
 * PARAMETERS:
 * - store: AccuracyStore instance
 * - clientSlug: Client identifier
 * - currentDate: Current date (YYYY-MM-DD)
 * - actualData: Map of metric → daily values for backfilling
 *
 * LOGIC:
 * 1. Fetch all pending samples
 * 2. For each sample, check if target window is complete
 * 3. If complete, fetch actuals and compute accuracy metrics
 * 4. Update sample status to 'complete' or 'partial'
 * 5. Trigger summary update for affected metric/horizon
 *
 * RETURNS:
 * - Number of samples updated
 */
export async function backfillActuals(
  store: AccuracyStore,
  clientSlug: string,
  currentDate: string,
  actualData: Map<string, number[]> // metric → daily values
): Promise<number> {
  // Fetch pending samples
  const pendingSamples = await store.list({
    clientSlug,
    status: "pending",
  });

  let updatedCount = 0;

  for (const sample of pendingSamples) {
    // Check if target window is complete
    const targetEndDate = new Date(sample.targetEnd);
    const current = new Date(currentDate);

    if (current < targetEndDate) {
      continue; // Not yet complete
    }

    // Fetch actuals for this sample
    const actuals = actualData.get(sample.metric);
    if (!actuals || actuals.length === 0) {
      continue; // No actuals available
    }

    // Update sample with actuals
    sample.actual = actuals;

    // Compute accuracy metrics
    const { computeAllMetrics } = await import("./accuracy-metrics");
    const metrics = computeAllMetrics(
      sample.actual,
      sample.forecastP50,
      sample.forecastP10,
      sample.forecastP90
    );

    // Update sample with computed metrics
    sample.mape = metrics.mape;
    sample.smape = metrics.smape;
    sample.pinballLossP10 = metrics.pinballLossP10;
    sample.pinballLossP50 = metrics.pinballLossP50;
    sample.pinballLossP90 = metrics.pinballLossP90;
    sample.intervalCoverage = metrics.intervalCoverage;

    // Update status
    const hasPartialData = sample.actual.length < sample.forecastP50.length;
    sample.status = hasPartialData ? "partial" : "complete";

    // Save updated sample
    await store.save(sample);
    updatedCount++;

    // Trigger summary update
    await updateAccuracySummary(
      store,
      clientSlug,
      sample.metric,
      sample.horizonDays
    );
  }

  return updatedCount;
}

/**
 * Get accuracy summary for a metric/horizon (with caching)
 *
 * REASONING:
 * Retrieves cached summary from store, computing if not available.
 * Ensures confidence adjustments always have latest accuracy data.
 *
 * PARAMETERS:
 * - store: AccuracyStore instance
 * - clientSlug: Client identifier
 * - metric: Metric name
 * - horizonDays: Forecast horizon
 *
 * RETURNS:
 * - Cached summary if available
 * - Newly computed summary if not cached
 * - null if insufficient samples
 */
export async function getOrComputeSummary(
  store: AccuracyStore,
  clientSlug: string,
  metric: string,
  horizonDays: number
): Promise<ForecastAccuracySummary | null> {
  // Try to get cached summary
  const cached = await store.getSummary(clientSlug, metric, horizonDays);

  // Check if cached summary is recent (< 24 hours old)
  if (cached) {
    const lastUpdated = new Date(cached.lastUpdated);
    const now = new Date();
    const hoursSinceUpdate =
      (now.getTime() - lastUpdated.getTime()) / (1000 * 60 * 60);

    if (hoursSinceUpdate < 24) {
      return cached; // Use cached summary
    }
  }

  // Recompute summary
  return await updateAccuracySummary(store, clientSlug, metric, horizonDays);
}
