type TelemetryEvent =
  | "metric_suppressed"
  | "readiness_warning"
  | "confidence_adjusted";

type TelemetryProps = Record<string, unknown>;

const DEFAULT_SOURCE = "reporting-api";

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
