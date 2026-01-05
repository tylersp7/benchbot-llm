import type { NextApiRequest, NextApiResponse } from "next";
import { withPgClient } from "@/lib/server/db";
import { createJob, updateJobStatus } from "@/lib/server/job-ledger";
import { alertOps } from "@/lib/logger";

export const runRefreshMetricsJob = async (): Promise<{ jobId: string }> => {
  const job = await createJob({
    orgId: "maintenance",
    kind: "refresh_kpi_matviews",
    payload: { triggeredAt: new Date().toISOString() },
  });

  try {
    await updateJobStatus({
      jobId: job.id,
      orgId: "maintenance",
      status: "running",
    });

    await withPgClient(async client => {
      await client.query("SELECT refresh_kpi_matviews_concurrently()");
    });

    await updateJobStatus({
      jobId: job.id,
      orgId: "maintenance",
      status: "success",
    });

    return { jobId: job.id };
  } catch (error) {
    await updateJobStatus({
      jobId: job.id,
      orgId: "maintenance",
      status: "error",
      errorMessage: error instanceof Error ? error.message : String(error),
    });

    alertOps("refresh metrics job failed", {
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
    return res.status(401).json({ error: "Unauthorized" });
  }

  try {
    await runRefreshMetricsJob();
    return res.status(200).json({ success: true });
  } catch (error) {
    console.error("[BenchBot] Refresh metrics failed", error);
    return res
      .status(500)
      .json({ error: "Failed to refresh KPI materialized views" });
  }
}
