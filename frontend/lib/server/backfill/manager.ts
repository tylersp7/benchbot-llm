/**
 * Backfill Manager
 *
 * Orchestrates historical data backfill operations for connected providers.
 * Uses the job_ledger system for async job tracking and progress updates.
 *
 * Backfills are chunked into 30-day segments to:
 * - Prevent API timeouts
 * - Allow partial retries on failure
 * - Provide granular progress tracking
 *
 * @module lib/server/backfill/manager
 */

import {
  createJob,
  updateJobStatus,
  queryJobs,
  getJobById,
  type JobRecord,
} from "../job-ledger";
import { withPgClient } from "../db";

export const BACKFILL_JOB_KIND = "backfill";
const CHUNK_SIZE_DAYS = 30;

export interface BackfillJobPayload {
  provider: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  chunksTotal: number;
  chunksCompleted: number;
  currentChunkStart?: string;
  currentChunkEnd?: string;
  rowsInserted: number;
  cancelled?: boolean;
}

export interface BackfillParams {
  orgId: string;
  provider: string;
  startDate: string;
  endDate: string;
}

export interface DateChunk {
  startDate: string;
  endDate: string;
  index: number;
}

/**
 * Parse a YYYY-MM-DD string to a Date object
 */
function parseDate(dateStr: string): Date {
  const [year, month, day] = dateStr.split("-").map(Number);
  return new Date(year, month - 1, day);
}

/**
 * Format a Date object to YYYY-MM-DD string
 */
function formatDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Calculate the number of days between two dates
 */
function daysBetween(start: Date, end: Date): number {
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.ceil((end.getTime() - start.getTime()) / msPerDay);
}

/**
 * Split a date range into 30-day chunks
 *
 * @param startDate - Start date (YYYY-MM-DD)
 * @param endDate - End date (YYYY-MM-DD)
 * @returns Array of date chunks with index
 */
export function chunkDateRange(
  startDate: string,
  endDate: string
): DateChunk[] {
  const chunks: DateChunk[] = [];
  const start = parseDate(startDate);
  const end = parseDate(endDate);

  let chunkStart = new Date(start);
  let index = 0;

  while (chunkStart < end) {
    const chunkEnd = new Date(chunkStart);
    chunkEnd.setDate(chunkEnd.getDate() + CHUNK_SIZE_DAYS - 1);

    // Don't exceed the end date
    const actualEnd = chunkEnd > end ? end : chunkEnd;

    chunks.push({
      startDate: formatDate(chunkStart),
      endDate: formatDate(actualEnd),
      index,
    });

    // Move to next chunk
    chunkStart = new Date(actualEnd);
    chunkStart.setDate(chunkStart.getDate() + 1);
    index++;
  }

  return chunks;
}

/**
 * Create a new backfill job
 *
 * @param params - Backfill parameters
 * @returns The created job record
 */
export async function createBackfillJob(
  params: BackfillParams
): Promise<JobRecord> {
  const { orgId, provider, startDate, endDate } = params;

  // Calculate chunks
  const chunks = chunkDateRange(startDate, endDate);

  const payload: BackfillJobPayload = {
    provider,
    startDate,
    endDate,
    chunksTotal: chunks.length,
    chunksCompleted: 0,
    rowsInserted: 0,
  };

  return createJob({
    orgId,
    kind: BACKFILL_JOB_KIND,
    refId: provider,
    payload: payload as unknown as Record<string, unknown>,
  });
}

/**
 * Get the next chunk to process for a backfill job
 *
 * @param job - The backfill job record
 * @returns The next chunk to process, or null if complete
 */
export function getNextChunk(job: JobRecord): DateChunk | null {
  const payload = job.payload as unknown as BackfillJobPayload;

  if (payload.chunksCompleted >= payload.chunksTotal) {
    return null;
  }

  const chunks = chunkDateRange(payload.startDate, payload.endDate);
  return chunks[payload.chunksCompleted] || null;
}

/**
 * Update backfill progress after processing a chunk
 *
 * @param jobId - Job ID
 * @param orgId - Organization ID
 * @param rowsInserted - Number of rows inserted in this chunk
 */
