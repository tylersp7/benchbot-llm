/**
 * Forecast Accuracy Integration Layer
 *
 * REASONING:
 * Provides clean integration between the generate-report.ts API
 * and the forecast accuracy tracking system. Handles:
 * - Persisting accuracy samples when forecasts are created
 * - Retrieving accuracy summaries for confidence adjustment
 * - Applying accuracy-based confidence adjustments to forecasts
 *
 * DESIGN DECISIONS:
 * - Separate module for clean separation of concerns
 * - Async/await for all storage operations
 * - Graceful degradation if accuracy tracking fails
 * - Server-side only (uses InMemoryAccuracyStore)
 */

import { getServerAccuracyStore } from './accuracy-store';
import { AccuracySample, ForecastAccuracySummary, generateSampleId } from './forecast-accuracy-types';
import { adjustConfidence } from './confidence-adjustment';
import { getOrComputeSummary } from './accuracy-aggregation';
import type { TrendProjection, ForecastingResult } from './forecasting';
import type { MetricReliability } from './report-dto';

/**
 * Create pending accuracy samples from forecast projections
 *
 * REASONING:
 * When forecasts are generated, we persist them as "pending" samples.
 * At T+7/14/28 days, these will be backfilled with actuals to compute accuracy.
 *
 * PARAMETERS:
 * - clientSlug: Client identifier
 * - forecastingData: Complete forecasting result from ForecastingService
 * - issuedAt: ISO date when forecast was issued
 *
 * RETURNS:
 * - Array of created AccuracySample objects
 * - Empty array if forecasting data is invalid
 */
export async function createPendingAccuracySamples(
  clientSlug: string,
  forecastingData: ForecastingResult,
  issuedAt: string = new Date().toISOString().split('T')[0]
): Promise<AccuracySample[]> {
  try {
    const store = getServerAccuracyStore();
    const samples: AccuracySample[] = [];

    // Only track specific metrics from the spec
    const trackedMetrics: Array<'leads' | 'conversions' | 'spend' | 'cpl' | 'cvr'> = [
      'leads',
      'conversions',
      'spend',
      'cpl',
      'cvr',
    ];

    for (const projection of forecastingData.trend_projections) {
      const metricName = projection.metric_name.toLowerCase();

      // Only track specified metrics
      if (!trackedMetrics.includes(metricName as any)) {
        continue;
      }

      // Determine horizon from period (e.g., "7_days" → 7)
      const horizonMatch = projection.period.match(/(\d+)_day/);
      const horizonDays = horizonMatch ? parseInt(horizonMatch[1], 10) : null;

      // Only track 7, 14, 28 day horizons
      if (![7, 14, 28].includes(horizonDays!)) {
        continue;
      }

      // Calculate target window
      const issuedDate = new Date(issuedAt);
      const targetStart = issuedAt;
      const targetEnd = new Date(issuedDate.getTime() + horizonDays! * 24 * 60 * 60 * 1000)
        .toISOString()
        .split('T')[0];

      // Create sample
      const sample: AccuracySample = {
        id: generateSampleId(clientSlug, metricName as any, horizonDays as any, issuedAt),
        clientSlug,
        metric: metricName as any,
        horizonDays: horizonDays as any,
        issuedAt,
        targetStart,
        targetEnd,
        forecastP50: projection.quantiles?.p50 || projection.projected_values,
        forecastP10: projection.quantiles?.p10,
        forecastP90: projection.quantiles?.p90,
        actual: [], // Will be backfilled later
        status: 'pending',
      };

      await store.save(sample);
      samples.push(sample);

      console.log(`[Accuracy] Created pending sample: ${sample.id}`);
    }

    return samples;
  } catch (error) {
    console.error('[Accuracy] Error creating pending samples:', error);
    return []; // Graceful degradation
  }
}

/**
 * Retrieve accuracy summaries for all forecasted metrics
 *
 * REASONING:
 * Fetches accuracy summaries for confidence adjustment.
 * Returns map of metric → summary for easy lookup.
 *
 * PARAMETERS:
 * - clientSlug: Client identifier
 * - forecastingData: Forecasting result to extract metrics from
 *
 * RETURNS:
 * - Map of metric_horizonDays → ForecastAccuracySummary
 * - Empty map if no summaries available
 */
export async function getAccuracySummaries(
  clientSlug: string,
  forecastingData: ForecastingResult
): Promise<Record<string, ForecastAccuracySummary>> {
  try {
    const store = getServerAccuracyStore();
    const summaries: Record<string, ForecastAccuracySummary> = {};

    const trackedMetrics = ['leads', 'conversions', 'spend', 'cpl', 'cvr'];

    for (const projection of forecastingData.trend_projections) {
      const metricName = projection.metric_name.toLowerCase();

      if (!trackedMetrics.includes(metricName)) {
        continue;
      }

      // Determine horizon
      const horizonMatch = projection.period.match(/(\d+)_day/);
      const horizonDays = horizonMatch ? parseInt(horizonMatch[1], 10) : null;

      if (![7, 14, 28].includes(horizonDays!)) {
        continue;
      }

      // Fetch or compute summary
      const summary = await getOrComputeSummary(store, clientSlug, metricName, horizonDays!);

      if (summary) {
        const key = `${metricName}_${horizonDays}`;
        summaries[key] = summary;

        console.log(`[Accuracy] Retrieved summary for ${key}: MAPE=${summary.avgMAPE.toFixed(3)}, samples=${summary.sampleCount}`);
      }
    }

    return summaries;
  } catch (error) {
    console.error('[Accuracy] Error retrieving summaries:', error);
    return {}; // Graceful degradation
  }
}

