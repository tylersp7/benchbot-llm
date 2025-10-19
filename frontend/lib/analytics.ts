type AnalyticsPayload = Record<string, unknown>;

declare global {
  interface Window {
    analytics?: {
      track?: (event: string, props?: AnalyticsPayload) => void;
    };
  }
}

export const track = (event: string, props: AnalyticsPayload = {}): void => {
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
  event: string,
  props: AnalyticsPayload = {}
): void => {
  try {
    const payload = {
      event,
      props,
      timestamp: new Date().toISOString(),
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
