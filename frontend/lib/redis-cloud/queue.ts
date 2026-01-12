/**
 * Redis Cloud Queue
 *
 * Simple job queue implementation using Redis Cloud.
 * Uses Redis lists and sorted sets for reliable job processing.
 *
 * FEATURES:
 * - Job queuing with priority support
 * - Delayed/scheduled jobs
 * - Job retry with exponential backoff
 * - Dead letter queue for failed jobs
 * - Atomic job claiming (no double-processing)
 *
 * USE CASES:
 * - Report generation
 * - Forecast runs
 * - Data sync jobs
 * - Email sending
 * - Webhook delivery
 *
 * NOTE: For more advanced features (rate limiting, job dependencies, UI),
 * consider using BullMQ which also works with Redis Cloud.
 */

import { getRedisCloudClient, buildKey, withRedisCloud } from "./client";
import { REDIS_CLOUD_CONFIG, isRedisCloudAvailable } from "./config";

// ============================================================================
// Types
// ============================================================================

export interface Job<T = unknown> {
  id: string;
  queue: string;
  data: T;
  priority: number;
  attempts: number;
  maxAttempts: number;
  createdAt: string;
  processAfter?: string; // ISO timestamp for delayed jobs
  lastError?: string;
  lastAttemptAt?: string;
}

export interface QueueStats {
  pending: number;
  delayed: number;
  processing: number;
  failed: number;
}

export type JobHandler<T = unknown> = (job: Job<T>) => Promise<void>;

// ============================================================================
// Logging
// ============================================================================

function log(
  level: "debug" | "info" | "warn" | "error",
  message: string,
  meta?: Record<string, unknown>
): void {
  if (!REDIS_CLOUD_CONFIG.logging.enabled) return;

  const levels = ["debug", "info", "warn", "error"];
  const configLevel = levels.indexOf(REDIS_CLOUD_CONFIG.logging.level);
  const msgLevel = levels.indexOf(level);

  if (msgLevel >= configLevel) {
    const prefix = `[RedisCloud:Queue]`;
    const metaStr = meta ? ` ${JSON.stringify(meta)}` : "";
    console[level](`${prefix} ${message}${metaStr}`);
  }
}

// ============================================================================
// Key Helpers
// ============================================================================

function queueKey(queueName: string, suffix: string): string {
  return buildKey("queue", queueName, suffix);
}

// ============================================================================
// Queue Operations
// ============================================================================

/**
 * Predefined queue names for type safety
 */
export const QUEUES = {
  /** Report generation jobs */
  REPORTS: "reports",
  /** Forecast computation jobs */
  FORECASTS: "forecasts",
  /** Data sync jobs */
  SYNC: "sync",
  /** Email sending jobs */
  EMAIL: "email",
  /** Webhook delivery jobs */
  WEBHOOKS: "webhooks",
  /** Generic background jobs */
  DEFAULT: "default",
} as const;

export type QueueName = (typeof QUEUES)[keyof typeof QUEUES];

/**
 * Generate a unique job ID
 */
function generateJobId(): string {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).substring(2, 10);
  return `job_${timestamp}_${random}`;
}

/**
 * Add a job to a queue
 *
 * @param queueName - Name of the queue
 * @param data - Job payload
 * @param options - Job options
 * @returns Job ID or null on failure
 */
