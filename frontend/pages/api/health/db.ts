import type { NextApiRequest, NextApiResponse } from "next";
import { withPgClient } from "../../../lib/db/client";

type DbHealthResponse = {
  ok: boolean;
  status: "healthy" | "degraded" | "down";
  latencyMs?: number;
  error?: string;
};

export default async function handler(
  _req: NextApiRequest,
  res: NextApiResponse<DbHealthResponse>
) {
  const start = Date.now();

  try {
    await withPgClient(async client => {
      await client.query("SELECT 1");
    });

    const latency = Date.now() - start;
    const degraded = latency > 200;

    res.status(degraded ? 503 : 200).json({
      ok: true,
      status: degraded ? "degraded" : "healthy",
      latencyMs: latency,
    });
  } catch (error) {
    res.status(503).json({
      ok: false,
      status: "down",
      error: error instanceof Error ? error.message : String(error),
    });
  }
}
