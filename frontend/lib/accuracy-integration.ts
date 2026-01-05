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
 * - Conditional debug logging (only in development mode)
 *
 * SECURITY:
 * - Debug logging disabled in production to prevent sensitive data exposure
 * - Input validation for clientSlug and date parameters
 */

// Conditional debug logging (only in development/debug mode)
const DEBUG_ACCURACY =
  process.env.NODE_ENV === "development" ||
  process.env.DEBUG_ACCURACY === "true";
const debugLog = (...args: unknown[]) => {
  if (DEBUG_ACCURACY) {
    // eslint-disable-next-line no-console
    console.log(...args);
  }
};

/**
 * Sanitize and validate client slug for safe storage
 *
 * REASONING:
 * Client slugs are user-generated and used as storage keys. Must prevent:
 * - LocalStorage key injection
 * - Path traversal if used in filesystem contexts
 * - XSS if rendered unsanitized
 *
 * VALIDATION:
 * - Allows only alphanumeric characters, hyphens, and underscores
 * - Max length: 60 characters
 * - Min length: 1 character after sanitization
 *
 * @throws Error if clientSlug is invalid or becomes empty after sanitization
 */
function sanitizeClientSlug(slug: string): string {
  if (typeof slug !== "string" || slug.length === 0) {
    throw new Error("Invalid clientSlug: must be non-empty string");
  }

  // Allow only alphanumeric, hyphens, underscores (max 60 chars)
  const sanitized = slug
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);

  if (sanitized.length === 0) {
    throw new Error("Invalid clientSlug: contains no valid characters");
  }

  return sanitized;
}

/**
 * Validate ISO 8601 date string (YYYY-MM-DD)
 *
 * REASONING:
 * Date strings are used in sample IDs and storage keys. Invalid dates could:
 * - Cause sample ID collisions
 * - Bypass date-based access controls
 * - Corrupt accuracy tracking data
 *
 * VALIDATION:
 * - Must match YYYY-MM-DD format
 * - Must be a valid calendar date
 * - Must not be in the future (forecasts can't be issued in future)
 *
 * @throws Error if date string is invalid or in the future
 */
function validateISODate(dateString: string): string {
  const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

  if (!ISO_DATE_REGEX.test(dateString)) {
    throw new Error(`Invalid date format: ${dateString}. Expected YYYY-MM-DD`);
  }

  const date = new Date(dateString);
  if (isNaN(date.getTime())) {
    throw new Error(`Invalid date: ${dateString}`);
  }

  // Prevent future dates (forecasts can't be issued in future)
  if (date > new Date()) {
    throw new Error(`Date cannot be in the future: ${dateString}`);
  }

  return dateString;
}

import { getServerAccuracyStore } from "./accuracy-store";
import {
  AccuracySample,
  ForecastAccuracySummary,
  ConfidenceCalibration,
  generateSampleId,
} from "./forecast-accuracy-types";
import { adjustConfidence } from "./confidence-adjustment";
import { emitConfidenceAdjusted } from "./telemetry";
import { getOrComputeSummary } from "./accuracy-aggregation";
import type { TrendProjection, ForecastingResult } from "./forecasting";
import type { MetricReliability } from "./report-dto";

type TrackedMetric = "leads" | "conversions" | "spend" | "cpl" | "cvr";
const TRACKED_METRICS: TrackedMetric[] = [
  "leads",
  "conversions",
  "spend",
  "cpl",
  "cvr",
];

const isTrackedMetric = (value: string): value is TrackedMetric =>
  TRACKED_METRICS.includes(value as TrackedMetric);

const isTrackedHorizon = (value: number): value is 7 | 14 | 28 =>
  value === 7 || value === 14 || value === 28;

const parseTrackedHorizon = (period: string): 7 | 14 | 28 | null => {
  const match = period.match(/(\d+)_day/);
  if (!match) {
    return null;
  }

  const rawValue = match[1];
  if (rawValue === undefined) {
    return null;
  }

  const parsed = Number.parseInt(rawValue, 10);
  return isTrackedHorizon(parsed) ? parsed : null;
};

type TrendProjectionWithConfidence = TrendProjection & {
  confidenceCal?: ConfidenceCalibration;
};

