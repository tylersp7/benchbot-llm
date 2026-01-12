/**
 * Redis Cloud Module
 *
 * TCP-based Redis client for workloads requiring persistent connections.
 * Complements Upstash Redis (HTTP) which handles serverless caching.
 *
 * ARCHITECTURE OVERVIEW:
 *
 * ┌─────────────────────────────────────────────────────────────────┐
 * │                      BenchBot Redis Architecture                │
 * ├─────────────────────────────────────────────────────────────────┤
 * │                                                                 │
 * │  ┌─────────────────────┐      ┌─────────────────────┐          │
 * │  │   Upstash Redis     │      │   Redis Cloud       │          │
 * │  │   (HTTP API)        │      │   (TCP)             │          │
 * │  ├─────────────────────┤      ├─────────────────────┤          │
 * │  │ • Caching           │      │ • Job Queues        │          │
 * │  │ • Rate Limiting     │      │ • Pub/Sub           │          │
 * │  │ • Idempotency       │      │ • Leaderboards      │          │
 * │  │ • Session Storage   │      │ • Real-time Events  │          │
 * │  │                     │      │ • Complex Txns      │          │
 * │  └─────────────────────┘      └─────────────────────┘          │
 * │           │                            │                        │
 * │           │  Serverless-optimized      │  Connection-optimized  │
 * │           │  (no connection pooling)   │  (persistent conns)    │
 * │           │                            │                        │
 * │           └──────────────┬─────────────┘                        │
 * │                          │                                      │
 * │                    Vercel Functions                             │
 * │                                                                 │
 * └─────────────────────────────────────────────────────────────────┘
 *
 * USAGE:
 *
 * ```typescript
 * // Client for direct Redis operations
 * import { getRedisCloudClient, withRedisCloud } from '@/lib/redis-cloud';
 *
 * // Pub/Sub for real-time notifications
 * import { publish, subscribe, notifyReportReady } from '@/lib/redis-cloud/pubsub';
 *
 * // Queue for background jobs
 * import { addJob, processJobs, QUEUES } from '@/lib/redis-cloud/queue';
 * ```
 *
 * ENVIRONMENT VARIABLES:
 * - REDIS_URL: Redis Cloud connection URL (required)
 * - REDIS_CLOUD_CONNECT_TIMEOUT_MS: Connection timeout (default: 5000)
 * - REDIS_CLOUD_COMMAND_TIMEOUT_MS: Command timeout (default: 3000)
 * - REDIS_CLOUD_LOG_LEVEL: Logging level (default: info)
 */

// Configuration
export { REDIS_CLOUD_CONFIG, isRedisCloudAvailable } from "./config";
export type { RedisCloudConfig } from "./config";

// Client
export {
  getRedisCloudClient,
  closeRedisCloudConnection,
  withRedisCloud,
  buildKey,
  redisCloudHealthCheck,
} from "./client";

// Pub/Sub
export {
  CHANNELS,
  subscribe,
  publish,
  publishEvent,
  notifyReportReady,
  notifyForecastComplete,
  notifySyncComplete,
  notifyAlertTriggered,
  closeSubscriber,
} from "./pubsub";
export type { ChannelName } from "./pubsub";

// Queue
export {
  QUEUES,
  addJob,
  claimJob,
  completeJob,
  failJob,
  getQueueStats,
  processJobs,
} from "./queue";
export type { Job, QueueStats, JobHandler, QueueName } from "./queue";
