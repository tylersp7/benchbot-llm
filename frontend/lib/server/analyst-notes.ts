import { randomUUID } from "crypto";
import { withPgClient } from "@/lib/server/db";

export type AnalystNote = {
  id: string;
  orgId: string;
  reportId?: string | null;
  content: string;
  mode: "essentials" | "pro" | "simplified";
  createdAt: string;
};

export async function saveAnalystNote(
  orgId: string,
  content: string,
  mode: "essentials" | "pro" | "simplified",
  reportId?: string | null
): Promise<string> {
  const id = randomUUID();
  await withPgClient(async client => {
    await client.query(
      `INSERT INTO analyst_notes (id, org_id, report_id, content, mode)
       VALUES ($1, $2, $3, $4, $5)`,
      [id, orgId, reportId ?? null, content, mode]
    );
  });
  return id;
}

export async function fetchLatestAnalystNotes(
  orgId: string,
  limit = 5
): Promise<AnalystNote[]> {
  return withPgClient(async client => {
    const result = await client.query<{
      id: string;
      org_id: string;
      report_id: string | null;
      content: string;
      mode: "essentials" | "pro" | "simplified";
      created_at: Date;
    }>(
      `SELECT id, org_id, report_id, content, mode, created_at
         FROM analyst_notes
        WHERE org_id = $1
        ORDER BY created_at DESC
        LIMIT $2`,
      [orgId, limit]
    );

    return result.rows.map(row => ({
      id: row.id,
      orgId: row.org_id,
      reportId: row.report_id,
      content: row.content,
      mode: row.mode,
      createdAt: row.created_at.toISOString(),
    }));
  });
}
