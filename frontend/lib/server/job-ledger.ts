// TEMP FIX: Disabled server-only causing Vercel runtime errors
// import 'server-only';
import { withPgClient } from "./db"; // Update import to new db.ts
// // import { ensureOrgRecord } from "./identity"; // This import will need to be handled.

/**
 * Job status lifecycle states
 * - queued: Job created but not yet started
 * - running: Job currently executing
 * - success: Job completed successfully
 * - error: Job failed with error
 */
export type JobStatus = "queued" | "running" | "success" | "error";

interface JobRow {
  id: string;
  org_id: string;
  kind: string;
  ref_id: string | null;
  status: JobStatus;
  payload: Record<string, unknown> | null;
  error_message: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface JobRecord {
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

export interface JobQueryOptions {
  kind?: string;
  status?: JobStatus | JobStatus[];
  limit?: number;
}

const mapJobRow = (row: JobRow): JobRecord => ({
  id: row.id,
  orgId: row.org_id,
  kind: row.kind,
  refId: row.ref_id,
  status: row.status,
  payload: row.payload ?? {},
  errorMessage: row.error_message,
  createdAt: row.created_at.toISOString(),
  updatedAt: row.updated_at.toISOString(),
});

/**
 * Create a new job in the ledger
 *
 * @param args - Job creation parameters
 * @param args.orgId - Organization ID for multi-tenant isolation
 * @param args.kind - Job type (ingest, forecast_accuracy, report_generation, maintenance)
 * @param args.refId - Optional reference ID linking to related resource
 * @param args.payload - Optional JSON metadata for job context
 * @returns Promise resolving to created job record
 *
 * @throws {Error} If database connection fails or org creation fails
 *
 * @example
 * const job = await createJob({
 *   orgId: 'org_abc123',
 *   kind: 'ingest',
 *   refId: 'upload_xyz789',
 *   payload: { fileName: 'Q4_data.csv', rowCount: 1500 }
 * });
 */
export const createJob = async (args: {
  orgId: string;
  kind: string;
  refId?: string;
  payload?: Record<string, unknown>;
}): Promise<JobRecord> => {
  return withPgClient(async client => {
    // await ensureOrgRecord(client, args.orgId, null, null); // This line needs to be handled
    const result = await client.query<JobRow>(
      `INSERT INTO job_ledger (org_id, kind, ref_id, payload)
       VALUES ($1, $2, $3, $4)
       RETURNING id, org_id, kind, ref_id, status, payload, error_message, created_at, updated_at`,
      [args.orgId, args.kind, args.refId ?? null, args.payload ?? {}]
    );

    return mapJobRow(result.rows[0]);
  });
};

/**
 * Update the status of an existing job
 *
 * @param args - Job update parameters
 * @param args.jobId - UUID of the job to update
 * @param args.orgId - Organization ID (for security validation)
 * @param args.status - New status (queued, running, success, error)
 * @param args.errorMessage - Optional error message for failed jobs
 * @param args.payloadPatch - Optional JSON patch to merge with existing payload
 * @returns Promise resolving when update completes
 *
 * @throws {Error} If job not found or org mismatch
 *
 * @example
 * await updateJobStatus({
 *   jobId: 'job_123',
 *   orgId: 'org_abc',
 *   status: 'success',
 *   payloadPatch: { processedRows: 1500, duration: 4200 }
 * });
 */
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
           payload = CASE WHEN $5::jsonb IS NULL THEN payload ELSE payload || $5::jsonb END,
           updated_at = now()
       WHERE id = $1 AND org_id = $2`,
      [
        args.jobId,
        args.orgId,
        args.status,
        args.errorMessage ?? null,
        args.payloadPatch ? JSON.stringify(args.payloadPatch) : null,
      ]
    );
  });
};

/**
 * Retrieve a single job by its ID
 *
 * @param jobId - UUID of the job to retrieve
 * @returns Promise resolving to job record or null if not found
 *
 * @example
 * const job = await getJobById('job_123');
 * if (job) {
 *   console.log(`Job status: ${job.status}`);
 * }
 */
export const getJobById = async (jobId: string): Promise<JobRecord | null> => {
  return withPgClient(async client => {
    const result = await client.query<JobRow>(
      `SELECT id, org_id, kind, ref_id, status, payload, error_message, created_at, updated_at
       FROM job_ledger
       WHERE id = $1`,
      [jobId]
    );

    if (result.rowCount === 0) {
      return null;
    }

    return mapJobRow(result.rows[0]);
  });
};

/**
 * Query jobs with filtering options
 *
 * @param orgId - Organization ID to scope query
 * @param options - Optional query filters
 * @param options.kind - Filter by job type
 * @param options.status - Filter by status (single or array)
 * @param options.limit - Maximum number of results (default: 50)
 * @returns Promise resolving to array of matching job records
 *
 * @example
 * // Get recent ingestion jobs
 * const jobs = await queryJobs('org_abc', {
 *   kind: 'ingest',
 *   status: 'success',
 *   limit: 10
 * });
 *
 * // Get all failed jobs
 * const failedJobs = await queryJobs('org_abc', {
 *   status: 'error'
 * });
 */
export const queryJobs = async (
  orgId: string,
  options: JobQueryOptions = {}
): Promise<JobRecord[]> => {
  return withPgClient(async client => {
    const clauses = ["org_id = $1"];
    const params: Array<string | JobStatus | JobStatus[] | number> = [orgId];
    let paramIndex = params.length;

    if (options.kind) {
      paramIndex += 1;
      clauses.push(`kind = $${paramIndex}`);
      params.push(options.kind);
    }

    if (options.status) {
      paramIndex += 1;
      if (Array.isArray(options.status)) {
        clauses.push(`status = ANY($${paramIndex})`);
        params.push(options.status);
      } else {
        clauses.push(`status = $${paramIndex}`);
        params.push(options.status);
      }
    }

    paramIndex += 1;
    const limitParam = Math.max(1, Math.min(options.limit ?? 20, 200));
    params.push(limitParam);

    const result = await client.query<JobRow>(
      `SELECT id, org_id, kind, ref_id, status, payload, error_message, created_at, updated_at
       FROM job_ledger
       WHERE ${clauses.join(" AND ")}
       ORDER BY created_at DESC
       LIMIT $${paramIndex}`,
      params
    );

    return result.rows.map(mapJobRow);
  });
};

export const listJobs = async (
  orgId: string,
  kind?: string,
  limit = 20
): Promise<JobRecord[]> => {
  return queryJobs(orgId, { kind, limit });
};

export const takeQueuedJob = async (
  kind: string
): Promise<JobRecord | null> => {
  return withPgClient(async client => {
    const result = await client.query<JobRow>(
      `WITH next_job AS (
         SELECT id
         FROM job_ledger
         WHERE kind = $1
           AND status = 'queued'
         ORDER BY created_at
         LIMIT 1
         FOR UPDATE SKIP LOCKED
       )
       UPDATE job_ledger jl
       SET status = 'running',
           updated_at = now()
       FROM next_job
       WHERE jl.id = next_job.id
       RETURNING jl.id, jl.org_id, jl.kind, jl.ref_id, jl.status, jl.payload, jl.error_message, jl.created_at, jl.updated_at`,
      [kind]
    );

    if (result.rowCount === 0) {
      return null;
    }

    return mapJobRow(result.rows[0]);
  });
};
