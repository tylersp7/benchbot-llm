import type { NextApiRequest, NextApiResponse } from "next";
import * as Sentry from "@sentry/nextjs";

interface ObservabilityStatus {
  sentry: {
    configured: boolean;
    attempted: boolean;
    eventId: string | null;
  };
  trackjs: {
    configured: boolean;
  };
  message?: string;
}

const tokenHeader = "x-observability-token";

const isAuthorized = (req: NextApiRequest): boolean => {
  const token = process.env.OBSERVABILITY_SELF_TEST_TOKEN;

  if (!token) {
    return true;
  }

  const headerValue = req.headers[tokenHeader] ?? req.query.token;

  if (Array.isArray(headerValue)) {
    return headerValue.includes(token);
  }

  return headerValue === token;
};

const handler = async (
  req: NextApiRequest,
  res: NextApiResponse<ObservabilityStatus>
) => {
  if (!isAuthorized(req)) {
    return res.status(401).json({
      sentry: {
        configured: Boolean(
          process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN
        ),
        attempted: false,
        eventId: null,
      },
      trackjs: {
        configured: Boolean(process.env.NEXT_PUBLIC_TRACKJS_TOKEN),
      },
      message:
        "Unauthorized – provide OBSERVABILITY_SELF_TEST_TOKEN via query or header.",
    });
  }

  const shouldSend =
    req.method === "POST" ||
    req.query.send === "1" ||
    req.query.send === "true";
  const hasSentryDsn = Boolean(
    process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN
  );

  let eventId: string | null = null;

  if (shouldSend && hasSentryDsn) {
    eventId = Sentry.captureMessage("Observability self-test (server)");
    await Sentry.flush(2000);
  }

  return res.status(200).json({
    sentry: {
      configured: hasSentryDsn,
      attempted: shouldSend && hasSentryDsn,
      eventId,
    },
    trackjs: {
      configured: Boolean(process.env.NEXT_PUBLIC_TRACKJS_TOKEN),
    },
    message: shouldSend
      ? "Triggered Sentry capture when configured; TrackJS must be invoked from the browser console."
      : "Pass ?send=1 or POST to trigger a Sentry test event. TrackJS can be exercised via window.TrackJS.track('message').",
  });
};

export default handler;