export async function addJob<T>(
  queueName: QueueName | string,
  data: T,
  options: {
    priority?: number; // Higher = sooner (default: 0)
    delay?: number; // Delay in milliseconds
    maxAttempts?: number; // Max retry attempts (default: 3)
    jobId?: string; // Custom job ID (for idempotency)
  } = {}
): Promise<string | null> {
  if (!isRedisCloudAvailable()) {
    log("warn", "Cannot add job - Redis Cloud unavailable");
    return null;
  }

  const client = getRedisCloudClient();
  if (!client) {
    return null;
  }

  const jobId = options.jobId ?? generateJobId();
  const now = new Date();
  const processAfter = options.delay
    ? new Date(now.getTime() + options.delay).toISOString()
    : undefined;

  const job: Job<T> = {
    id: jobId,
    queue: queueName,
    data,
    priority: options.priority ?? 0,
    attempts: 0,
    maxAttempts: options.maxAttempts ?? 3,
    createdAt: now.toISOString(),
    processAfter,
  };

  try {
    const jobJson = JSON.stringify(job);
    const jobKey = queueKey(queueName, `job:${jobId}`);

    if (processAfter) {
      // Delayed job: add to sorted set with process time as score
      const delayedKey = queueKey(queueName, "delayed");
      const score = new Date(processAfter).getTime();

      await client.multi()
        .set(jobKey, jobJson)
        .zadd(delayedKey, score, jobId)
        .exec();

      log("info", `Added delayed job to ${queueName}`, { jobId, processAfter });
    } else {
      // Immediate job: add to pending list with priority
      const pendingKey = queueKey(queueName, "pending");
      const score = Date.now() - (options.priority ?? 0) * 1000000; // Higher priority = lower score

      await client.multi()
        .set(jobKey, jobJson)
        .zadd(pendingKey, score, jobId)
        .exec();

      log("info", `Added job to ${queueName}`, { jobId, priority: options.priority });
    }

    return jobId;
  } catch (error) {
    log("error", "Failed to add job", {
      queue: queueName,
      error: error instanceof Error ? error.message : "Unknown",
    });
    return null;
  }
}

/**
 * Get the next job from a queue (atomic claim)
 *
 * @param queueName - Name of the queue
 * @param processingTimeout - How long the job can be processed (ms, default: 5 min)
 * @returns Job or null if queue is empty
 */
export async function claimJob<T = unknown>(
  queueName: QueueName | string,
  processingTimeout = 5 * 60 * 1000
): Promise<Job<T> | null> {
  if (!isRedisCloudAvailable()) {
    return null;
  }

  const client = getRedisCloudClient();
  if (!client) {
    return null;
  }

  const pendingKey = queueKey(queueName, "pending");
  const processingKey = queueKey(queueName, "processing");
  const delayedKey = queueKey(queueName, "delayed");

  try {
    // First, move any delayed jobs that are ready to pending
    const now = Date.now();
    const readyDelayed = await client.zrangebyscore(delayedKey, 0, now);
    if (readyDelayed.length > 0) {
      for (const jobId of readyDelayed) {
        await client.multi()
          .zrem(delayedKey, jobId)
          .zadd(pendingKey, now, jobId)
          .exec();
      }
    }

    // Atomically move lowest-scored job from pending to processing
    const result = await client.zpopmin(pendingKey);
    if (!result || result.length === 0) {
      return null;
    }

    const jobId = result[0];
    const jobKey = queueKey(queueName, `job:${jobId}`);

    // Get job data
    const jobJson = await client.get(jobKey);
    if (!jobJson) {
      log("warn", "Job data not found", { jobId });
      return null;
    }

    const job = JSON.parse(jobJson) as Job<T>;
    job.attempts += 1;
    job.lastAttemptAt = new Date().toISOString();

    // Add to processing set with timeout score
    const timeoutAt = now + processingTimeout;
    await client.multi()
      .set(jobKey, JSON.stringify(job))
      .zadd(processingKey, timeoutAt, jobId)
      .exec();

    log("debug", `Claimed job from ${queueName}`, { jobId, attempt: job.attempts });
    return job;
  } catch (error) {
    log("error", "Failed to claim job", {
      queue: queueName,
      error: error instanceof Error ? error.message : "Unknown",
    });
    return null;
  }
}

/**
 * Mark a job as completed
 */
