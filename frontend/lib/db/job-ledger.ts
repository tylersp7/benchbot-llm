import { withPgClient } from "./client";
import { ensureOrgRecord } from "./identity";

export type JobStatus = "queued" | "running" | "success" | "error";

interface JobRecord {
  id: string;
  orgId: string;
  kind: string;
  refId?: string | null;
  status: JobStatus;
  payload?: Record<string, unknown>;
  errorMessage?: string | null;
  createdAt: string;
  updatedAt: string;
}

export const createJob = async (args: {
  orgId: string;
  kind: string;
  refId?: string;
  payload?: Record<string, unknown>;
}): Promise<JobRecord> => {
  return withPgClient(async client => {
    await ensureOrgRecord(client, args.orgId, null, null);
    const result = await client.query<{
      id: string;
      created_at: Date;
      updated_at: Date;
    }>(
      `INSERT INTO job_ledger (org_id, kind, ref_id, payload)
       VALUES ($1, $2, $3, $4)
       RETURNING id, created_at, updated_at`,
      [args.orgId, args.kind, args.refId ?? null, args.payload ?? {}]
    );

    const row = result.rows[0];
    return {
      id: row.id,
      orgId: args.orgId,
      kind: args.kind,
      refId: args.refId ?? null,
      status: "queued",
      payload: args.payload ?? {},
      errorMessage: null,
      createdAt: row.created_at.toISOString(),
      updatedAt: row.updated_at.toISOString(),
    };
  });
};

export const updateJobStatus = async (args: {
  jobId: string;
  orgId: string;
  status: JobStatus;
  errorMessage?: string | null;
  payloadPatch?: Record<string, unknown>;
}): Promise<void> => {
  await withPgClient(async client => {
    await client.query(
      `UPDATE job_ledger
       SET status = $3,
           error_message = COALESCE($4, error_message),
           payload = CASE WHEN $5 IS NULL THEN payload ELSE payload || $5 END,
           updated_at = now()
       WHERE id = $1 AND org_id = $2`,
      [
        args.jobId,
        args.orgId,
        args.status,
        args.errorMessage ?? null,
        args.payloadPatch ?? null,
      ]
    );
  });
};

export const listJobs = async (orgId: string, kind?: string, limit = 20): Promise<JobRecord[]> => {
  return withPgClient(async client => {
    const result = await client.query<{
      id: string;
      kind: string;
      ref_id: string | null;
      status: JobStatus;
      payload: Record<string, unknown> | null;
      error_message: string | null;
      created_at: Date;
      updated_at: Date;
    }>(
      `SELECT id, kind, ref_id, status, payload, error_message, created_at, updated_at
       FROM job_ledger
       WHERE org_id = $1
         ${kind ? "AND kind = $2" : ""}
       ORDER BY created_at DESC
       LIMIT ${Math.max(1, Math.min(limit, 100))}`,
      kind ? [orgId, kind] : [orgId]
    );

    return result.rows.map(row => ({
      id: row.id,
      orgId,
      kind: row.kind,
      refId: row.ref_id,
      status: row.status,
      payload: row.payload ?? {},
      errorMessage: row.error_message,
      createdAt: row.created_at.toISOString(),
      updatedAt: row.updated_at.toISOString(),
    }));
  });
};
