import * as Sentry from "@sentry/nextjs";

declare global {
  interface Window {
    Sentry?: typeof Sentry;
  }
}

const clampRate = (value: string | undefined, fallback: number): number => {
  const parsed = Number.parseFloat(value ?? "");
  if (!Number.isFinite(parsed)) {
    return fallback;
  }
  return Math.min(Math.max(parsed, 0), 1);
};

const pickRate = (key: string, fallback: number): number =>
  clampRate(process.env[key], fallback);

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
const tracesSampleRate = pickRate("NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE", 0.1);
const replaysSessionSampleRate = pickRate(
  "NEXT_PUBLIC_SENTRY_REPLAYS_SESSION_SAMPLE_RATE",
  0
);
const replaysOnErrorSampleRate = pickRate(
  "NEXT_PUBLIC_SENTRY_REPLAYS_ON_ERROR_SAMPLE_RATE",
  1
);

if (!dsn && process.env.NODE_ENV !== "production") {
  // eslint-disable-next-line no-console -- surfaced only for observability configuration feedback
  console.warn(
    "[observability] Sentry disabled – set NEXT_PUBLIC_SENTRY_DSN to enable."
  );
}

const isReplayEnabled =
  replaysSessionSampleRate > 0 || replaysOnErrorSampleRate > 0;

Sentry.init({
  ...(dsn ? { dsn } : {}),
  enabled: Boolean(dsn),
  environment: process.env.NEXT_PUBLIC_VERCEL_ENV ?? process.env.NODE_ENV,
  tracesSampleRate,
  replaysSessionSampleRate,
  replaysOnErrorSampleRate,
  debug: process.env.NEXT_PUBLIC_SENTRY_DEBUG === "true",
  integrations: isReplayEnabled
    ? [
        Sentry.replayIntegration({
          maskAllText: true,
          blockAllMedia: true,
        }),
      ]
    : [],
  tunnel: "/api/monitoring",
});

if (typeof window !== "undefined") {
  window.Sentry = Sentry;
}

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
