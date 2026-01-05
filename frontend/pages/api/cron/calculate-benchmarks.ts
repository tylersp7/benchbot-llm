import type { NextApiRequest, NextApiResponse } from "next";
import { calculateBenchmarks } from "@/lib/server/benchmarks";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  // 1. Authenticate the cron request
  const authHeader = req.headers.authorization;
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const start = Date.now();
    const rowsAffected = await calculateBenchmarks();
    const duration = Date.now() - start;

    return res.status(200).json({
      ok: true,
      rows_affected: rowsAffected,
      duration_ms: duration,
    });
  } catch (error) {
    console.error("[cron/calculate-benchmarks] failed", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return res.status(500).json({ error: message });
  }
}
