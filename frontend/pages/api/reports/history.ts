import type { NextApiRequest, NextApiResponse } from "next";
import { withPgClient } from "@/lib/server/db";
import type { ClientReportV2 } from "../../../lib/report-dto";
import { loadSignalsForRuns } from "../../../lib/external/signals-db";
import type { ExternalSignal, Source } from "../../../lib/external/types";
import { authenticateApiRequest } from "@/lib/server/auth";
import { requireAccess, logAudit } from "@/lib/server/authz";

type HistoryRun = {
  runId: string;
  source: Source;
  annotations: string[];
  signals: ExternalSignal[];
};

type HistoryEntry = {
  id: string;
  createdAt: string;
  clientSlug: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  baseConfidence: number | null;
  adjustedConfidence: number | null;
  dto: ClientReportV2;
  externalRuns: HistoryRun[];
};

type HistoryResponse =
  | { history: HistoryEntry[] }
  | { error: string };

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<HistoryResponse>
) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  let authContext;
  try {
    authContext = await authenticateApiRequest(req, ["VIEWER"]);
    await requireAccess(authContext, "report", "read");
  } catch (error) {
    const err = error as { status?: number; message?: string };
    return res
      .status(err.status ?? 401)
      .json({ error: err.message ?? "Unauthorized" });
  }

  const orgId = authContext.orgId;

  const limitParam = Array.isArray(req.query.limit)
    ? req.query.limit[0]
    : req.query.limit;
  const limit = Math.min(
    Math.max(parseInt(limitParam ?? "10", 10) || 10, 1),
    25
  );

  try {
    const history = await withPgClient(async client => {
      const reportRows = await client.query<{
        id: string;
        created_at: Date;
        client_slug: string | null;
        period_start: Date | null;
        period_end: Date | null;
        base_confidence: number | null;
        adjusted_confidence: number | null;
        dto: ClientReportV2;
      }>(
        `SELECT
           id,
           created_at,
           client_slug,
           period_start,
           period_end,
           base_confidence,
           adjusted_confidence,
           dto
         FROM reports
         WHERE org_id = $1
         ORDER BY created_at DESC
         LIMIT $2`,
        [orgId, limit]
      );

      const reportIds = reportRows.rows.map(row => row.id);

      const signalLinks = await client.query<{
        report_id: string;
        run_id: string;
      }>(
        `SELECT report_id, run_id
         FROM report_signal_links
         WHERE report_id = ANY($1::uuid[])`,
        [reportIds]
      );

      const reportRunMap = new Map<string, string[]>();
      signalLinks.rows.forEach(row => {
        const current = reportRunMap.get(row.report_id) ?? [];
        if (!current.includes(row.run_id)) {
          current.push(row.run_id);
        }
        reportRunMap.set(row.report_id, current);
      });

      const uniqueRunIds = Array.from(
        new Set(signalLinks.rows.map(row => row.run_id))
      );

      const runDetails = await loadSignalsForRuns(orgId, uniqueRunIds);
      const runMap = new Map(runDetails.map(run => [run.runId, run]));

      return reportRows.rows.map<HistoryEntry>(row => {
        const runsForReport =
          reportRunMap.get(row.id)?.map(runId => runMap.get(runId)) ?? [];
        const externalRuns = runsForReport
          .filter((run): run is NonNullable<typeof run> => run !== undefined)
          .map(run => ({
            runId: run.runId,
            source: run.source,
            annotations: run.annotations,
            signals: run.signals,
          }));

        const dtoWithId: ClientReportV2 = {
          ...row.dto,
          report_id: row.dto.report_id ?? row.id,
        };

        return {
          id: row.id,
          createdAt: row.created_at.toISOString(),
          clientSlug: row.client_slug,
          periodStart: row.period_start
            ? row.period_start.toISOString().split("T")[0]
            : null,
          periodEnd: row.period_end
            ? row.period_end.toISOString().split("T")[0]
            : null,
          baseConfidence: row.base_confidence,
          adjustedConfidence: row.adjusted_confidence,
          dto: dtoWithId,
          externalRuns,
        };
      });
    });

    await logAudit({
      orgId,
      userId: authContext.userId,
      action: "report.history",
      resource: "report",
      refId: undefined,
      meta: {
        limit,
        returned: history.length,
      },
    });

    return res.status(200).json({ history });
  } catch (error) {
    console.error("[BenchBot] Failed to load report history", error);
    return res.status(500).json({ error: "Failed to load report history" });
  }
}
