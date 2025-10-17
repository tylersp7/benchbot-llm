import { parseISO } from "date-fns";
import type { PoolClient } from "pg";
import { withPgClient } from "../db/client";
import { ensureOrgAndUser } from "../db/identity";
import { saveReportSnapshot } from "../db/reports";
import { createJob, updateJobStatus } from "../db/job-ledger";
import { buildForecastRunsForWindow } from "./forecast";

export interface IngestForecastReportInput {
  orgId: string;
  uploadId: string;
  userId: string;
  clientSlug?: string | null;
}

export interface IngestForecastReportResult {
  status: "ok" | "no_changes";
  inserted: number;
  updated: number;
  periodStart: string | null;
  periodEnd: string | null;
  forecastRuns?: Array<{ runId: string; metric: string }>;
  reportId?: string;
  createdAt?: string;
}

const computePeriodISO = (value: Date | null): string | null =>
  value ? new Date(value).toISOString() : null;

const buildSummaryDto = async (
  client: PoolClient,
  orgId: string,
  periodStart: Date,
  periodEnd: Date
) => {
  const summary = await client.query<{
    metric: string;
    value: string | null;
  }>(
    `
      SELECT metric, total AS value
      FROM (
        SELECT 'spend' AS metric, SUM(spend) AS total FROM facts_daily
        WHERE org_id = $1 AND day BETWEEN $2 AND $3
        UNION ALL
        SELECT 'leads', SUM(leads) FROM facts_daily
        WHERE org_id = $1 AND day BETWEEN $2 AND $3
        UNION ALL
        SELECT 'conversions', SUM(conversions) FROM facts_daily
        WHERE org_id = $1 AND day BETWEEN $2 AND $3
      ) AS metrics
    `,
    [orgId, periodStart, periodEnd]
  );

  const dto: Record<string, number> = {};
  summary.rows.forEach(row => {
    dto[row.metric] = Number(row.value ?? 0);
  });

  return {
    orgId,
    periodStart: periodStart.toISOString(),
    periodEnd: periodEnd.toISOString(),
    totals: dto,
  };
};

export const ingestForecastReport = async ({
  orgId,
  uploadId,
  userId,
  clientSlug,
}: IngestForecastReportInput): Promise<IngestForecastReportResult> => {
  const ingestJob = await createJob({
    orgId,
    kind: "ingest",
    refId: `upload:${uploadId}`,
    payload: { uploadId },
  });

  await updateJobStatus({ jobId: ingestJob.id, orgId, status: "running" });

  let reportJobId: string | null = null;

  try {
    const result = await withPgClient(async client => {
      await ensureOrgAndUser(client, orgId, userId);
      const mergeResult = await client.query<{
        inserted_count: number | null;
        updated_count: number | null;
        period_start: string | null;
        period_end: string | null;
      }>(`SELECT * FROM merge_upload($1::text, $2::uuid)`, [orgId, uploadId]);

    const mergeRow = mergeResult.rows[0];
    const inserted = Number(mergeRow?.inserted_count ?? 0);
    const updated = Number(mergeRow?.updated_count ?? 0);

    const periodStartRaw = mergeRow?.period_start;
    const periodEndRaw = mergeRow?.period_end;

      if (!periodStartRaw || !periodEndRaw) {
        return {
          status: "no_changes",
          inserted,
          updated,
          periodStart: null,
          periodEnd: null,
        };
      }

      const periodStart = parseISO(periodStartRaw);
      const periodEnd = parseISO(periodEndRaw);

      await client.query(
        "SELECT apply_dq_rules($1::text, $2::date, $3::date)",
        [orgId, periodStartRaw, periodEndRaw]
      );

      await client.query("SELECT refresh_kpi_matviews_concurrently()");

      const forecastRuns = await buildForecastRunsForWindow({
        orgId,
        userId,
        periodStart,
        periodEnd,
        client,
      });

      const dto = await buildSummaryDto(client, orgId, periodStart, periodEnd);

      const snapshot = await saveReportSnapshot({
        orgId,
        userId,
        clientSlug: clientSlug ?? `org-${orgId}`,
        periodStart: dto.periodStart,
        periodEnd: dto.periodEnd,
        dto,
      });

      return {
        status: "ok",
        inserted,
        updated,
        periodStart: computePeriodISO(periodStart),
        periodEnd: computePeriodISO(periodEnd),
        forecastRuns,
        reportId: snapshot.id,
        createdAt: snapshot.createdAt.toISOString(),
      };
    });

    await updateJobStatus({
      jobId: ingestJob.id,
      orgId,
      status: "success",
      payloadPatch: {
        inserted: result.inserted,
        updated: result.updated,
        periodStart: result.periodStart,
        periodEnd: result.periodEnd,
      },
    });

    if (result.status === "ok" && result.reportId) {
      const reportJob = await createJob({
        orgId,
        kind: "report",
        refId: `report:${result.reportId}`,
        payload: {
          forecastRunIds: result.forecastRuns?.map(run => run.runId) ?? [],
        },
      });
      reportJobId = reportJob.id;
      await updateJobStatus({
        jobId: reportJob.id,
        orgId,
        status: "success",
        payloadPatch: {
          reportId: result.reportId,
          createdAt: result.createdAt,
        },
      });
    }

    return result;
  } catch (error) {
    await updateJobStatus({
      jobId: ingestJob.id,
      orgId,
      status: "error",
      errorMessage: error instanceof Error ? error.message : String(error),
    });

    if (reportJobId) {
      await updateJobStatus({
        jobId: reportJobId,
        orgId,
        status: "error",
        errorMessage: error instanceof Error ? error.message : String(error),
      });
    }

    throw error;
  }
};
