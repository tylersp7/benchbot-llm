/**
 * Next.js Instrumentation Hook
 *
 * This file runs at server startup BEFORE the server-only module boundary is established.
 * It's the correct place to initialize Sentry and other monitoring tools.
 *
 * FEATURES:
 * - Release tracking: Tags errors with git SHA for deployment correlation
 * - Environment detection: Automatically picks up Vercel environment
 * - Sample rate configuration: Configurable via environment variables
 *
 * See: https://nextjs.org/docs/app/building-your-application/optimizing/instrumentation
 */

/**
 * Get the current release version for Sentry.
 * Priority: SENTRY_RELEASE > VERCEL_GIT_COMMIT_SHA > APP_VERSION
 *
 * This enables:
 * - Correlating errors to specific deployments
 * - Tracking error rates per release
 * - Source map association (when SENTRY_AUTH_TOKEN is configured)
 */
function getRelease(): string | undefined {
  // Explicit release override
  if (process.env.SENTRY_RELEASE) {
    return process.env.SENTRY_RELEASE;
  }

  // Vercel provides git commit SHA automatically
  if (process.env.VERCEL_GIT_COMMIT_SHA) {
    return `benchbot@${process.env.VERCEL_GIT_COMMIT_SHA.substring(0, 8)}`;
  }

  // Fallback to app version
  if (process.env.npm_package_version || process.env.NEXT_PUBLIC_APP_VERSION) {
    return `benchbot@${process.env.npm_package_version || process.env.NEXT_PUBLIC_APP_VERSION}`;
  }

  return undefined;
}

export async function register() {
  // Only run on server
  if (process.env.NEXT_RUNTIME === "nodejs") {
    // Import Sentry dynamically to avoid client bundle inclusion
    const Sentry = await import("@sentry/nextjs");

    const clampRate = (value: string | undefined, fallback: number): number => {
      const parsed = Number.parseFloat(value ?? "");
      if (!Number.isFinite(parsed)) {
        return fallback;
      }
      return Math.min(Math.max(parsed, 0), 1);
    };

    const pickRate = (key: string, fallback: number): number =>
      clampRate(process.env[key], fallback);

    const dsn = process.env.SENTRY_DSN ?? process.env.NEXT_PUBLIC_SENTRY_DSN;
    const release = getRelease();

    Sentry.init({
      dsn,
      enabled: Boolean(dsn),
      release,
      environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV,
      tracesSampleRate: pickRate("SENTRY_TRACES_SAMPLE_RATE", 0.1),
      profilesSampleRate: pickRate("SENTRY_PROFILES_SAMPLE_RATE", 0),
      debug: process.env.SENTRY_DEBUG === "true",

      // Set deployment context for better error grouping
      initialScope: scope => {
        if (process.env.VERCEL_GIT_COMMIT_SHA) {
          scope.setTag(
            "commit",
            process.env.VERCEL_GIT_COMMIT_SHA.substring(0, 8)
          );
        }
        if (process.env.VERCEL_GIT_COMMIT_REF) {
          scope.setTag("branch", process.env.VERCEL_GIT_COMMIT_REF);
        }
        if (process.env.VERCEL_REGION) {
          scope.setTag("region", process.env.VERCEL_REGION);
        }
        return scope;
      },
    });

    console.log(
      `[Instrumentation] Sentry initialized (release: ${release ?? "unset"})`
    );
  }
}

export function onRequestError(error: any) {
  // You can implement your custom error handling here. This is a good place to log
  // the error, or send it to your observability tool.
  console.error(error);
}
