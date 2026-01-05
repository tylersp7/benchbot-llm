/**
 * Telemetry event types tracked by the system.
 *
 * Keep in sync with BenchBot_Fixes.md remediation guidelines so downstream
 * dashboards can rely on a stable event vocabulary.
 */
export type TelemetryEvent =
  | "metric_suppressed"
  | "readiness_warning"
  | "confidence_adjusted"
  | "forecast_generated"
  | "external_fetch"
  | "cron_run"
  | "cron_error"
  | "ab_assignment";

export type TelemetryPayload = Record<string, unknown>;

const DEV_WARNING_PREFIX = "[telemetry] emit failed";

/**
 * Emit a structured telemetry event.
 *
 * Output shape (single line JSON):
 * {
 *   "evt": "metric_suppressed",
 *   "orgId": "org_123",
 *   "metric": "leads",
 *   "periodStart": "2025-01-01",
 *   "periodEnd": "2025-01-07",
 *   "severity": "block",
 *   "ts": "2025-01-07T12:34:56.789Z"
 * }
 */
export function emitTelemetry(
  evt: TelemetryEvent,
  payload: TelemetryPayload = {}
): void {
  try {
    const { evt: _ignoredEvt, ts: _ignoredTs, ...rest } = payload;

    const record = {
      evt,
      ...rest,
      ts: new Date().toISOString(),
    };

    // eslint-disable-next-line no-console
    console.log(JSON.stringify(record));
  } catch (error) {
    if (process.env.NODE_ENV !== "production") {
      // eslint-disable-next-line no-console
      console.warn(DEV_WARNING_PREFIX, error);
    }
  }
}

/**
 * Convenience function for backward compatibility
 */
export const emit = emitTelemetry;

/**
 * Emit metric suppression event
 * Called when a metric is hidden due to data quality issues
 *
 * @example
 * ```typescript
 * emitMetricSuppressed({
 *   orgId: 'org_123',
 *   metric: 'leads',
 *   periodStart: '2025-01-01',
 *   periodEnd: '2025-01-31',
 *   reason: 'low_sample_size',
 *   severity: 'block',
 * });
 * ```
 */
export function emitMetricSuppressed(params: {
  orgId: string;
  metric: string;
  periodStart: string;
  periodEnd: string;
  reason: string;
  severity?: "block" | "warn" | "info";
}): void {
  emitTelemetry("metric_suppressed", {
    orgId: params.orgId,
    metric: params.metric,
    periodStart: params.periodStart,
    periodEnd: params.periodEnd,
    reason: params.reason,
    severity: params.severity || "warn",
  });
}

/**
 * Emit confidence adjustment event
 * Called when confidence score is modified based on data quality
 *
 * @example
 * ```typescript
 * emitConfidenceAdjusted({
 *   orgId: 'org_123',
 *   metric: 'leads',
 *   baseScore: 85,
 *   adjustedScore: 75,
 *   reasons: ['low_clicks', 'anomaly_detected'],
 * });
 * ```
 */
export function emitConfidenceAdjusted(params: {
  orgId: string;
  metric: string;
  baseScore: number;
  adjustedScore: number;
  reasons: string[];
}): void {
  emitTelemetry("confidence_adjusted", {
    orgId: params.orgId,
    metric: params.metric,
    baseScore: params.baseScore,
    adjustedScore: params.adjustedScore,
    delta: params.adjustedScore - params.baseScore,
    reasons: params.reasons,
  });
}

/**
 * Emit external fetch event
 * Called when external signals are fetched from vendors
 *
 * @example
 * ```typescript
 * emitExternalFetch({
 *   orgId: 'org_123',
 *   source: 'gtrends',
 *   status: 'success',
 *   durationMs: 1250,
 *   signalCount: 5,
 * });
 * ```
 */
export function emitExternalFetch(params: {
  orgId: string;
  source: string;
  status: "success" | "error";
  durationMs: number;
  error?: string;
  signalCount?: number;
}): void {
  emitTelemetry("external_fetch", {
    orgId: params.orgId,
    source: params.source,
    status: params.status,
    durationMs: params.durationMs,
    error: params.error,
    signalCount: params.signalCount,
  });
}

/**
 * Emit cron run event
 * Called when a cron job completes
 *
 * @example
 * ```typescript
 * emitCronRun({
 *   jobName: 'external-advance',
 *   status: 'success',
 *   durationMs: 3500,
 *   processed: 12,
 * });
 * ```
 */
export function emitCronRun(params: {
  jobName: string;
  status: "success" | "error";
  durationMs: number;
  error?: string;
  processed?: number;
}): void {
  emitTelemetry("cron_run", {
    jobName: params.jobName,
    status: params.status,
    durationMs: params.durationMs,
    error: params.error,
    processed: params.processed,
  });
}

/**
 * Emit cron error event
 * Called when a cron job fails critically
 *
 * @example
 * ```typescript
 * emitCronError({
 *   jobName: 'forecast-accuracy',
 *   error: 'Database connection timeout',
 *   durationMs: 5000,
 * });
 * ```
 */
export function emitCronError(params: {
  jobName: string;
  error: string;
  durationMs?: number;
}): void {
  emitTelemetry("cron_error", {
    jobName: params.jobName,
    error: params.error,
    durationMs: params.durationMs,
    status: "error",
  });
}

/**
 * Emit readiness warning event
 * Called when data is insufficient for reliable metrics/forecasting
 *
 * @example
 * ```typescript
 * emitReadinessWarning({
 *   orgId: 'org_123',
 *   metric: 'CPL',
 *   readinessState: 'gathering',
 *   reason: 'insufficient_leads',
 *   currentValue: 2,
 *   requiredValue: 5,
 * });
 * ```
 */
export function emitReadinessWarning(params: {
  orgId: string;
  metric: string;
  readinessState: "gathering" | "limited" | "ready";
  reason: string;
  currentValue?: number;
  requiredValue?: number;
}): void {
  emitTelemetry("readiness_warning", {
    orgId: params.orgId,
    metric: params.metric,
    readinessState: params.readinessState,
    reason: params.reason,
    currentValue: params.currentValue,
    requiredValue: params.requiredValue,
  });
}

/**
 * Emit forecast generated event
 * Called when a forecast computation completes successfully
 *
 * @example
 * ```typescript
 * emitForecastGenerated({
 *   orgId: 'org_123',
 *   metric: 'leads',
 *   model: 'holt_winters',
 *   horizon: 30,
 *   confidence: 0.85,
 *   durationMs: 1250,
 * });
 * ```
 */
export function emitForecastGenerated(params: {
  orgId: string;
  metric: string;
  model: string;
  horizon: number;
  confidence: number;
  durationMs: number;
  externalSignalsUsed?: boolean;
}): void {
  emitTelemetry("forecast_generated", {
    orgId: params.orgId,
    metric: params.metric,
    model: params.model,
    horizon: params.horizon,
    confidence: params.confidence,
    durationMs: params.durationMs,
    externalSignalsUsed: params.externalSignalsUsed ?? false,
  });
}
