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
export function emitTelemetry(evt: TelemetryEvent, payload: TelemetryPayload = {}): void {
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
