# ADR-007: Dual-Redis Architecture

## Status

Accepted

## Date

2026-01-12

## Context

BenchBot uses Redis for various caching and data storage needs. We have two Redis services available:

1. **Upstash Redis** - HTTP-based, serverless-optimized Redis service
2. **Redis Cloud** - Traditional TCP-based Redis Cloud service

Each service has different strengths that align with different use cases. Additionally, free-tier database providers may shut down databases due to inactivity, requiring a keepalive mechanism.

### Problem Statement

- Different workloads have different Redis requirements
- Upstash excels at serverless HTTP requests but has limitations for real-time features
- Redis Cloud excels at persistent connections but has higher connection overhead
- Both free-tier services need periodic activity to prevent deactivation

## Decision

We adopt a **dual-Redis architecture** where each Redis service handles workloads it's optimized for:

### Upstash Redis (HTTP API) - `lib/redis/`

**Connection**: `KV_REST_API_URL` / `KV_REST_API_TOKEN`

Best for serverless-compatible, request-scoped operations:

| Use Case | Why Upstash |
|----------|-------------|
| **Caching** | HTTP API has no connection overhead, perfect for cold starts |
| **Rate Limiting** | Simple increment/check operations, low latency |
| **Idempotency Keys** | Request-scoped, doesn't need persistent connections |
| **Session Storage** | Simple key-value with TTL |
| **Cache Invalidation** | Tag-based invalidation patterns |

### Redis Cloud (TCP) - `lib/redis-cloud/`

**Connection**: `REDIS_URL`

Best for persistent connections and advanced Redis features:

| Use Case | Why Redis Cloud |
|----------|-----------------|
| **Job Queues** | BullMQ-compatible, requires persistent connections |
| **Pub/Sub** | Subscriber connections must stay open |
| **Leaderboards** | Complex sorted set operations |
| **Real-time Events** | Push notifications, live updates |
| **Complex Transactions** | MULTI/EXEC, Lua scripts |

### Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                      BenchBot Redis Architecture                │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌─────────────────────┐      ┌─────────────────────┐          │
│  │   Upstash Redis     │      │   Redis Cloud       │          │
│  │   (HTTP API)        │      │   (TCP)             │          │
│  ├─────────────────────┤      ├─────────────────────┤          │
│  │ • Caching           │      │ • Job Queues        │          │
│  │ • Rate Limiting     │      │ • Pub/Sub           │          │
│  │ • Idempotency       │      │ • Leaderboards      │          │
│  │ • Session Storage   │      │ • Real-time Events  │          │
│  │                     │      │ • Complex Txns      │          │
│  └─────────────────────┘      └─────────────────────┘          │
│           │                            │                        │
│           │  Serverless-optimized      │  Connection-optimized  │
│           │  (no connection pooling)   │  (persistent conns)    │
│           │                            │                        │
│           └──────────────┬─────────────┘                        │
│                          │                                      │
│                    Vercel Functions                             │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### Database Keepalive

To prevent free-tier database deactivation, a daily keepalive cron job pings all databases:

```typescript
// /api/cron/keepalive runs via orchestrator-daily
// Pings: Supabase (Postgres), Upstash Redis, Redis Cloud
```

**Keepalive Strategy:**
- PostgreSQL: Upserts `_keepalive` table row with timestamp
- Upstash: Sets `benchbot:keepalive` key with 48h TTL
- Redis Cloud: Sets `benchbot:keepalive` key with 48h TTL

## Consequences

### Positive

1. **Optimized Performance**: Each workload uses the Redis service best suited for it
2. **Cost Efficiency**: Upstash's pay-per-request model for cacheable operations
3. **Reliability**: Real-time features get persistent connections they need
4. **Graceful Degradation**: Each service can fail independently
5. **Prevents Deactivation**: Daily keepalive ensures databases stay active

### Negative

1. **Increased Complexity**: Two Redis configurations to manage
2. **More Environment Variables**: Separate credentials for each service
3. **Learning Curve**: Developers must know which service to use
4. **Monitoring Overhead**: Two Redis instances to monitor

### Mitigations

- Clear documentation on when to use each service
- Typed exports with clear naming (`lib/redis/` vs `lib/redis-cloud/`)
- Graceful fallback when a service is unavailable
- Health checks in `/api/health` endpoint

## Implementation

### Module Structure

```
lib/
├── redis/                    # Upstash Redis (HTTP)
│   ├── client.ts            # HTTP client
│   ├── config.ts            # Configuration
│   ├── cache.ts             # Caching utilities
│   ├── rate-limit.ts        # Rate limiting
│   ├── idempotency.ts       # Idempotency keys
│   └── index.ts             # Exports
│
└── redis-cloud/              # Redis Cloud (TCP)
    ├── client.ts            # TCP client with pooling
    ├── config.ts            # Configuration
    ├── queue.ts             # Job queue implementation
    ├── pubsub.ts            # Pub/Sub messaging
    └── index.ts             # Exports
```

### Environment Variables

```env
# Upstash Redis (HTTP)
KV_REST_API_URL=https://...upstash.io
KV_REST_API_TOKEN=...

# Redis Cloud (TCP)
REDIS_URL=redis://default:...@redis-xxx.ec2.cloud.redislabs.com:xxxxx
```

### Usage Examples

```typescript
// Caching (use Upstash)
import { redisGet, redisSet } from "@/lib/redis/client";
await redisSet("cache:key", data, 3600);

// Rate limiting (use Upstash)
import { checkRateLimit } from "@/lib/redis/rate-limit";
const allowed = await checkRateLimit("user:123", 100, 60);

// Job queue (use Redis Cloud)
import { addJob, QUEUES } from "@/lib/redis-cloud/queue";
await addJob(QUEUES.REPORTS, { reportId: "123" });

// Real-time notifications (use Redis Cloud)
import { publish, CHANNELS } from "@/lib/redis-cloud/pubsub";
await publish(CHANNELS.REPORT_READY, { reportId: "123" });
```

## Related Documents

- [DATABASE_ARCHITECTURE.md](../DATABASE_ARCHITECTURE.md) - Overall database strategy
- [OBSERVABILITY.md](../OBSERVABILITY.md) - Monitoring and health checks

## References

- [Upstash Redis Documentation](https://upstash.com/docs/redis)
- [Redis Cloud Documentation](https://redis.com/redis-enterprise-cloud/overview/)
- [ioredis GitHub](https://github.com/redis/ioredis)