type ForecastingResultWithAccuracy = ForecastingResult & {
  trend_projections: TrendProjectionWithConfidence[];
  accuracy_summaries?: Record<string, ForecastAccuracySummary>;
};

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
  issuedAt: string = new Date().toISOString().slice(0, 10)
): Promise<AccuracySample[]> {
  try {
    // Validate and sanitize inputs
    const sanitizedSlug = sanitizeClientSlug(clientSlug);
    const validatedIssuedAt = validateISODate(issuedAt);

    const store = getServerAccuracyStore();
    const samples: AccuracySample[] = [];

    for (const projection of forecastingData.trend_projections) {
      const metricName = projection.metric_name.toLowerCase();

      if (!isTrackedMetric(metricName)) {
        continue;
      }

      const trackedMetric: TrackedMetric = metricName;

      // Determine horizon from period (e.g., "7_days" → 7)
      const horizonDays = parseTrackedHorizon(projection.period);
      if (!horizonDays) {
        continue;
      }

      // Calculate target window
      const issuedDate = new Date(validatedIssuedAt);
      const targetStart = validatedIssuedAt;
      const targetEndDate = new Date(
        issuedDate.getTime() + horizonDays * 24 * 60 * 60 * 1000
      );
      const targetEnd = targetEndDate.toISOString().slice(0, 10);

      // Create sample
      const sample: AccuracySample = {
        id: generateSampleId(
          sanitizedSlug,
          trackedMetric,
          horizonDays,
          validatedIssuedAt
        ),
        clientSlug: sanitizedSlug,
        metric: trackedMetric,
        horizonDays,
        issuedAt: validatedIssuedAt,
        targetStart,
        targetEnd,
        forecastP50: projection.quantiles?.p50 ?? projection.projected_values,
        actual: [], // Will be backfilled later
        status: "pending",
      };

      if (projection.quantiles?.p10) {
        sample.forecastP10 = projection.quantiles.p10;
      }

      if (projection.quantiles?.p90) {
        sample.forecastP90 = projection.quantiles.p90;
      }

      await store.save(sample);
      samples.push(sample);

      debugLog(`[Accuracy] Created pending sample: ${sample.id}`);
    }

    return samples;
  } catch (error) {
    debugLog("[Accuracy] Error creating pending samples:", error);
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
    // Validate and sanitize clientSlug
    const sanitizedSlug = sanitizeClientSlug(clientSlug);

    const store = getServerAccuracyStore();
    const summaries: Record<string, ForecastAccuracySummary> = {};

    for (const projection of forecastingData.trend_projections) {
      const metricName = projection.metric_name.toLowerCase();

      if (!isTrackedMetric(metricName)) {
        continue;
      }

      // Determine horizon
      const horizonDays = parseTrackedHorizon(projection.period);
      if (!horizonDays) {
        continue;
      }

      // Fetch or compute summary
      const summary = await getOrComputeSummary(
        store,
        sanitizedSlug,
        metricName,
        horizonDays
      );

      if (summary) {
        const key = `${metricName}_${horizonDays}`;
        summaries[key] = summary;

        debugLog(
          `[Accuracy] Retrieved summary for ${key}: MAPE=${summary.avgMAPE.toFixed(3)}, samples=${summary.sampleCount}`
        );
      }
    }

    return summaries;
  } catch (error) {
    debugLog("[Accuracy] Error retrieving summaries:", error);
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
  metricReliability?: Record<string, MetricReliability>,
  orgId?: string
): TrendProjectionWithConfidence[] {
  try {
    for (const projection of projections) {
      const metricName = projection.metric_name.toLowerCase();

      // Determine horizon
      const horizonDays = parseTrackedHorizon(projection.period);
      if (!horizonDays) {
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
      const projectionWithCal = projection as TrendProjectionWithConfidence;
      projectionWithCal.confidenceCal = calibration;

      debugLog(
        `[Accuracy] Adjusted ${projection.metric_name} ${horizonDays}d confidence: ` +
          `${baseScore} → ${calibration.adjustedScore} (penalty: ${(calibration.penalty * 100).toFixed(1)}%)`
      );

      // Emit telemetry when confidence is actually adjusted
      if (orgId && calibration.penalty > 0) {
        const reasons: string[] = [];
        if (calibration.mapePenalty > 0) reasons.push("forecast_error");
        if (calibration.coveragePenalty > 0) reasons.push("interval_coverage");
        if (calibration.reliabilityCapped) reasons.push("reliability_cap");

        emitConfidenceAdjusted({
          orgId,
          metric: projection.metric_name,
          baseScore,
          adjustedScore: calibration.adjustedScore,
          reasons,
        });
      }
    }

    return projections as TrendProjectionWithConfidence[];
  } catch (error) {
    debugLog("[Accuracy] Error applying adjustments:", error);
    return projections as TrendProjectionWithConfidence[]; // Graceful degradation - return unmodified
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
): Promise<ForecastingResultWithAccuracy> {
  try {
    // Validate and sanitize inputs (validates in called functions, but check once here for logging)
    const sanitizedSlug = sanitizeClientSlug(clientSlug);
    debugLog(`[Accuracy] Starting accuracy integration for ${sanitizedSlug}`);

    // Step 1: Create pending samples for this forecast
    const samples = await createPendingAccuracySamples(
      clientSlug,
      forecastingData,
      issuedAt
    );
    debugLog(`[Accuracy] Created ${samples.length} pending samples`);

    // Step 2: Retrieve accuracy summaries
    const summaries = await getAccuracySummaries(clientSlug, forecastingData);
    debugLog(
      `[Accuracy] Retrieved ${Object.keys(summaries).length} accuracy summaries`
    );

    // Step 3: Apply accuracy adjustments to forecast confidence
    const enhancedForecast = forecastingData as ForecastingResultWithAccuracy;

    if (Object.keys(summaries).length > 0) {
      enhancedForecast.trend_projections = applyAccuracyAdjustments(
        enhancedForecast.trend_projections,
        summaries,
        metricReliability,
        sanitizedSlug // Pass orgId for telemetry
      );
    }

    // Step 4: Attach summaries to forecasting result for UI display
    enhancedForecast.accuracy_summaries = summaries;

    debugLog(`[Accuracy] Accuracy integration complete`);
    return enhancedForecast;
  } catch (error) {
    debugLog("[Accuracy] Accuracy integration failed:", error);
    // Graceful degradation - return original forecasting data
    return forecastingData as ForecastingResultWithAccuracy;
  }
}
