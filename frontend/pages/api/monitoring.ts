import type { NextApiRequest, NextApiResponse } from "next";
import { createLogger } from "../../lib/logger";

const logger = createLogger();
logger.setContext("route", "api/monitoring");

export const config = {
  api: {
    bodyParser: false,
    externalResolver: true, // Indicates that this route is handled by an external resolver (like a proxy)
  },
};

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    const envelope = await streamToString(req);
    const pieces = envelope.split("\n");

    let header;
    try {
      header = JSON.parse(pieces[0]);
    } catch (e) {
      logger.error(
        "Failed to parse Sentry envelope header",
        e instanceof Error ? e : undefined
      );
      return res
        .status(400)
        .json({ status: "error", message: "Invalid envelope header" });
    }

    const { dsn } = header;

    if (!dsn) {
      logger.error("Missing DSN in Sentry envelope");
      return res.status(400).json({ status: "error", message: "Missing DSN" });
    }

    const { host, pathname } = new URL(dsn);

    if (!host) {
      throw new Error("Invalid DSN Host");
    }

    const projectId = pathname?.endsWith("/")
      ? pathname.slice(0, -1)
      : pathname;
    const sentryUrl = `https://${host}/api${projectId}/envelope/`;

    const response = await fetch(sentryUrl, {
      method: "POST",
      body: envelope,
    });

    if (!response.ok) {
      logger.error(
        `Sentry upstream error: ${response.status} ${response.statusText}`
      );
    }

    const data = await response.json();
    return res.status(response.status).json(data);
  } catch (e) {
    logger.error(
      "Error in monitoring tunnel",
      e instanceof Error ? e : undefined
    );
    return res
      .status(400)
      .json({ status: "error", message: "Invalid request" });
  }
}

// Helper to read stream
function streamToString(stream: any): Promise<string> {
  const chunks: Buffer[] = [];
  return new Promise((resolve, reject) => {
    stream.on("data", (chunk: Buffer) => chunks.push(chunk));
    stream.on("error", (err: any) => reject(err));
    stream.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
  });
}
