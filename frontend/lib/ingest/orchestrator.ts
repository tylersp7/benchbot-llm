// TEMP FIX: Disabled server-only causing Vercel runtime errors
// import 'server-only';
import { parseISO } from "date-fns";
import type { PoolClient } from "pg";
import { withPgClient } from "@/lib/server/db";
import {
  cachedJson,
  buildSummaryCacheKey,
  invalidateSummaryCaches,
} from "../cache";
import { ensureOrgAndUser } from "@/lib/server/identity";
import { saveReportSnapshot } from "@/lib/server/reports";
import { createJob, updateJobStatus } from "@/lib/server/job-ledger";
import { buildForecastRunsForWindow } from "./forecast";
import { alertOps } from "../logger";
import { trackServerEvent } from "../analytics";
import { emitTelemetry } from "../telemetry";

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

const toNumber = (value: unknown): number => {
  const asNumber = typeof value === "number" ? value : Number(value ?? 0);
  return Number.isFinite(asNumber) ? asNumber : 0;
};

const buildSummaryDto = async (
  client: PoolClient,
  orgId: string,
  periodStart: Date,
  periodEnd: Date
) =>
  cachedJson(
    buildSummaryCacheKey(orgId, periodStart, periodEnd),
    300,
    async () => {
      const { rows } = await client.query<{
        kpis: {
          spend?: string | number | null;
          impressions?: string | number | null;
          clicks?: string | number | null;
          leads?: string | number | null;
          conversions?: string | number | null;
        } | null;
        top_drivers: Array<{
          campaign_name: string | null;
          spend: string | number | null;
          clicks: string | number | null;
        }> | null;
        rates: {
          cvr?: string | number | null;
          cpl?: string | number | null;
        } | null;
      }>(
        `
      WITH base AS (
        SELECT day, spend, impressions, clicks, leads, conversions
        FROM facts_daily
        WHERE org_id = $1 AND day BETWEEN $2::date AND $3::date
      ),
      kpis AS (
        SELECT
          COALESCE(SUM(spend), 0)        AS spend,
          COALESCE(SUM(impressions), 0)  AS impressions,
          COALESCE(SUM(clicks), 0)       AS clicks,
          COALESCE(SUM(leads), 0)        AS leads,
          COALESCE(SUM(conversions), 0)  AS conversions
        FROM base
      ),
      drivers AS (
        SELECT
          COALESCE(dc.campaign_name, 'Unknown') AS campaign_name,
          COALESCE(SUM(fd.spend), 0)            AS spend,
          COALESCE(SUM(fd.clicks), 0)           AS clicks
        FROM facts_daily fd
        JOIN dim_campaigns dc ON dc.id = fd.campaign_id
        WHERE fd.org_id = $1
          AND fd.day BETWEEN $2::date AND $3::date
        GROUP BY dc.campaign_name
        ORDER BY spend DESC
        LIMIT 10
      ),
      rates AS (
        SELECT
          CASE WHEN COALESCE(SUM(clicks), 0) > 0
               THEN SUM(conversions)::float / NULLIF(SUM(clicks), 0)
               ELSE 0 END AS cvr,
          CASE WHEN COALESCE(SUM(leads), 0) > 0
               THEN SUM(spend)::float / NULLIF(SUM(leads), 0)
               ELSE 0 END AS cpl
        FROM base
      )
      SELECT
        (SELECT row_to_json(kpis) FROM kpis) AS kpis,
        (SELECT COALESCE(json_agg(drivers), '[]'::json) FROM drivers) AS top_drivers,
        (SELECT row_to_json(rates) FROM rates) AS rates;
    `,
        [orgId, periodStart, periodEnd]
      );

      const row = rows[0] ?? ({} as (typeof rows)[number]);
      const kpis = row?.kpis ?? {};
      const totals = {
        spend: toNumber(kpis.spend),
        impressions: toNumber(kpis.impressions),
        clicks: toNumber(kpis.clicks),
        leads: toNumber(kpis.leads),
        conversions: toNumber(kpis.conversions),
      };

      const topDrivers = Array.isArray(row?.top_drivers)
        ? row.top_drivers.map(driver => ({
            campaignName: driver.campaign_name ?? "Unknown",
            spend: toNumber(driver.spend),
            clicks: toNumber(driver.clicks),
          }))
        : [];

      const rates = row?.rates ?? {};

      return {
        orgId,
        periodStart: periodStart.toISOString(),
        periodEnd: periodEnd.toISOString(),
        totals,
        kpis: totals,
        topDrivers,
        rates: {
          cvr: toNumber(rates.cvr),
          cpl: toNumber(rates.cpl),
        },
      };
    }
  );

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
  const ingestStartedAt = Date.now();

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
          status: "no_changes" as const,
          inserted,
          updated,
          periodStart: null,
          periodEnd: null,
        };
      }

      const periodStart = parseISO(periodStartRaw);
      const periodEnd = parseISO(periodEndRaw);

      const dqTelemetryStartedAt = new Date();
      await client.query(
        "SELECT apply_dq_rules($1::text, $2::date, $3::date)",
        [orgId, periodStartRaw, periodEndRaw]
      );

      // Subtract a small tolerance to account for clock drift between app and DB servers.
      const dqTelemetryThreshold = new Date(
        dqTelemetryStartedAt.getTime() - 1_000
      ).toISOString();
      const dqFlags = await client.query<{
        id: number;
        metric: string | null;
        severity: string;
        reason: string;
        scope: string;
      }>(
        `SELECT id, metric, severity, reason, scope
         FROM data_quality_flags
         WHERE org_id = $1
           AND period_start = $2::date
           AND period_end = $3::date
           AND created_at >= $4::timestamptz`,
        [orgId, periodStartRaw, periodEndRaw, dqTelemetryThreshold]
      );

      for (const flag of dqFlags.rows) {
        emitTelemetry("metric_suppressed", {
          orgId,
          flagId: flag.id,
          metric: flag.metric ?? null,
          severity: flag.severity,
          reason: flag.reason,
          scope: flag.scope,
          periodStart: periodStartRaw,
          periodEnd: periodEndRaw,
        });
      }

      await client.query("SELECT refresh_kpi_matviews_concurrently()");

      await invalidateSummaryCaches(orgId, periodStart, periodEnd, {
        includeWeek: true,
        includeMonth: true,
      });

      const forecastStartedAt = Date.now();
      const forecastRuns = await buildForecastRunsForWindow({
        orgId,
        userId,
        periodStart,
        periodEnd,
        client,
      });
      const forecastDuration = Date.now() - forecastStartedAt;

      trackServerEvent("forecast_runs_issued", {
        uploadId,
        runCount: forecastRuns.length,
        metrics: forecastRuns.map(run => run.metric),
        horizonDays: 7,
        ms: forecastDuration,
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
        status: "ok" as const,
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

    trackServerEvent("ingest_committed", {
      uploadId,
      inserted: result.inserted,
      updated: result.updated,
      periodStart: result.periodStart,
      periodEnd: result.periodEnd,
      ms: Date.now() - ingestStartedAt,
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

    alertOps("ingest forecast pipeline failed", {
      orgId,
      uploadId,
      ingestJobId: ingestJob.id,
      error: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
};
