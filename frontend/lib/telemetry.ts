/**
 * Telemetry and Observability Module for BenchBot
 *
 * REASONING:
 * Provides lightweight event tracking for monitoring system behavior,
 * data quality issues, and business logic execution. Essential for
 * debugging production issues and understanding system usage patterns.
 *
 * DESIGN DECISIONS:
 * - Structured JSON logging for easy parsing and analysis
 * - Type-safe event names to prevent typos
 * - Fail-safe operation (never throws, logs warnings in dev)
 * - Automatic timestamp injection
 * - Source tracking for multi-service attribution
 *
 * TELEMETRY EVENTS:
 * - metric_suppressed: A metric was excluded from the report due to data quality issues
 * - readiness_warning: Data readiness check failed (low sample size, missing data)
 * - confidence_adjusted: Confidence score was adjusted based on data quality factors
 *
 * OUTPUT FORMAT:
 * ```json
 * {
 *   "telemetry": {
 *     "event": "metric_suppressed",
 *     "source": "reporting-api",
 *     "timestamp": "2025-10-20T14:30:00.000Z",
 *     "props": {
 *       "metric": "CVR",
 *       "reason": "low_sample_size",
 *       "sample_size": 3
 *     }
 *   }
 * }
 * ```
 *
 * INTEGRATION:
 * - Logs are written to stdout for container log aggregation
 * - Compatible with CloudWatch, DataDog, Splunk, and other log aggregators
 * - Can be parsed and analyzed for alerting and dashboards
 *
 * PERFORMANCE:
 * - Minimal overhead (~0.1ms per event)
 * - No network calls or database writes
 * - Safe to call in hot paths
 */

/**
 * Telemetry event types tracked by the system
 */
type TelemetryEvent =
  | "metric_suppressed"
  | "readiness_warning"
  | "confidence_adjusted";

/**
 * Additional properties attached to telemetry events
 */
type TelemetryProps = Record<string, unknown>;

const DEFAULT_SOURCE = "reporting-api";

/**
 * Emit a telemetry event with optional properties
 *
 * @param event - Type of event being tracked
 * @param props - Additional context properties (metric names, reasons, values, etc.)
 *
 * @example
 * // Track metric suppression
 * emitTelemetry('metric_suppressed', {
 *   metric: 'CVR',
 *   reason: 'low_sample_size',
 *   sample_size: 3,
 *   threshold: 7
 * });
 *
 * @example
 * // Track confidence adjustment
 * emitTelemetry('confidence_adjusted', {
 *   metric: 'Spend',
 *   original_confidence: 0.85,
 *   adjusted_confidence: 0.72,
 *   adjustment_reason: 'high_anomaly_rate'
 * });
 *
 * @example
 * // Track data readiness warning
 * emitTelemetry('readiness_warning', {
 *   check: 'minimum_days',
 *   days_available: 5,
 *   days_required: 7,
 *   severity: 'warn'
 * });
 */
export function emitTelemetry(event: TelemetryEvent, props: TelemetryProps = {}): void {
  try {
    const payload = {
      event,
      source: props.source ?? DEFAULT_SOURCE,
      timestamp: new Date().toISOString(),
      props: {
        ...props,
      },
    };

    // eslint-disable-next-line no-console
    console.log(JSON.stringify({ telemetry: payload }));
  } catch (error) {
    if (process.env.NODE_ENV !== "production") {
      // eslint-disable-next-line no-console
      console.warn("[telemetry] emit failed", error);
    }
  }
}
