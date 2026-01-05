import type { NextApiRequest, NextApiResponse } from "next";
import { processForecastAccuracy } from "../../../lib/ingest/accuracy";
import { createJob, updateJobStatus } from "@/lib/server/job-ledger";
import { alertOps } from "@/lib/logger";

const unauthorized = (res: NextApiResponse) =>
  res.status(401).json({ error: "Unauthorized" });

export const runForecastAccuracyJob = async () => {
  const job = await createJob({
    orgId: "maintenance",
    kind: "forecast_accuracy",
    payload: { triggeredAt: new Date().toISOString() },
  });

  try {
    await updateJobStatus({
      jobId: job.id,
      orgId: "maintenance",
      status: "running",
    });
    const result = await processForecastAccuracy();
    await updateJobStatus({
      jobId: job.id,
      orgId: "maintenance",
      status: "success",
      payloadPatch: { ...result },
    });

    return { jobId: job.id, result };
  } catch (error) {
    await updateJobStatus({
      jobId: job.id,
      orgId: "maintenance",
      status: "error",
      errorMessage: error instanceof Error ? error.message : String(error),
    });
    alertOps("forecast accuracy job failed", {
      jobId: job.id,
      error: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
};

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const maintenanceKey = process.env.MAINTENANCE_API_KEY;
  if (
    maintenanceKey &&
    req.headers.authorization !== `Bearer ${maintenanceKey}`
  ) {
    return unauthorized(res);
  }

  try {
    const { result } = await runForecastAccuracyJob();
    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    console.error("[BenchBot] Forecast accuracy cron failed", error);
    return res
      .status(500)
      .json({ error: "Failed to process forecast accuracy" });
  }
}
