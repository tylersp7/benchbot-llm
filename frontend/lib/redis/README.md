# Redis Integration

Server-side caching layer using Upstash Redis for BenchBot dashboard endpoints.

## Overview

This module provides:

- **Read caching** for dashboard API endpoints
- **Rate limiting** for cost-sensitive endpoints (AI, export, forecast)
- **Idempotency** for duplicate request prevention
- **Org-scoped cache versioning** for efficient invalidation
- **Graceful degradation** when Redis is unavailable (fail-open)

## Getting Started

### 1. Create Upstash Account

Get free Redis credentials from [Upstash](https://upstash.com):

1. Sign up at https://upstash.com
2. Create a new Redis database
3. Copy the REST URL and Token

### 2. Configure Environment

Add to your `.env.local`:

```bash
REDIS_ENABLED=true
KV_REST_API_URL=https://your-redis.upstash.io
KV_REST_API_TOKEN=your_upstash_token
```

### 3. Verify Setup

Start the dev server and check logs for Redis operations:

```bash
npm run dev
# Look for: [Redis] GET benchbot:development:... (HIT/MISS)
```

### Development Without Redis

Redis is **optional** for development. When `REDIS_ENABLED=false` (default):

- All cache operations return cache misses (compute runs normally)
- Rate limiting is bypassed
- Idempotency checks are skipped
- No errors are thrown

This allows development without Upstash credentials.

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                      API Request                             │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                    Redis Cache Layer                         │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐  │
│  │   config    │  │   client    │  │   cache-version     │  │
│  │  (TTLs,     │  │  (Upstash   │  │  (Org-level         │  │
│  │   feature   │  │   wrapper)  │  │   invalidation)     │  │
│  │   flags)    │  │             │  │                     │  │
│  └─────────────┘  └─────────────┘  └─────────────────────┘  │
│  ┌─────────────┐  ┌─────────────────────────────────────┐   │
│  │    keys     │  │              cache                   │   │
│  │  (Key gen,  │  │  (cacheGet, cacheSet,               │   │
│  │   hashing)  │  │   cacheGetOrCompute, withCache)     │   │
│  └─────────────┘  └─────────────────────────────────────┘   │
│  ┌─────────────┐  ┌─────────────────────────────────────┐   │
│  │ rate-limit  │  │           idempotency                │   │
│  │  (Fixed     │  │  (Request deduplication,            │   │
│  │   window)   │  │   duplicate prevention)             │   │
│  └─────────────┘  └─────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                    Data Layer (PostgreSQL)                   │
└─────────────────────────────────────────────────────────────┘
```

## Quick Start

### Enable Redis Caching

Set the environment variable:

```bash
REDIS_ENABLED=true
```

When disabled (default), all cache operations gracefully fall through to compute.

### Using cacheGetOrCompute

The primary pattern for adding caching to an endpoint:

```typescript
import { cacheGetOrCompute } from "@/lib/redis";

// In your API handler:
const cacheResult = await cacheGetOrCompute(
  orgId,
  "dashboard", // namespace (determines TTL)
  { metric: "roas" }, // params (included in cache key)
  async () => {
    // Expensive computation here
    return computeData();
  },
  { ttl: 60 } // optional TTL override
);

res.setHeader("X-Cache", cacheResult.cached ? "HIT" : "MISS");
return res.json({ data: cacheResult.data });
```

### Cache Invalidation

When data mutates, invalidate the org's cache:

```typescript
import { invalidateOrgCache } from "@/lib/redis";

// After a successful mutation:
await invalidateOrgCache(orgId);
```

This bumps the org's cache version, causing all existing cached entries to be ignored.

## Key Structure

```
benchbot:{env}:{orgId}:{namespace}:{version}:cv={cacheVersion}:{hash}
```

Example:

```
benchbot:production:org_abc123:dashboard:v1:cv=5:a1b2c3d4e5f67890
```

## Configured Namespaces

| Namespace         | Default TTL  | Use Case                 |
| ----------------- | ------------ | ------------------------ |
| `dashboard`       | 30s          | High-churn metrics       |
| `goals`           | 60s          | Goal progress data       |
| `alerts`          | 120s         | Smart alerts             |
| `recommendations` | 900s (15min) | Platform recommendations |
| `forecast`        | 3600s (1hr)  | Forecast data            |
| `benchmark`       | 7200s (2hr)  | Industry benchmarks      |

## Cached Endpoints

| Endpoint                             | TTL         | Status      |
| ------------------------------------ | ----------- | ----------- |
| `/api/dashboard/goal-progress`       | 60s         | Implemented |
| `/api/dashboard/smart-alerts`        | 120s        | Implemented |
| `/api/dashboard/predictive-insights` | 120s        | Implemented |
| `/api/dashboard/cohort-benchmarks`   | 7200s (2hr) | Implemented |
| `/api/forecast/recommendations`      | 900s        | Implemented |

## Cache Invalidation Triggers

| Endpoint                       | Trigger                |
| ------------------------------ | ---------------------- |
| `POST /api/onboarding/answers` | Goals/industry changes |
| `POST /api/data-sources/sync`  | Metrics data sync      |

## Rate Limiting

Fixed-window rate limiting protects expensive endpoints from abuse.

### Configuration

| Endpoint Pattern | Limit  | Window |
| ---------------- | ------ | ------ |
| `api/ai/*`       | 10 req | 60s    |
| `api/forecast/*` | 20 req | 60s    |
| `api/export/*`   | 5 req  | 60s    |

### Using checkRateLimit

```typescript
import { checkRateLimit, sendRateLimitResponse } from "@/lib/redis";

const result = await checkRateLimit(userId, "api/ai/ask-analyst");

if (!result.allowed) {
  return sendRateLimitResponse(res, result);
}

// Continue with request handling
```

### Using withRateLimit HOF

```typescript
import { withRateLimit } from "@/lib/redis";
import { getAuth } from "@clerk/nextjs/server";

async function handler(req, res) {
  // Your handler logic
}

export default withRateLimit({
  getUserId: req => getAuth(req).userId,
})(handler);
```

### Response Headers

Rate-limited endpoints return standard headers:

- `X-RateLimit-Limit` - Maximum requests per window
- `X-RateLimit-Remaining` - Requests remaining
- `X-RateLimit-Reset` - Unix timestamp when window resets
- `Retry-After` - Seconds until reset (on 429 only)

## Idempotency

Request deduplication prevents duplicate processing of expensive operations.

### Configuration

| Endpoint Pattern        | TTL    |
| ----------------------- | ------ |
| `api/ai/ask-analyst`    | 30 min |
| `api/export/*`          | 60 min |
| `api/data-sources/sync` | 30 min |

### Using executeWithIdempotency

```typescript
import { executeWithIdempotency } from "@/lib/redis";

const { data, cached } = await executeWithIdempotency(
  "POST",
  "/api/ai/ask-analyst",
  { question: "What is my ROAS?" },
  async () => {
    return await processAIRequest(question);
  },
  { orgId, userId, ttl: 1800 }
);

if (cached) {
  console.log("Returned cached response");
}
```

### Using withIdempotencyHandler HOF

```typescript
import { withIdempotencyHandler } from "@/lib/redis";
import { getAuth } from "@clerk/nextjs/server";

async function handler(req, res) {
  // Your POST handler logic
}

export default withIdempotencyHandler({
  getOrgId: req => getAuth(req).orgId,
  getUserId: req => getAuth(req).userId,
})(handler);
```

### Response Headers

Idempotent endpoints return:

- `X-Idempotency-Key` - The hash used for deduplication
- `X-Idempotency-Cached` - "true" if result was cached

## Debugging

### X-Cache Header

All cached endpoints return an `X-Cache` header:

- `HIT` - Served from cache
- `MISS` - Computed fresh, now cached
- `BYPASS` - Cache skipped (e.g., force_refresh=true)

### Logs

In development, cache operations log timing information:

```
[Redis] GET benchbot:dev:org_123:dashboard:v1:cv=1:abc123 - 2.3ms (HIT)
[Redis] SET benchbot:dev:org_123:dashboard:v1:cv=1:abc123 - 1.1ms
```

## Testing

Run Redis unit tests:

```bash
npm run test:unit -- --testPathPattern="lib/redis"
```

## Files

| File               | Purpose                                                   |
| ------------------ | --------------------------------------------------------- |
| `config.ts`        | Configuration, feature flags, namespace TTLs, rate limits |
| `client.ts`        | Upstash Redis client wrapper with graceful fallback       |
| `keys.ts`          | Cache key generation and hashing utilities                |
| `cache-version.ts` | Org-scoped cache version management                       |
| `cache.ts`         | High-level cache primitives (get, set, getOrCompute)      |
| `rate-limit.ts`    | Fixed-window rate limiting with HOF                       |
| `idempotency.ts`   | Request deduplication and duplicate prevention            |
| `index.ts`         | Public exports                                            |

## Environment Variables

```bash
# Required
REDIS_ENABLED=false              # Feature flag (default: false)
KV_REST_API_URL=                 # Upstash REST URL
KV_REST_API_TOKEN=               # Upstash REST token

# Optional
REDIS_LOG_LEVEL=info             # debug | info | warn | error
```
