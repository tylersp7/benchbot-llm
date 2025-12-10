import { withPgClient } from "@/lib/server/db";

interface SaveReportSnapshotArgs {
  orgId: string;
  userId?: string;
  clientSlug: string;
  periodStart: string | null;
  periodEnd: string | null;
  dto: unknown;
}

interface SaveReportSnapshotResult {
  id: string;
  createdAt: Date;
}

/**
 * Persist report snapshot to reports table
 * Replaces previous stub implementation with full database persistence
 */
export async function saveReportSnapshot(
  args: SaveReportSnapshotArgs
): Promise<SaveReportSnapshotResult> {
  return withPgClient(async (client) => {
    const result = await client.query<{ id: string; created_at: Date }>(
      `INSERT INTO reports (
        org_id,
        created_by,
        client_slug,
        period_start,
        period_end,
        dto,
        created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, NOW())
      RETURNING id, created_at`,
      [
        args.orgId,
        args.userId ?? null,
        args.clientSlug,
        args.periodStart,
        args.periodEnd,
        args.dto,
      ]
    );

    if (!result.rows[0]) {
      throw new Error("Failed to insert report snapshot");
    }

    return {
      id: result.rows[0].id,
      createdAt: result.rows[0].created_at,
    };
  });
}
