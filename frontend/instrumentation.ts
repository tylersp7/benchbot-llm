/**
 * Next.js Instrumentation Hook
 *
 * This file runs at server startup BEFORE the server-only module boundary is established.
 * It's the correct place to initialize Sentry and other monitoring tools.
 *
 * See: https://nextjs.org/docs/app/building-your-application/optimizing/instrumentation
 */

export async function register() {
  // Only run on server
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    // Import Sentry dynamically to avoid client bundle inclusion
    const Sentry = await import('@sentry/nextjs');

    const clampRate = (value: string | undefined, fallback: number): number => {
      const parsed = Number.parseFloat(value ?? '');
      if (!Number.isFinite(parsed)) {
        return fallback;
      }
      return Math.min(Math.max(parsed, 0), 1);
    };

    const pickRate = (key: string, fallback: number): number =>
      clampRate(process.env[key], fallback);

    const dsn = process.env.SENTRY_DSN ?? process.env.NEXT_PUBLIC_SENTRY_DSN;

    Sentry.init({
      dsn,
      enabled: Boolean(dsn),
      environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV,
      tracesSampleRate: pickRate('SENTRY_TRACES_SAMPLE_RATE', 0.1),
      profilesSampleRate: pickRate('SENTRY_PROFILES_SAMPLE_RATE', 0),
      debug: process.env.SENTRY_DEBUG === 'true',
    });

    console.log('[Instrumentation] Sentry initialized for server runtime');
  }
}

export function onRequestError(error: any) {
  // You can implement your custom error handling here. This is a good place to log
  // the error, or send it to your observability tool.
  console.error(error);
}
