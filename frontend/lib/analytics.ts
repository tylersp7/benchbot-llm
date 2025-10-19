export type AnalyticsEvent =
  | "csv_upload_started"
  | "csv_upload_failed"
  | "csv_upload_succeeded"
  | "ingest_committed"
  | "forecast_runs_issued"
  | "report_snapshot_succeeded"
  | "report_snapshot_failed"
  | "job_duration_observed";

type AnalyticsPayload = Record<string, unknown>;

declare global {
  interface Window {
    analytics?: {
      track?: (event: AnalyticsEvent, props?: AnalyticsPayload) => void;
    };
  }
}

export const track = (event: AnalyticsEvent, props: AnalyticsPayload = {}): void => {
  if (typeof window === "undefined") return;
  try {
    window.analytics?.track?.(event, props);
  } catch (error) {
    if (process.env.NODE_ENV !== "production") {
      // eslint-disable-next-line no-console
      console.warn("[analytics] client track failed", error);
    }
  }
};

export const trackServerEvent = (
  event: AnalyticsEvent,
  props: AnalyticsPayload = {}
): void => {
  try {
    const payload = {
      event,
      timestamp: new Date().toISOString(),
      props: {
        ...props,
        timestamp: (props.timestamp as string | undefined) ?? new Date().toISOString(),
      },
    };
    // eslint-disable-next-line no-console
    console.log(JSON.stringify({ analytics: payload }));
  } catch (error) {
    if (process.env.NODE_ENV !== "production") {
      // eslint-disable-next-line no-console
      console.warn("[analytics] server track failed", error);
    }
  }
};
