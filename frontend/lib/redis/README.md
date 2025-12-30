# Redis Integration

Server-side caching layer using Upstash Redis for BenchBot dashboard endpoints.

## Overview

This module provides:
- **Read caching** for dashboard API endpoints
- **Org-scoped cache versioning** for efficient invalidation
- **Graceful degradation** when Redis is unavailable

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
import { cacheGetOrCompute } from '@/lib/redis';

// In your API handler:
const cacheResult = await cacheGetOrCompute(
  orgId,
  'dashboard',           // namespace (determines TTL)
  { metric: 'roas' },    // params (included in cache key)
  async () => {
    // Expensive computation here
    return computeData();
  },
  { ttl: 60 }            // optional TTL override
);

res.setHeader('X-Cache', cacheResult.cached ? 'HIT' : 'MISS');
return res.json({ data: cacheResult.data });
```

### Cache Invalidation

When data mutates, invalidate the org's cache:

```typescript
import { invalidateOrgCache } from '@/lib/redis';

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

| Namespace | Default TTL | Use Case |
|-----------|-------------|----------|
| `dashboard` | 30s | High-churn metrics |
| `goals` | 60s | Goal progress data |
| `alerts` | 120s | Smart alerts |
| `recommendations` | 900s (15min) | Platform recommendations |
| `forecast` | 3600s (1hr) | Forecast data |
| `benchmark` | 7200s (2hr) | Industry benchmarks |

## Cached Endpoints

| Endpoint | TTL | Status |
|----------|-----|--------|
| `/api/dashboard/goal-progress` | 60s | Implemented |
| `/api/dashboard/smart-alerts` | 120s | Implemented |
| `/api/dashboard/predictive-insights` | 120s | Implemented |
| `/api/dashboard/cohort-benchmarks` | 7200s (2hr) | Implemented |
| `/api/forecast/recommendations` | 900s | Implemented |

## Cache Invalidation Triggers

| Endpoint | Trigger |
|----------|---------|
| `POST /api/onboarding/answers` | Goals/industry changes |
| `POST /api/data-sources/sync` | Metrics data sync |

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

| File | Purpose |
|------|---------|
| `config.ts` | Configuration, feature flags, namespace TTLs |
| `client.ts` | Upstash Redis client wrapper with graceful fallback |
| `keys.ts` | Cache key generation and hashing utilities |
| `cache-version.ts` | Org-scoped cache version management |
| `cache.ts` | High-level cache primitives (get, set, getOrCompute) |
| `index.ts` | Public exports |

## Environment Variables

```bash
# Required
REDIS_ENABLED=false              # Feature flag (default: false)
KV_REST_API_URL=                 # Upstash REST URL
KV_REST_API_TOKEN=               # Upstash REST token

# Optional
REDIS_LOG_LEVEL=info             # debug | info | warn | error
```
