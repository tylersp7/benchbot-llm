/**
 * Backfill Processor Cron Job
 *
 * Processes queued and running backfill jobs by fetching historical data
 * in 30-day chunks from connected providers.
 *
 * This cron job runs every 5 minutes to process pending backfill work.
 * Each invocation processes one chunk per active job to avoid timeouts.
 *
 * @module pages/api/cron/process-backfill
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { withPgClient } from "@/lib/server/db";
import { validateCronRequest } from "@/lib/cron-middleware";
import { queryJobs, type JobRecord } from "@/lib/server/job-ledger";
import {
  BACKFILL_JOB_KIND,
  getNextChunk,
  updateBackfillProgress,
  failBackfillJob,
  type BackfillJobPayload,
} from "@/lib/server/backfill/manager";
import {
  fetchGoogleAdsData,
  fetchGA4Data,
  fetchMetaAdsData,
  fetchLinkedInAdsData,
  fetchTikTokAdsData,
  fetchShopifyData,
  fetchHubSpotData,
  fetchSalesforceData,
  fetchGscData,
  fetchGbpData,
  type FetcherDateRange,
} from "@/lib/server/provider-fetchers";
import { persistRawAndNormalizedMetrics } from "@/lib/server/normalization";
import { decryptCredentials } from "@/lib/server/crypto-utils";
import { isObject } from "@/lib/type-guards";
import type { UnifiedFact } from "@/lib/server/etl";

// Map provider names to their fetcher functions
const BACKFILL_FETCHERS: Record<
  string,
  (
    orgId: string,
    credentials: Record<string, unknown>,
    dateRange?: FetcherDateRange
  ) => Promise<UnifiedFact[]>
> = {
  google_ads: fetchGoogleAdsData,
  ga4: fetchGA4Data,
  meta_ads: fetchMetaAdsData,
  linkedin_ads: fetchLinkedInAdsData,
  tiktok_ads: fetchTikTokAdsData,
  shopify: fetchShopifyData,
  hubspot: fetchHubSpotData,
  salesforce: fetchSalesforceData,
  gsc: fetchGscData,
  gbp_insights: fetchGbpData,
};

interface ProcessResult {
  jobId: string;
  provider: string;
  chunk: string;
  rowsInserted: number;
  status: "success" | "error";
  error?: string;
}

/**
 * Load credentials for a specific provider
 */
async function loadProviderCredentials(
  orgId: string,
  provider: string
): Promise<Record<string, unknown> | null> {
  return withPgClient(async client => {
    const result = await client.query<{
      metadata_json: Record<string, unknown>;
    }>(
      `SELECT metadata_json FROM data_sources
       WHERE org_id = $1 AND source_type = $2 AND status = 'connected'
       LIMIT 1`,
      [orgId, provider]
    );

    if (result.rows.length === 0) {
      return null;
    }

    const metadata = result.rows[0].metadata_json ?? {};
    if (isObject(metadata.credentials)) {
      return decryptCredentials(metadata.credentials);
    }

    return null;
  });
}

/**
 * Process a single backfill job chunk
 */
async function processJobChunk(job: JobRecord): Promise<ProcessResult> {
  const payload = job.payload as unknown as BackfillJobPayload;
  const { provider } = payload;

  // Check if cancelled
  if (payload.cancelled) {
    return {
      jobId: job.id,
      provider,
      chunk: "cancelled",
      rowsInserted: 0,
      status: "error",
      error: "Job was cancelled",
    };
  }

  // Get next chunk to process
  const chunk = getNextChunk(job);
  if (!chunk) {
    return {
      jobId: job.id,
      provider,
      chunk: "complete",
      rowsInserted: 0,
      status: "success",
    };
  }

  const chunkLabel = `${chunk.startDate} to ${chunk.endDate}`;

  try {
    // Get the fetcher for this provider
    const fetcher = BACKFILL_FETCHERS[provider];
    if (!fetcher) {
      throw new Error(`No backfill fetcher for provider: ${provider}`);
    }

    // Load credentials
    const credentials = await loadProviderCredentials(job.orgId, provider);
    if (!credentials) {
      throw new Error(`No credentials found for ${provider}`);
    }

    // Fetch historical data for this chunk
    const dateRange: FetcherDateRange = {
      startDate: chunk.startDate,
      endDate: chunk.endDate,
    };

    const facts = await fetcher(job.orgId, credentials, dateRange);

    // Persist the data
    const { normalizedInserted } = await withPgClient(async client =>
      persistRawAndNormalizedMetrics(client, provider, facts)
    );

    // Update job progress
    await updateBackfillProgress(job.id, job.orgId, normalizedInserted);

    return {
      jobId: job.id,
      provider,
      chunk: chunkLabel,
      rowsInserted: normalizedInserted,
      status: "success",
    };
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";

    // Mark job as failed
    await failBackfillJob(
      job.id,
      job.orgId,
      `Chunk ${chunkLabel} failed: ${errorMessage}`
    );

    return {
      jobId: job.id,
      provider,
      chunk: chunkLabel,
      rowsInserted: 0,
      status: "error",
      error: errorMessage,
    };
  }
}

/**
 * Get all active backfill jobs across all orgs
 */
async function getActiveBackfillJobs(): Promise<JobRecord[]> {
  return withPgClient(async client => {
    const result = await client.query<JobRecord>(
      `SELECT id, org_id as "orgId", kind, ref_id as "refId", status, payload, error_message as "errorMessage", created_at as "createdAt", updated_at as "updatedAt"
       FROM job_ledger
       WHERE kind = $1 AND status IN ('queued', 'running')
       ORDER BY created_at ASC
       LIMIT 10`,
      [BACKFILL_JOB_KIND]
    );

    return result.rows;
  });
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  // Validate cron authentication
  const authResult = validateCronRequest(req);
  if (!authResult.authorized) {
    return res.status(authResult.status).json({ error: authResult.error });
  }

  try {
    // Get all active backfill jobs
    const activeJobs = await getActiveBackfillJobs();

    if (activeJobs.length === 0) {
      return res.status(200).json({
        ok: true,
        message: "No active backfill jobs",
        processed: [],
      });
    }

    // Process one chunk for each active job
    const results: ProcessResult[] = [];
    for (const job of activeJobs) {
      const result = await processJobChunk(job);
      results.push(result);

      // Stop if we've processed too many to avoid timeout
      if (results.length >= 5) {
        break;
      }
    }

    const successful = results.filter(r => r.status === "success").length;
    const failed = results.filter(r => r.status === "error").length;
    const totalRows = results.reduce((sum, r) => sum + r.rowsInserted, 0);

    console.log(
      `[process-backfill] Processed ${results.length} chunks: ${successful} success, ${failed} failed, ${totalRows} rows`
    );

    return res.status(200).json({
      ok: true,
      message: `Processed ${results.length} backfill chunks`,
      summary: {
        successful,
        failed,
        totalRows,
      },
      processed: results,
    });
  } catch (error) {
    console.error("[process-backfill] Cron job failed:", error);
    return res.status(500).json({
      error: error instanceof Error ? error.message : "Internal server error",
    });
  }
}
