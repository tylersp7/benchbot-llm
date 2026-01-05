import type { NextApiRequest, NextApiResponse } from "next";
import { createLogger, alertOps } from "../../../lib/logger";
import type { Logger } from "../../../lib/logger";
import {
  takeQueuedJob,
  updateJobStatus,
  type JobRecord,
} from "../../../lib/server/job-ledger";
import { saveReportSnapshot } from "../../../lib/server/reports";
import { linkRunsToReport } from "@/lib/external/signals-db";
import { withRetry } from "../../../lib/server/db";
import { guardReportDTO } from "../../../lib/validation";
import type { ClientReportV2 } from "../../../lib/report-dto";
import { trackServerEvent } from "../../../lib/analytics";
import { acquireLock, releaseLock } from "../../../lib/worker-lock";

const logger = createLogger("report-worker");
const MAX_BATCH = Number(process.env.REPORT_WORKER_BATCH ?? 5);
const MAX_CONCURRENCY = Math.max(
  1,
  Math.min(Number(process.env.WORKER_MAX_CONCURRENCY ?? "1"), MAX_BATCH || 1)
);

type ReportExportPayload = {
  report?: ClientReportV2;
  userId?: string;
  clientSlug?: string;
  periodStart?: string | null;
  periodEnd?: string | null;
  externalRunIds?: string[];
};

const getMaintenanceKey = () => process.env.MAINTENANCE_API_KEY;

const normalizeSlug = (value: string | undefined, fallback: string) =>
  value && value.trim().length > 0 ? value : fallback;

async function processReportJob(
  job: JobRecord,
  jobLogger: Logger
): Promise<string> {
  const payload = (job.payload ?? {}) as ReportExportPayload;
  const report = payload.report;
  if (!report) {
    throw new Error("Job payload missing report");
  }

  // Type assertion needed - guardReportDTO does runtime validation anyway
  guardReportDTO(report as Parameters<typeof guardReportDTO>[0]);

  const userId = payload.userId ?? "system";
  const clientSlug = normalizeSlug(
    payload.clientSlug ?? report.client_slug,
    `org-${job.orgId}`
  );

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

export const runReportQueueBatch = async (maxBatch = MAX_BATCH) => {
  const processed: string[] = [];
  const errors: Array<{ jobId: string; error: string }> = [];

  const limit = Math.max(1, Math.min(maxBatch, MAX_BATCH || 1));
  let claimed = 0;

  const runWorker = async () => {
    // eslint-disable-next-line no-constant-condition
    while (true) {
      if (claimed >= limit) {
        return;
      }

      claimed += 1;
      const job = await takeQueuedJob("report_export");
      if (!job) {
        return;
      }

      const startedAt = Date.now();
      const payload = (job.payload ?? {}) as Record<string, unknown>;
      const reportPayload = payload["report"] as
        | Record<string, unknown>
        | undefined;
      const originalReportId =
        typeof reportPayload?.["report_id"] === "string"
          ? (reportPayload["report_id"] as string)
          : typeof job.refId === "string" && job.refId.includes(":")
            ? (job.refId.split(":")[1] ?? null)
            : null;

      const lockKey = `job:${job.id}`;
      const acquired = await acquireLock(lockKey);
      if (!acquired) {
        claimed -= 1;
        continue;
      }

      try {
        const snapshotId = await processReportJob(job, logger);
        const durationMs = Date.now() - startedAt;
        await updateJobStatus({
          jobId: job.id,
          orgId: job.orgId,
          status: "success",
          payloadPatch: {
            snapshotId,
            completedAt: new Date().toISOString(),
            durationMs,
          },
        });
        processed.push(job.id);
        trackServerEvent("report_snapshot_succeeded", {
          jobId: job.id,
          reportId: snapshotId,
          sourceReportId: originalReportId,
          pdf: Boolean(
            payload["pdfPath"] ??
              payload["pdf_path"] ??
              reportPayload?.["pdf_meta"]
          ),
          xlsx: Boolean(
            payload["xlsxPath"] ??
              payload["xlsx_path"] ??
              reportPayload?.["xlsx_meta"]
          ),
          ms: durationMs,
        });
        trackServerEvent("job_duration_observed", {
          jobId: job.id,
          kind: job.kind,
          ms: durationMs,
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        const durationMs = Date.now() - startedAt;
        await updateJobStatus({
          jobId: job.id,
          orgId: job.orgId,
          status: "error",
          errorMessage: message,
          payloadPatch: {
            durationMs,
            failedAt: new Date().toISOString(),
          },
        });
        trackServerEvent("report_snapshot_failed", {
          jobId: job.id,
          reportId: originalReportId,
          reason: message,
        });
        alertOps("report export job failed", {
          jobId: job.id,
          orgId: job.orgId,
          error: message,
        });
        logger.error(
          "Report export job failed",
          error instanceof Error ? error : undefined,
          {
            context: { jobId: job.id, orgId: job.orgId },
          }
        );
        errors.push({ jobId: job.id, error: message });
      } finally {
        releaseLock(lockKey);
      }
    }
  };

  const workerCount = Number.isFinite(MAX_CONCURRENCY) ? MAX_CONCURRENCY : 1;
  await Promise.all(Array.from({ length: workerCount }, runWorker));

  return { processed, errors };
};

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST" && req.method !== "GET") {
    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const maintenanceKey = getMaintenanceKey();
  if (
    maintenanceKey &&
    req.headers.authorization !== `Bearer ${maintenanceKey}`
  ) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const result = await runReportQueueBatch();

  return res.status(result.errors.length ? 207 : 200).json(result);
}
