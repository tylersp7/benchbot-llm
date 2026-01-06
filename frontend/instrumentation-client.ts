/**
 * Client-side Sentry Instrumentation
 *
 * FEATURES:
 * - Release tracking: Tags errors with git SHA for deployment correlation
 * - Session replay: Captures user sessions on errors
 * - Tunnel mode: Bypasses ad blockers via /api/monitoring proxy
 */
import type * as SentryTypes from "@sentry/nextjs";

declare global {
  interface Window {
    Sentry?: typeof import("@sentry/nextjs");
  }
}

/**
 * Get the current release version for Sentry (client-side).
 * Uses NEXT_PUBLIC_ prefixed vars that are available at build time.
 */
function getRelease(): string | undefined {
  // Vercel injects this at build time
  if (process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA) {
    return `benchbot@${process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA.substring(0, 8)}`;
  }

  // Fallback to app version
  if (process.env.NEXT_PUBLIC_APP_VERSION) {
    return `benchbot@${process.env.NEXT_PUBLIC_APP_VERSION}`;
  }

  return undefined;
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
const release = getRelease();
const tracesSampleRate = pickRate("NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE", 0.1);
const replayEnabled =
  process.env.NEXT_PUBLIC_SENTRY_ENABLE_REPLAY === "true";
const replaysSessionSampleRate = replayEnabled
  ? pickRate("NEXT_PUBLIC_SENTRY_REPLAYS_SESSION_SAMPLE_RATE", 0)
  : 0;
const replaysOnErrorSampleRate = replayEnabled
  ? pickRate("NEXT_PUBLIC_SENTRY_REPLAYS_ON_ERROR_SAMPLE_RATE", 0)
  : 0;

if (!dsn && process.env.NODE_ENV !== "production") {
  // eslint-disable-next-line no-console -- surfaced only for observability configuration feedback
  console.warn(
    "[observability] Sentry disabled – set NEXT_PUBLIC_SENTRY_DSN to enable."
  );
}

const isReplayEnabled =
  replayEnabled &&
  (replaysSessionSampleRate > 0 || replaysOnErrorSampleRate > 0);

let captureRouterTransitionStart:
  | typeof SentryTypes.captureRouterTransitionStart
  | undefined;

const initSentry = async () => {
  if (!dsn) {
    return;
  }

  const Sentry = await import("@sentry/nextjs");
  const integrations: unknown[] = [];

  if (isReplayEnabled) {
    try {
      const { replayIntegration } = await import("@sentry/replay");
      integrations.push(
        replayIntegration({
          maskAllText: true,
          blockAllMedia: true,
        })
      );
    } catch (error) {
      if (process.env.NODE_ENV !== "production") {
        // eslint-disable-next-line no-console -- surfaced only for observability configuration feedback
        console.warn("[observability] Sentry replay disabled.", error);
      }
    }
  }

  Sentry.init({
    dsn,
    enabled: true,
    release,
    environment: process.env.NEXT_PUBLIC_VERCEL_ENV ?? process.env.NODE_ENV,
    tracesSampleRate,
    replaysSessionSampleRate,
    replaysOnErrorSampleRate,
    debug: process.env.NEXT_PUBLIC_SENTRY_DEBUG === "true",
    integrations,
    tunnel: "/api/monitoring",

    // Set deployment context tags
    initialScope: scope => {
      if (process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA) {
        scope.setTag(
          "commit",
          process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA.substring(0, 8)
        );
      }
      if (process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_REF) {
        scope.setTag("branch", process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_REF);
      }
      return scope;
    },
  });

  if (typeof window !== "undefined") {
    window.Sentry = Sentry;
  }

  captureRouterTransitionStart = Sentry.captureRouterTransitionStart;
};

void initSentry();

export const onRouterTransitionStart: typeof SentryTypes.captureRouterTransitionStart =
  (...args) => captureRouterTransitionStart?.(...args);
