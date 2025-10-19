import type { NextApiRequest, NextApiResponse } from "next";
import { runReportQueueBatch } from "../maintenance/process-report-queue";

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

  try {
    const result = await runReportQueueBatch();
    return res.status(result.errors.length ? 207 : 200).json({ ok: true, ...result });
  } catch (error) {
    console.error("[BenchBot] Cron report queue failed", error);
    return res.status(500).json({ error: "Failed to process report queue" });
  }
}
