import type { NextApiRequest, NextApiResponse } from "next";
import { runRefreshMetricsJob } from "../maintenance/refresh-metrics";

const isCronRequest = (req: NextApiRequest) => req.headers["x-vercel-cron"] === "1";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const maintenanceKey = process.env.MAINTENANCE_API_KEY;
  const authHeader = req.headers.authorization;

  if (!isCronRequest(req) && (!maintenanceKey || authHeader !== `Bearer ${maintenanceKey}`)) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const startedAt = Date.now();

  try {
    const { jobId } = await runRefreshMetricsJob();
    const durationMs = Date.now() - startedAt;

    console.log(
      JSON.stringify({
        evt: "cron_run",
        kind: "refresh-metrics",
        jobId,
        processed: 1,
        duration_ms: durationMs,
      })
    );

    return res.status(200).json({ ok: true, jobId, processed: 1, durationMs });
  } catch (error) {
    console.error("[BenchBot] Cron refresh metrics failed", error);
    return res.status(500).json({ error: "Failed to refresh KPI materialized views" });
  }
}
