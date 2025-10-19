import type { NextApiRequest, NextApiResponse } from "next";
import { createLogger } from "../../../lib/logger";
import type { Logger } from "../../../lib/logger";
import { takeQueuedJob, updateJobStatus, type JobRecord } from "../../../lib/db/job-ledger";
import { saveReportSnapshot } from "../../../lib/db/reports";
import { linkRunsToReport } from "../../../lib/external/signals-db";
import { withRetry } from "../../../lib/db/client";
import { guardReportDTO } from "../../../lib/validation";
import type { ClientReport } from "../../../lib/report-dto";

const logger = createLogger("report-worker");
const MAX_BATCH = Number(process.env.REPORT_WORKER_BATCH ?? 5);

type ReportExportPayload = {
  report?: ClientReport;
  userId?: string;
  clientSlug?: string;
  periodStart?: string | null;
  periodEnd?: string | null;
  externalRunIds?: string[];
};

const getMaintenanceKey = () => process.env.MAINTENANCE_API_KEY;

const normalizeSlug = (value: string | undefined, fallback: string) =>
  value && value.trim().length > 0 ? value : fallback;

async function processReportJob(job: JobRecord, jobLogger: Logger): Promise<string> {
  const payload = (job.payload ?? {}) as ReportExportPayload;
  const report = payload.report;
  if (!report) {
    throw new Error("Job payload missing report");
  }

  guardReportDTO(report);

  const userId = payload.userId ?? "system";
  const clientSlug = normalizeSlug(payload.clientSlug ?? report.client_slug, `org-${job.orgId}`);

  const snapshot = await withRetry(() =>
    saveReportSnapshot({
      orgId: job.orgId,
      userId,
      clientSlug,
      periodStart: payload.periodStart ?? null,
      periodEnd: payload.periodEnd ?? null,
      dto: report,
    })
  );

  if (payload.externalRunIds && payload.externalRunIds.length) {
    await linkRunsToReport(snapshot.id, payload.externalRunIds);
  }

  jobLogger.info("Report export job completed", {
    context: {
      jobId: job.id,
      orgId: job.orgId,
      snapshotId: snapshot.id,
    },
  });

  return snapshot.id;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST" && req.method !== "GET") {
    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const maintenanceKey = getMaintenanceKey();
  if (maintenanceKey && req.headers.authorization !== `Bearer ${maintenanceKey}`) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const processed: string[] = [];
  const errors: Array<{ jobId: string; error: string }> = [];

  for (let i = 0; i < MAX_BATCH; i += 1) {
    const job = await takeQueuedJob("report_export");
    if (!job) {
      break;
    }

    try {
      const snapshotId = await processReportJob(job, logger);
      await updateJobStatus({
        jobId: job.id,
        orgId: job.orgId,
        status: "success",
        payloadPatch: {
          snapshotId,
          completedAt: new Date().toISOString(),
        },
      });
      processed.push(job.id);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await updateJobStatus({
        jobId: job.id,
        orgId: job.orgId,
        status: "error",
        errorMessage: message,
      });
      logger.error("Report export job failed", error instanceof Error ? error : undefined, {
        context: { jobId: job.id, orgId: job.orgId },
      });
      errors.push({ jobId: job.id, error: message });
    }
  }

  return res.status(errors.length ? 207 : 200).json({
    processed,
    errors,
  });
}