export async function updateBackfillProgress(
  jobId: string,
  orgId: string,
  rowsInserted: number
): Promise<void> {
  // Get current job to calculate new values
  const job = await getJobById(jobId);
  if (!job) {
    throw new Error(`Backfill job ${jobId} not found`);
  }

  const payload = job.payload as unknown as BackfillJobPayload;
  const newChunksCompleted = payload.chunksCompleted + 1;
  const newRowsInserted = payload.rowsInserted + rowsInserted;
  const isComplete = newChunksCompleted >= payload.chunksTotal;

  await updateJobStatus({
    jobId,
    orgId,
    status: isComplete ? "success" : "running",
    payloadPatch: {
      chunksCompleted: newChunksCompleted,
      rowsInserted: newRowsInserted,
    },
  });
}

/**
 * Mark a backfill job as failed
 *
 * @param jobId - Job ID
 * @param orgId - Organization ID
 * @param errorMessage - Error description
 */
export async function failBackfillJob(
  jobId: string,
  orgId: string,
  errorMessage: string
): Promise<void> {
  await updateJobStatus({
    jobId,
    orgId,
    status: "error",
    errorMessage,
  });
}

/**
 * Cancel a backfill job
 *
 * @param jobId - Job ID
 * @param orgId - Organization ID
 */
export async function cancelBackfillJob(
  jobId: string,
  orgId: string
): Promise<void> {
  await updateJobStatus({
    jobId,
    orgId,
    status: "error",
    errorMessage: "Cancelled by user",
    payloadPatch: { cancelled: true },
  });
}

/**
 * List backfill jobs for an organization
 *
 * @param orgId - Organization ID
 * @param limit - Maximum number of jobs to return
 * @returns Array of backfill job records
 */
export async function listBackfillJobs(
  orgId: string,
  limit = 20
): Promise<JobRecord[]> {
  return queryJobs(orgId, { kind: BACKFILL_JOB_KIND, limit });
}

/**
 * Get backfill job by ID with validation
 *
 * @param jobId - Job ID
 * @param orgId - Organization ID for validation
 * @returns Job record or null
 */
export async function getBackfillJob(
  jobId: string,
  orgId: string
): Promise<JobRecord | null> {
  const job = await getJobById(jobId);

  if (!job) {
    return null;
  }

  // Validate org ownership
  if (job.orgId !== orgId) {
    return null;
  }

  // Validate job kind
  if (job.kind !== BACKFILL_JOB_KIND) {
    return null;
  }

  return job;
}

/**
 * Check if there's already an active backfill for a provider
 *
 * @param orgId - Organization ID
 * @param provider - Provider name
 * @returns True if there's an active backfill
 */
export async function hasActiveBackfill(
  orgId: string,
  provider: string
): Promise<boolean> {
  const jobs = await queryJobs(orgId, {
    kind: BACKFILL_JOB_KIND,
    status: ["queued", "running"],
    limit: 100,
  });

  return jobs.some(job => {
    const payload = job.payload as unknown as BackfillJobPayload;
    return payload.provider === provider;
  });
}

/**
 * Get connected providers that support backfill
 *
 * @param orgId - Organization ID
 * @returns Array of provider codes with connection info
 */
export async function getBackfillableProviders(orgId: string): Promise<
  Array<{
    provider: string;
    name: string;
    icon: string;
    lastSyncAt: string | null;
  }>
> {
  // Providers that support date range queries
  const BACKFILLABLE_PROVIDERS = new Set([
    "google_ads",
    "ga4",
    "meta_ads",
    "linkedin_ads",
    "tiktok_ads",
    "shopify",
    "woocommerce",
    "bigcommerce",
    "hubspot",
    "salesforce",
    "gsc",
    "gbp_insights",
  ]);

  return withPgClient(async client => {
    const result = await client.query<{
      type: string;
      last_synced_at: string | null;
    }>(
      `SELECT type, last_synced_at
       FROM data_sources
       WHERE org_id = $1 AND status = 'connected'`,
      [orgId]
    );

    // Import provider registry for display names
    const { getProviderByDataSourceType } = await import(
      "../../provider-registry"
    );

    return result.rows
      .filter(row => BACKFILLABLE_PROVIDERS.has(row.type))
      .map(row => {
        const provider = getProviderByDataSourceType(row.type);
        return {
          provider: row.type,
          name: provider?.name || row.type,
          icon: provider?.icon || "📦",
          lastSyncAt: row.last_synced_at,
        };
      });
  });
}