export async function completeJob(
  queueName: QueueName | string,
  jobId: string
): Promise<boolean> {
  const result = await withRedisCloud(async (client) => {
    const jobKey = queueKey(queueName, `job:${jobId}`);
    const processingKey = queueKey(queueName, "processing");

    await client.multi()
      .zrem(processingKey, jobId)
      .del(jobKey)
      .exec();

    log("info", `Completed job in ${queueName}`, { jobId });
    return true;
  });
  return result ?? false;
}

/**
 * Mark a job as failed (will retry or go to dead letter)
 */
export async function failJob(
  queueName: QueueName | string,
  jobId: string,
  error: string
): Promise<boolean> {
  const client = getRedisCloudClient();
  if (!client) {
    return false;
  }

  const jobKey = queueKey(queueName, `job:${jobId}`);
  const processingKey = queueKey(queueName, "processing");
  const pendingKey = queueKey(queueName, "pending");
  const failedKey = queueKey(queueName, "failed");

  try {
    const jobJson = await client.get(jobKey);
    if (!jobJson) {
      return false;
    }

    const job = JSON.parse(jobJson) as Job;
    job.lastError = error;

    if (job.attempts < job.maxAttempts) {
      // Retry with exponential backoff
      const backoffMs = Math.min(1000 * Math.pow(2, job.attempts), 60000);
      const retryScore = Date.now() + backoffMs;

      await client.multi()
        .set(jobKey, JSON.stringify(job))
        .zrem(processingKey, jobId)
        .zadd(pendingKey, retryScore, jobId)
        .exec();

      log("warn", `Job failed, will retry`, { jobId, attempt: job.attempts, backoffMs });
    } else {
      // Move to dead letter queue
      await client.multi()
        .set(jobKey, JSON.stringify(job))
        .zrem(processingKey, jobId)
        .zadd(failedKey, Date.now(), jobId)
        .exec();

      log("error", `Job failed permanently`, { jobId, attempts: job.attempts, error });
    }

    return true;
  } catch (err) {
    log("error", "Failed to mark job as failed", {
      jobId,
      error: err instanceof Error ? err.message : "Unknown",
    });
    return false;
  }
}

/**
 * Get queue statistics
 */
export async function getQueueStats(
  queueName: QueueName | string
): Promise<QueueStats | null> {
  return withRedisCloud(async (client) => {
    const pendingKey = queueKey(queueName, "pending");
    const delayedKey = queueKey(queueName, "delayed");
    const processingKey = queueKey(queueName, "processing");
    const failedKey = queueKey(queueName, "failed");

    const [pending, delayed, processing, failed] = await Promise.all([
      client.zcard(pendingKey),
      client.zcard(delayedKey),
      client.zcard(processingKey),
      client.zcard(failedKey),
    ]);

    return { pending, delayed, processing, failed };
  });
}

/**
 * Process jobs from a queue
 *
 * Simple polling-based processor. For production, consider using
 * BRPOPLPUSH or BullMQ for more efficient blocking.
 *
 * @param queueName - Queue to process
 * @param handler - Function to process each job
 * @param options - Processing options
 */
export async function processJobs<T>(
  queueName: QueueName | string,
  handler: JobHandler<T>,
  options: {
    pollIntervalMs?: number;
    maxJobs?: number;
    signal?: AbortSignal;
  } = {}
): Promise<void> {
  const { pollIntervalMs = 1000, maxJobs = Infinity, signal } = options;
  let processed = 0;

  log("info", `Starting job processor for ${queueName}`);

  while (processed < maxJobs) {
    if (signal?.aborted) {
      log("info", "Job processor aborted");
      break;
    }

    const job = await claimJob<T>(queueName);

    if (!job) {
      // No jobs available, wait before polling again
      await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
      continue;
    }

    try {
      await handler(job);
      await completeJob(queueName, job.id);
      processed++;
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : "Unknown error";
      await failJob(queueName, job.id, errorMsg);
    }
  }

  log("info", `Job processor finished`, { processed });
}

export default {
  QUEUES,
  addJob,
  claimJob,
  completeJob,
  failJob,
  getQueueStats,
  processJobs,
};