/**
 * Apply accuracy-based confidence adjustment to forecast projections
 *
 * REASONING:
 * Uses historical accuracy to adjust forecast confidence scores.
 * Integrates with reliability warnings to prevent double-penalization.
 *
 * PARAMETERS:
 * - projections: Array of TrendProjection objects from forecasting
 * - accuracySummaries: Map of metric_horizonDays → summary
 * - metricReliability: Map of metric → reliability assessment
 *
 * RETURNS:
 * - Modified projections array with adjusted confidence scores
 *
 * SIDE EFFECTS:
 * - Modifies projection.confidence and adds projection.confidenceCal
 */
export function applyAccuracyAdjustments(
  projections: TrendProjection[],
  accuracySummaries: Record<string, ForecastAccuracySummary>,
  metricReliability?: Record<string, MetricReliability>
): TrendProjection[] {
  try {
    for (const projection of projections) {
      const metricName = projection.metric_name.toLowerCase();

      // Determine horizon
      const horizonMatch = projection.period.match(/(\d+)_day/);
      const horizonDays = horizonMatch ? parseInt(horizonMatch[1], 10) : null;

      if (!horizonDays || ![7, 14, 28].includes(horizonDays)) {
        continue;
      }

      // Get accuracy summary
      const key = `${metricName}_${horizonDays}`;
      const summary = accuracySummaries[key];

      if (!summary) {
        // No accuracy history yet - keep base confidence
        continue;
      }

      // Get reliability warnings for this metric
      const reliability = metricReliability?.[projection.metric_name];
      const warnings = reliability?.reasons.map(r => r.code) || [];

      // Apply accuracy adjustment
      const baseScore = Math.round(projection.confidence * 100);
      const calibration = adjustConfidence(baseScore, summary, warnings);

      // Update projection confidence
      projection.confidence = calibration.adjustedScore / 100;

      // Store calibration details for UI display
      (projection as any).confidenceCal = calibration;

      console.log(
        `[Accuracy] Adjusted ${projection.metric_name} ${horizonDays}d confidence: ` +
          `${baseScore} → ${calibration.adjustedScore} (penalty: ${(calibration.penalty * 100).toFixed(1)}%)`
      );
    }

    return projections;
  } catch (error) {
    console.error('[Accuracy] Error applying adjustments:', error);
    return projections; // Graceful degradation - return unmodified
  }
}

/**
 * Complete accuracy integration for generate-report.ts
 *
 * REASONING:
 * Single function to handle all accuracy tracking operations:
 * 1. Create pending samples for new forecasts
 * 2. Retrieve accuracy summaries for confidence adjustment
 * 3. Apply accuracy-based confidence adjustments
 *
 * PARAMETERS:
 * - clientSlug: Client identifier
 * - forecastingData: Complete forecasting result
 * - metricReliability: Optional reliability assessment
 * - issuedAt: Optional ISO date (defaults to today)
 *
 * RETURNS:
 * - Modified forecasting data with adjusted confidence scores
 * - accuracy_summaries field added to forecasting data
 *
 * USAGE:
 * ```typescript
 * // In generate-report.ts after forecasting:
 * if (forecastingData) {
 *   forecastingData = await integrateAccuracyTracking(
 *     clientSlug,
 *     forecastingData,
 *     metricReliability
 *   );
 * }
 * ```
 */
export async function integrateAccuracyTracking(
  clientSlug: string,
  forecastingData: ForecastingResult,
  metricReliability?: Record<string, MetricReliability>,
  issuedAt?: string
): Promise<ForecastingResult> {
  try {
    console.log(`[Accuracy] Starting accuracy integration for ${clientSlug}`);

    // Step 1: Create pending samples for this forecast
    const samples = await createPendingAccuracySamples(clientSlug, forecastingData, issuedAt);
    console.log(`[Accuracy] Created ${samples.length} pending samples`);

    // Step 2: Retrieve accuracy summaries
    const summaries = await getAccuracySummaries(clientSlug, forecastingData);
    console.log(`[Accuracy] Retrieved ${Object.keys(summaries).length} accuracy summaries`);

    // Step 3: Apply accuracy adjustments to forecast confidence
    if (Object.keys(summaries).length > 0) {
      applyAccuracyAdjustments(
        forecastingData.trend_projections,
        summaries,
        metricReliability
      );
    }

    // Step 4: Attach summaries to forecasting result for UI display
    (forecastingData as any).accuracy_summaries = summaries;

    console.log(`[Accuracy] Accuracy integration complete`);
    return forecastingData;
  } catch (error) {
    console.error('[Accuracy] Accuracy integration failed:', error);
    // Graceful degradation - return original forecasting data
    return forecastingData;
  }
}
