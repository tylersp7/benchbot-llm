import { withPgClient } from "./client";
import { ensureOrgAndUser } from "./identity";

interface SaveReportSnapshotOptions {
  orgId: string;
  userId: string;
  clientSlug: string;
  periodStart: string | Date | null;
  periodEnd: string | Date | null;
  baseConfidence?: number | null;
  adjustedConfidence?: number | null;
  dto: unknown;
  pdfPath?: string | null;
  xlsxPath?: string | null;
}

export interface ReportSnapshotResult {
  id: string;
  createdAt: Date;
}

export const saveReportSnapshot = async (
  options: SaveReportSnapshotOptions
): Promise<ReportSnapshotResult> => {
  return withPgClient(async client => {
    await client.query("BEGIN");
    try {
      await ensureOrgAndUser(client, options.orgId, options.userId);
      const periodStart =
        options.periodStart === null
          ? null
          : typeof options.periodStart === "string"
            ? new Date(options.periodStart)
            : options.periodStart;
      const periodEnd =
        options.periodEnd === null
          ? null
          : typeof options.periodEnd === "string"
            ? new Date(options.periodEnd)
            : options.periodEnd;

      const result = await client.query<{
        id: string;
        created_at: Date;
      }>(
        `INSERT INTO reports (
           org_id,
           created_by,
           client_slug,
           period_start,
           period_end,
           base_confidence,
           adjusted_confidence,
           dto,
           pdf_path,
           xlsx_path
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10)
        RETURNING id, created_at`,
        [
          options.orgId,
          options.userId,
          options.clientSlug,
          periodStart,
          periodEnd,
          options.baseConfidence ?? null,
          options.adjustedConfidence ?? null,
          JSON.stringify(options.dto),
          options.pdfPath ?? null,
          options.xlsxPath ?? null,
        ]
      );

      await client.query("COMMIT");
      const row = result.rows[0];
      return {
        id: row.id,
        createdAt: row.created_at,
      };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  });
};
