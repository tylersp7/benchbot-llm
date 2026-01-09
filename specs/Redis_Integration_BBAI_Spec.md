## **Redis Integration Spec for BenchBot**

### **Goals**

* Reduce Postgres load by caching expensive reads and derived results.  
* Improve end to end latency for dashboards, reports, and recommendations.  
* Add shared, cross instance state for rate limiting, locks, idempotency, and job coordination.  
* Preserve strict org isolation and transparent, auditable behavior.

---

## **1\. Platform Choice and Topology**

### **Provider**

* **Upstash Redis** (HTTP based) is usually the cleanest fit for Vercel and serverless concurrency.  
* **Redis Cloud** (TCP) is also fine if you control runtime and connection reuse.

### **Connection Model**

* Prefer **one shared Redis instance** per environment (dev, staging, prod).  
* Use **logical key namespaces** to isolate tenants and features, not separate databases.

### **Environments**

* `REDIS_URL` (or `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`)  
* `REDIS_KEY_PREFIX` (example: `benchbot:prod`)  
* `REDIS_DEFAULT_TTL_SECONDS` (example: `300`)  
* `REDIS_ENABLED` boolean for safe rollout and fast disable.

---

## **2\. Core Use Cases**

### **2.1 Read Through Cache for Hot Queries**

Cache the most common, most expensive reads. Start with:

* Dashboard aggregates (per org, per date range, per channel).  
* “Latest run” and “current forecast snapshot” lookups.  
* Widget datasets used repeatedly across sessions.  
* Report Builder export inputs (not the final PDF bytes initially, unless needed).

**Pattern**

* Read from Redis first.  
* On miss, compute or query Postgres, then store in Redis with TTL.  
* Use small TTLs for frequently changing data; longer TTLs for historical ranges.

**Suggested TTLs**

* Near real time dashboard: 30 to 120 seconds.  
* Forecast snapshots (per run id): 1 to 24 hours.  
* Historical aggregates older than 30 days: 6 to 24 hours.

### **2.2 Cache Derived Artifacts, Not Raw Rows**

Cache computed “view models” so the API can respond without recomputation:

* Normalized series for charts.  
* Attribution rollups.  
* Recommendation inputs and scoring results.  
* External signal blends and per org signal summaries.

### **2.3 Request Coalescing and Stampede Protection**

Prevent 50 concurrent requests from recomputing the same dataset:

* Use a short lived lock key for a given cache key.  
* If lock is held, either wait briefly then recheck cache, or serve stale if available.

### **2.4 Background Jobs and Queues**

If you have workloads that exceed request budgets or are bursty:

* Use Redis as a queue backend (BullMQ is a common TypeScript choice).  
* Jobs: forecast runs, external signal refresh, report generation, data imports.

If you are all serverless, prefer a managed queue system or serverless friendly approach; Redis queues can still work, but you must ensure you have a worker runtime that stays alive long enough.

### **2.5 Rate Limiting and Abuse Protection**

Redis is ideal for per org and per user limits:

* API endpoints: exports, imports, model runs, LLM calls.  
* Use sliding window or token bucket implemented via Lua or atomic increments.

### **2.6 Distributed Locks for Mutations**

Use locks to ensure single writer behavior where needed:

* One forecast run per org per model per time window.  
* One external signal refresh per org at a time.  
* Avoid duplicate report generation.

### **2.7 Idempotency for Writes**

For endpoints like “create report export”:

* Generate an idempotency key (client provided or server generated).  
* Store request hash and resulting resource id in Redis for 10 to 60 minutes.  
* Repeat requests return the same result without reprocessing.

### **2.8 Pub Sub for Real Time Updates**

Optional, but useful if you want live UI updates:

* Publish “forecast run completed” or “export ready”.  
* Subscribers can be websocket server or a lightweight notifier.

---

## **3\. Keyspace Design and Org Isolation**

### **Key Naming**

All keys must include:

* environment prefix  
* org id  
* feature namespace  
* version tag

Example format:  
`{prefix}:{orgId}:{feature}:{version}:{hash}`

Examples:

* `benchbot:prod:org_123:dash:v2:ch=googleAds:range=2025-12-01..2025-12-29`  
* `benchbot:prod:org_123:forecast:v1:run=run_987:snapshot`  
* `benchbot:prod:org_123:lock:v1:dashKey=<hash>`

### **Hashing**

For long parameter sets, hash a canonical JSON string:

* Canonicalize by sorting keys.  
* Use SHA256 and base64url.

### **Multi tenant Safety**

Never cache anything without org id in the key. Even “global” lookups should be explicitly marked and validated.

---

## **4\. Cache Invalidation Strategy**

### **Default: TTL First**

For most dashboard and analytics data, TTL is enough and simpler.

### **Event Based Busting for Critical Keys**

When mutations happen, proactively delete or bump a version:

* After new uploads finish ingest: bump `orgCacheVersion` key.  
* After forecast run completes: delete `forecast:latest` and any dependent keys.

**Recommended approach**

* Maintain `benchbot:{env}:{orgId}:cacheVersion` integer.  
* Include it in all cache keys.  
* When data changes, increment it. Old keys naturally become unreachable and expire.

---

## **5\. Data Efficiency and Compression**

### **Serialization**

* Use JSON for portability initially.  
* For large payloads, consider MessagePack later.

### **Compression**

* Only compress above a threshold, example 50 KB.  
* Use `lz4` or `gzip` depending on runtime constraints.  
* Store metadata: `encoding=json|msgpack`, `compression=none|lz4`.

---

## **6\. Observability and Safety**

### **Metrics to Track**

* Cache hit rate per feature namespace.  
* Median and p95 read latency with and without cache.  
* Postgres query count and time per request.  
* Redis errors, timeouts, and fallback counts.  
* Lock contention rate and average wait.

### **Logging**

* Log cache key namespace and size, not raw content.  
* Include org id and request id.

### **Fallback Behavior**

* If Redis fails, system must continue using Postgres.  
* Redis timeouts must be short, example 50 to 150 ms, with a single retry maximum.  
* Do not let Redis issues cascade into user visible outages.

---

## **7\. Implementation Plan**

### **7.1 Add Redis Client Wrapper**

Create: `src/redis/client.ts`, `src/redis/cache.ts`

Responsibilities:

* Initialize client once per runtime instance.  
* Support `getJson`, `setJson`, `del`, `incr`, `acquireLock`, `releaseLock`.  
* Implement safe timeouts and fallback.

// src/redis/cache.ts

import crypto from "crypto";

export type CacheOptions \= {

  ttlSeconds: number;

  allowStale?: boolean;

};

export function stableHash(input: unknown): string {

  const json \= JSON.stringify(input, Object.keys(input as any).sort());

  return crypto.createHash("sha256").update(json).digest("base64url");

}

export function keyOf(args: {

  prefix: string;

  env: string;

  orgId: string;

  ns: string;

  version: string;

  cacheVersion: number;

  params: unknown;

}): string {

  const h \= stableHash(args.params);

  return \`${args.prefix}:${args.env}:${args.orgId}:${args.ns}:${args.version}:cv=${args.cacheVersion}:${h}\`;

}

### **7.2 Introduce a Cache Version Per Org**

Create helper: `getOrgCacheVersion(orgId)`

* Default to 1 if missing.  
* Store in Redis with very long TTL or no TTL.

Mutation hook:

* After ingestion commit, forecast completion, or settings change that affects outputs, call `bumpOrgCacheVersion(orgId)`.

### **7.3 Wrap High Value Endpoints**

Start with these API routes:

* `GET /api/dashboard/widgets`  
* `GET /api/forecasts/latest`  
* `GET /api/recommendations`  
* `POST /api/reports/export` (idempotency, plus caching inputs)

Implementation pattern:

* Build cache key from orgId, route, version, params.  
* Attempt `get`.  
* If miss, attempt lock.  
* Compute.  
* Set cache and release lock.

### **7.4 Add Rate Limiting Middleware**

For endpoints that trigger cost:

* Exports, forecast runs, LLM calls, external signal refresh.

Key example:  
`rate:{orgId}:{endpoint}:{windowStart}`

### **7.5 Add Idempotency for Mutating Jobs**

For report export:

* Require `Idempotency-Key` header; generate server side if absent and return it.  
* Store mapping for 30 minutes:  
  `idempo:{orgId}:{key}` → `{ requestHash, resultId }`

### **7.6 Optional, Queue for Long Running Tasks**

If you already have a worker process, add BullMQ:

* `forecast-run` queue  
* `signal-refresh` queue  
* `report-export` queue

If not, defer this and still use Redis locks and idempotency first.

---

## **8\. Acceptance Criteria**

### **Performance**

* Dashboard endpoints show at least a 40 percent reduction in Postgres queries per request at steady state.  
* p95 response time improves measurably for cached routes (target under 3 seconds render remains satisfied, with headroom).

### **Correctness**

* No cross org data leakage; keys are org scoped and tested.  
* Cache invalidation works via org cache version bump on ingest and forecast completion.  
* Redis outages do not break core workflows; graceful fallback works.

### **Observability**

* Hit rate, fallback rate, and lock contention are visible in logs or metrics dashboard.  
* Alarms exist for high Redis error rate and sudden hit rate drops.

---

## **9\. Test Plan**

### **Unit Tests**

* Key builder determinism, hashing, org scoping.  
* Cache version inclusion.  
* Idempotency: same key returns same result id, different payload rejects or creates new key based on policy.

### **Integration Tests**

* Cache hit after first request; miss after bump.  
* Concurrent request coalescing: only one computes, others wait or reuse.

### **Load Test**

* Simulate bursty dashboard traffic for one org and many orgs.  
* Validate Postgres CPU and query counts drop, and Redis stays within limits.

---

## **10\. Rollout Plan**

* Phase 1: Redis client, cache wrapper, metrics, and one endpoint behind `REDIS_ENABLED`.  
* Phase 2: Expand to dashboard and forecast read paths.  
* Phase 3: Add rate limiting and idempotency for cost endpoints.  
* Phase 4: Add queueing if worker runtime is available and beneficial.

---

If you want, I can convert this into two Codex ready artifacts next:

1. `redis_spec.md` with an endpoint by endpoint checklist and key schemas.  
2. `src/redis/*` scaffolding plus an example integration into one API route.

Below are the two Codex ready artifacts. I wrote them as drop in files with clear integration points, sane defaults, graceful fallback, org scoped keying, cache versioning, and stampede protection.

---

## **1\) `redis_spec.md`**

\# BenchBot Redis Integration Spec

\#\# Goals

\- Reduce Postgres load by caching expensive reads and derived datasets.

\- Improve p95 latency for dashboards, forecasts, recommendations, and exports.

\- Add shared cross instance primitives; locks, idempotency, rate limits, and queue readiness.

\- Preserve strict org isolation; never cross pollinate cached values.

\#\# Provider and runtime assumptions

\- Preferred on Vercel: Upstash Redis (REST).

\- Alternative: Redis Cloud (TCP) if you have long lived runtimes.

\- Redis must be optional; if disabled or unreachable, the app must continue using Postgres with minimal added latency.

\#\# Environment variables

Required for Upstash:

\- UPSTASH\_REDIS\_REST\_URL

\- UPSTASH\_REDIS\_REST\_TOKEN

Optional:

\- REDIS\_ENABLED=true|false (default false in dev; true in staging and prod)

\- REDIS\_KEY\_PREFIX=benchbot

\- REDIS\_ENV=dev|staging|prod (defaults to NODE\_ENV)

\- REDIS\_DEFAULT\_TTL\_SECONDS=300

\- REDIS\_TIMEOUT\_MS=120

\- REDIS\_LOG\_ERRORS=true|false

\#\# Keyspace rules

All keys must include:

\- prefix

\- env

\- orgId

\- namespace

\- schema version

\- cacheVersion (org scoped)

Format:

{prefix}:{env}:{orgId}:{ns}:{v}:cv={cacheVersion}:{hash}

Examples:

benchbot:prod:org\_123:dash:v2:cv=17:Kx9...

benchbot:prod:org\_123:forecast:v1:cv=17:run=run\_987:snapshot

Hashing:

\- Use stable JSON canonicalization (sorted keys) then sha256 base64url.

\#\# Org cache versioning

Maintain a monotonic integer per org:

benchbot:{env}:{orgId}:meta:cacheVersion \-\> 1,2,3...

All cached keys must include this value.

Invalidation is done by incrementing it when underlying data changes:

\- upload ingest commit

\- forecast run completion

\- settings change that alters derived results

\- external signal refresh completion (if signals are blended into outputs)

This approach avoids expensive key scans and deletes.

\#\# Caching patterns

\#\#\# Read through cache

Use for high cost reads that are safe to recompute:

\- GET /api/dashboard/widgets

\- GET /api/forecasts/latest

\- GET /api/recommendations

Pattern:

\- Build key with orgId, ns, schema version, params, cacheVersion.

\- Try Redis get.

\- If hit; return.

\- If miss; acquire short lock; compute; set with TTL; release lock.

\#\#\# Stampede protection

Lock key:

benchbot:{env}:{orgId}:lock:{ns}:{hash}

\- Lock TTL: 8 to 15 seconds.

\- Wait strategy: short backoff; 25 ms, 50 ms, 100 ms; then compute if still missing.

\- If allowStale is implemented later, serve stale while refresh is in progress.

\#\#\# TTL defaults

\- Real time dashboard: 30 to 120 seconds.

\- Forecast snapshot per run id: 1 to 24 hours.

\- Historical aggregates older than 30 days: 6 to 24 hours.

Start conservative; measure hit rate and correctness, then extend TTL.

\#\# Idempotency

For job creating endpoints, especially report exports:

\- Require Idempotency-Key header when feasible.

\- Store mapping:

benchbot:{env}:{orgId}:idempo:v1:{key} \-\> { requestHash, resultId, createdAt }

TTL: 30 to 60 minutes.

Policy:

\- If key exists and requestHash matches; return stored resultId.

\- If key exists and requestHash differs; return 409 conflict.

\#\# Rate limiting

Use Redis for cost endpoints:

\- forecast runs

\- report exports

\- LLM calls

\- external signal refresh

Implement token bucket or fixed window increments.

Store:

benchbot:{env}:{orgId}:rate:v1:{bucket}:{windowStart}

Return 429 with retry after seconds.

\#\# Observability

Track:

\- cache hit, miss, set, del

\- fallback due to redis errors

\- lock acquisition success, contention, timeout

\- p50 and p95 route latency

\- Postgres query count per request (if you have instrumentation)

Log:

\- orgId

\- namespace

\- schema version

\- key hash only; never raw cached payload

\#\# Rollout plan

Phase 1

\- Add redis module; ship disabled by default.

\- Add metrics and safe fallback.

Phase 2

\- Enable cache for one endpoint behind a feature flag.

\- Validate org scoping, invalidation, and improved query counts.

Phase 3

\- Add idempotency and rate limiting for cost endpoints.

Phase 4

\- Add queue backend if you have worker infrastructure.

\#\# Acceptance criteria

\- Postgres query count per dashboard request drops by at least 40 percent at steady state.

\- p95 latency improves on cached routes.

\- No cross org leakage; keys always include orgId.

\- Redis outage does not break core flows; fallback works.

---

## **2\) TypeScript scaffolding and example integration**

### **`src/redis/client.ts`**

import { Redis } from "@upstash/redis";

type RedisClient \= Redis | null;

let singleton: RedisClient \= null;

export type RedisConfig \= {

  enabled: boolean;

  env: string;

  prefix: string;

  defaultTtlSeconds: number;

  timeoutMs: number;

  logErrors: boolean;

};

export function getRedisConfig(): RedisConfig {

  const enabled \= (process.env.REDIS\_ENABLED ?? "false").toLowerCase() \=== "true";

  const env \= process.env.REDIS\_ENV ?? process.env.NODE\_ENV ?? "dev";

  const prefix \= process.env.REDIS\_KEY\_PREFIX ?? "benchbot";

  const defaultTtlSeconds \= Number(process.env.REDIS\_DEFAULT\_TTL\_SECONDS ?? "300");

  const timeoutMs \= Number(process.env.REDIS\_TIMEOUT\_MS ?? "120");

  const logErrors \= (process.env.REDIS\_LOG\_ERRORS ?? "true").toLowerCase() \=== "true";

  return {

    enabled,

    env,

    prefix,

    defaultTtlSeconds,

    timeoutMs,

    logErrors,

  };

}

export function getRedis(): RedisClient {

  const cfg \= getRedisConfig();

  if (\!cfg.enabled) return null;

  if (singleton) return singleton;

  const url \= process.env.UPSTASH\_REDIS\_REST\_URL;

  const token \= process.env.UPSTASH\_REDIS\_REST\_TOKEN;

  if (\!url || \!token) {

    if (cfg.logErrors) {

      console.warn("Redis enabled but UPSTASH\_REDIS\_REST\_URL or UPSTASH\_REDIS\_REST\_TOKEN is missing.  Falling back.");

    }

    return null;

  }

  singleton \= new Redis({ url, token });

  return singleton;

}

export async function withRedisTimeout\<T\>(promise: Promise\<T\>, timeoutMs: number): Promise\<T\> {

  let timeoutHandle: NodeJS.Timeout | undefined;

  const timeoutPromise \= new Promise\<T\>((\_, reject) \=\> {

    timeoutHandle \= setTimeout(() \=\> reject(new Error("redis\_timeout")), timeoutMs);

  });

  try {

    return await Promise.race(\[promise, timeoutPromise\]);

  } finally {

    if (timeoutHandle) clearTimeout(timeoutHandle);

  }

}

### **`src/redis/keys.ts`**

import crypto from "crypto";

import { getRedisConfig } from "./client";

function stableStringify(value: unknown): string {

  if (value \=== null || value \=== undefined) return String(value);

  if (Array.isArray(value)) {

    return \`\[${value.map(stableStringify).join(",")}\]\`;

  }

  if (typeof value \=== "object") {

    const obj \= value as Record\<string, unknown\>;

    const keys \= Object.keys(obj).sort();

    const body \= keys.map((k) \=\> \`${JSON.stringify(k)}:${stableStringify(obj\[k\])}\`).join(",");

    return \`{${body}}\`;

  }

  return JSON.stringify(value);

}

export function hashParams(params: unknown): string {

  const s \= stableStringify(params);

  return crypto.createHash("sha256").update(s).digest("base64url");

}

export function makeKey(args: {

  orgId: string;

  ns: string;

  version: string;

  cacheVersion: number;

  params: unknown;

}): string {

  const cfg \= getRedisConfig();

  const h \= hashParams(args.params);

  return \`${cfg.prefix}:${cfg.env}:${args.orgId}:${args.ns}:${args.version}:cv=${args.cacheVersion}:${h}\`;

}

export function makeMetaKey(args: { orgId: string; name: string }): string {

  const cfg \= getRedisConfig();

  return \`${cfg.prefix}:${cfg.env}:${args.orgId}:meta:${args.name}\`;

}

export function makeLockKey(args: { orgId: string; ns: string; lockId: string }): string {

  const cfg \= getRedisConfig();

  return \`${cfg.prefix}:${cfg.env}:${args.orgId}:lock:${args.ns}:${args.lockId}\`;

}

export function makeRateKey(args: { orgId: string; bucket: string; windowStart: number }): string {

  const cfg \= getRedisConfig();

  return \`${cfg.prefix}:${cfg.env}:${args.orgId}:rate:v1:${args.bucket}:${args.windowStart}\`;

}

export function makeIdempoKey(args: { orgId: string; key: string }): string {

  const cfg \= getRedisConfig();

  return \`${cfg.prefix}:${cfg.env}:${args.orgId}:idempo:v1:${args.key}\`;

}

### **`src/redis/meta.ts`**

import { getRedis, getRedisConfig, withRedisTimeout } from "./client";

import { makeMetaKey } from "./keys";

export async function getOrgCacheVersion(orgId: string): Promise\<number\> {

  const cfg \= getRedisConfig();

  const redis \= getRedis();

  if (\!redis) return 1;

  const key \= makeMetaKey({ orgId, name: "cacheVersion" });

  try {

    const raw \= await withRedisTimeout(redis.get\<number\>(key), cfg.timeoutMs);

    if (typeof raw \=== "number" && Number.isFinite(raw) && raw \>= 1\) return raw;

    await withRedisTimeout(redis.set(key, 1), cfg.timeoutMs);

    return 1;

  } catch (err) {

    if (cfg.logErrors) console.warn("Redis getOrgCacheVersion failed; falling back.", err);

    return 1;

  }

}

export async function bumpOrgCacheVersion(orgId: string): Promise\<number\> {

  const cfg \= getRedisConfig();

  const redis \= getRedis();

  if (\!redis) return 1;

  const key \= makeMetaKey({ orgId, name: "cacheVersion" });

  try {

    const next \= await withRedisTimeout(redis.incr(key), cfg.timeoutMs);

    return Number(next) || 1;

  } catch (err) {

    if (cfg.logErrors) console.warn("Redis bumpOrgCacheVersion failed; falling back.", err);

    return 1;

  }

}

### **`src/redis/lock.ts`**

import { getRedis, getRedisConfig, withRedisTimeout } from "./client";

import { makeLockKey } from "./keys";

export type LockHandle \= {

  key: string;

  token: string;

};

function randomToken(): string {

  return Math.random().toString(36).slice(2) \+ Math.random().toString(36).slice(2);

}

export async function acquireLock(args: {

  orgId: string;

  ns: string;

  lockId: string;

  ttlSeconds: number;

}): Promise\<LockHandle | null\> {

  const cfg \= getRedisConfig();

  const redis \= getRedis();

  if (\!redis) return null;

  const key \= makeLockKey({ orgId: args.orgId, ns: args.ns, lockId: args.lockId });

  const token \= randomToken();

  try {

    const ok \= await withRedisTimeout(

      redis.set(key, token, { nx: true, ex: args.ttlSeconds }),

      cfg.timeoutMs

    );

    if (ok) return { key, token };

    return null;

  } catch (err) {

    if (cfg.logErrors) console.warn("Redis acquireLock failed; treating as no lock.", err);

    return null;

  }

}

export async function releaseLock(lock: LockHandle): Promise\<void\> {

  const cfg \= getRedisConfig();

  const redis \= getRedis();

  if (\!redis) return;

  try {

    const current \= await withRedisTimeout(redis.get\<string\>(lock.key), cfg.timeoutMs);

    if (current \=== lock.token) {

      await withRedisTimeout(redis.del(lock.key), cfg.timeoutMs);

    }

  } catch (err) {

    if (cfg.logErrors) console.warn("Redis releaseLock failed.", err);

  }

}

### **`src/redis/cache.ts`**

import { getRedis, getRedisConfig, withRedisTimeout } from "./client";

import { getOrgCacheVersion } from "./meta";

import { hashParams, makeKey } from "./keys";

import { acquireLock, releaseLock } from "./lock";

export type CacheResult\<T\> \=

  | { status: "hit"; value: T }

  | { status: "miss"; value: T; computedMs: number }

  | { status: "bypass"; value: T; reason: string };

function nowMs(): number {

  return Date.now();

}

function sleep(ms: number): Promise\<void\> {

  return new Promise((r) \=\> setTimeout(r, ms));

}

export async function cached\<T\>(args: {

  orgId: string;

  ns: string;

  version: string;

  params: unknown;

  ttlSeconds?: number;

  lockTtlSeconds?: number;

  compute: () \=\> Promise\<T\>;

}): Promise\<CacheResult\<T\>\> {

  const cfg \= getRedisConfig();

  const redis \= getRedis();

  const ttlSeconds \= args.ttlSeconds ?? cfg.defaultTtlSeconds;

  const lockTtlSeconds \= args.lockTtlSeconds ?? 12;

  const t0 \= nowMs();

  if (\!redis) {

    const value \= await args.compute();

    return { status: "bypass", value, reason: "redis\_disabled\_or\_unavailable" };

  }

  const cacheVersion \= await getOrgCacheVersion(args.orgId);

  const key \= makeKey({

    orgId: args.orgId,

    ns: args.ns,

    version: args.version,

    cacheVersion,

    params: args.params,

  });

  try {

    const found \= await withRedisTimeout(redis.get\<T\>(key), cfg.timeoutMs);

    if (found \!== null && found \!== undefined) {

      return { status: "hit", value: found };

    }

  } catch (err) {

    if (cfg.logErrors) console.warn("Redis get failed; falling back to compute.", err);

    const value \= await args.compute();

    return { status: "bypass", value, reason: "redis\_get\_failed" };

  }

  const lockId \= hashParams({ key });

  const lock \= await acquireLock({

    orgId: args.orgId,

    ns: args.ns,

    lockId,

    ttlSeconds: lockTtlSeconds,

  });

  if (\!lock) {

    for (const waitMs of \[25, 50, 100\]) {

      await sleep(waitMs);

      try {

        const found \= await withRedisTimeout(redis.get\<T\>(key), cfg.timeoutMs);

        if (found \!== null && found \!== undefined) {

          return { status: "hit", value: found };

        }

      } catch {

        break;

      }

    }

    const value \= await args.compute();

    return { status: "miss", value, computedMs: nowMs() \- t0 };

  }

  try {

    const value \= await args.compute();

    try {

      await withRedisTimeout(redis.set(key, value, { ex: ttlSeconds }), cfg.timeoutMs);

    } catch (err) {

      if (cfg.logErrors) console.warn("Redis set failed; serving computed value.", err);

    }

    return { status: "miss", value, computedMs: nowMs() \- t0 };

  } finally {

    await releaseLock(lock);

  }

}

### **`src/redis/idempotency.ts`**

import { getRedis, getRedisConfig, withRedisTimeout } from "./client";

import { makeIdempoKey } from "./keys";

import crypto from "crypto";

export type IdempotencyRecord \= {

  requestHash: string;

  resultId: string;

  createdAt: string;

};

export function hashRequestBody(body: unknown): string {

  const s \= JSON.stringify(body);

  return crypto.createHash("sha256").update(s).digest("base64url");

}

export async function getOrSetIdempotency(args: {

  orgId: string;

  idempotencyKey: string;

  requestHash: string;

  ttlSeconds: number;

  create: () \=\> Promise\<{ resultId: string }\>;

}): Promise\<{ resultId: string; reused: boolean }\> {

  const cfg \= getRedisConfig();

  const redis \= getRedis();

  if (\!redis) {

    const created \= await args.create();

    return { resultId: created.resultId, reused: false };

  }

  const key \= makeIdempoKey({ orgId: args.orgId, key: args.idempotencyKey });

  try {

    const existing \= await withRedisTimeout(redis.get\<IdempotencyRecord\>(key), cfg.timeoutMs);

    if (existing && existing.resultId) {

      if (existing.requestHash \!== args.requestHash) {

        const err \= new Error("idempotency\_conflict");

        (err as any).statusCode \= 409;

        throw err;

      }

      return { resultId: existing.resultId, reused: true };

    }

    const created \= await args.create();

    const record: IdempotencyRecord \= {

      requestHash: args.requestHash,

      resultId: created.resultId,

      createdAt: new Date().toISOString(),

    };

    await withRedisTimeout(redis.set(key, record, { ex: args.ttlSeconds }), cfg.timeoutMs);

    return { resultId: created.resultId, reused: false };

  } catch (err) {

    if (cfg.logErrors) console.warn("Redis idempotency failed; falling back.", err);

    const created \= await args.create();

    return { resultId: created.resultId, reused: false };

  }

}

### **`src/redis/rateLimit.ts`**

import { getRedis, getRedisConfig, withRedisTimeout } from "./client";

import { makeRateKey } from "./keys";

export type RateLimitResult \=

  | { allowed: true; remaining: number; resetAtEpochMs: number }

  | { allowed: false; remaining: 0; resetAtEpochMs: number };

export async function rateLimitFixedWindow(args: {

  orgId: string;

  bucket: string;

  limit: number;

  windowSeconds: number;

}): Promise\<RateLimitResult\> {

  const cfg \= getRedisConfig();

  const redis \= getRedis();

  const now \= Date.now();

  const windowMs \= args.windowSeconds \* 1000;

  const windowStart \= Math.floor(now / windowMs) \* windowMs;

  const resetAtEpochMs \= windowStart \+ windowMs;

  if (\!redis) {

    return { allowed: true, remaining: Math.max(args.limit \- 1, 0), resetAtEpochMs };

  }

  const key \= makeRateKey({ orgId: args.orgId, bucket: args.bucket, windowStart });

  try {

    const count \= await withRedisTimeout(redis.incr(key), cfg.timeoutMs);

    if (count \=== 1\) {

      await withRedisTimeout(redis.expire(key, args.windowSeconds), cfg.timeoutMs);

    }

    if (count \> args.limit) {

      return { allowed: false, remaining: 0, resetAtEpochMs };

    }

    return { allowed: true, remaining: Math.max(args.limit \- count, 0), resetAtEpochMs };

  } catch (err) {

    if (cfg.logErrors) console.warn("Redis rate limit failed; allowing request.", err);

    return { allowed: true, remaining: Math.max(args.limit \- 1, 0), resetAtEpochMs };

  }

}

---

## **Example integrations**

### **A) Cached dashboard endpoint (Next.js route style)**

`src/app/api/dashboard/widgets/route.ts`

import { NextRequest, NextResponse } from "next/server";

import { cached } from "@/redis/cache";

type WidgetsResponse \= {

  widgets: Array\<{ id: string; title: string; data: unknown }\>;

};

async function getOrgId(req: NextRequest): Promise\<string\> {

  const orgId \= req.headers.get("x-org-id");

  if (\!orgId) throw new Error("missing\_org");

  return orgId;

}

async function computeWidgets(orgId: string, params: Record\<string, unknown\>): Promise\<WidgetsResponse\> {

  // Replace with your real Postgres reads and derivations.

  // Keep this pure; it should not depend on Redis.

  return {

    widgets: \[

      { id: "spend", title: "Spend", data: { orgId, params } },

      { id: "roi", title: "ROI", data: { orgId, params } },

    \],

  };

}

export async function GET(req: NextRequest) {

  const orgId \= await getOrgId(req);

  const url \= new URL(req.url);

  const range \= url.searchParams.get("range") ?? "last\_30\_days";

  const channel \= url.searchParams.get("channel") ?? "all";

  const params \= { range, channel };

  const result \= await cached\<WidgetsResponse\>({

    orgId,

    ns: "dash",

    version: "v2",

    params,

    ttlSeconds: 60,

    compute: () \=\> computeWidgets(orgId, params),

  });

  const res \= NextResponse.json(result.value);

  res.headers.set("x-cache", result.status);

  return res;

}

### **B) Bump cache version on ingest completion**

Wherever you finalize an ingest transaction:

import { bumpOrgCacheVersion } from "@/redis/meta";

export async function onIngestCommitted(orgId: string) {

  await bumpOrgCacheVersion(orgId);

}

### **C) Idempotent report export creation**

`src/app/api/reports/export/route.ts`

import { NextRequest, NextResponse } from "next/server";

import { getOrSetIdempotency, hashRequestBody } from "@/redis/idempotency";

import { rateLimitFixedWindow } from "@/redis/rateLimit";

async function getOrgId(req: NextRequest): Promise\<string\> {

  const orgId \= req.headers.get("x-org-id");

  if (\!orgId) throw new Error("missing\_org");

  return orgId;

}

async function createExportJob(orgId: string, payload: unknown): Promise\<{ resultId: string }\> {

  // Create a job record in Postgres; enqueue, or kick off async workflow.

  // Return the export job id.

  return { resultId: \`exp\_${Date.now()}\` };

}

export async function POST(req: NextRequest) {

  const orgId \= await getOrgId(req);

  const payload \= await req.json();

  const rl \= await rateLimitFixedWindow({

    orgId,

    bucket: "report\_export",

    limit: 10,

    windowSeconds: 60,

  });

  if (\!rl.allowed) {

    const retryAfterSeconds \= Math.max(Math.ceil((rl.resetAtEpochMs \- Date.now()) / 1000), 1);

    return new NextResponse(JSON.stringify({ error: "rate\_limited" }), {

      status: 429,

      headers: {

        "content-type": "application/json",

        "retry-after": String(retryAfterSeconds),

      },

    });

  }

  const idempotencyKey \= req.headers.get("idempotency-key") ?? \`auto\_${crypto.randomUUID()}\`;

  const requestHash \= hashRequestBody(payload);

  const { resultId, reused } \= await getOrSetIdempotency({

    orgId,

    idempotencyKey,

    requestHash,

    ttlSeconds: 60 \* 30,

    create: () \=\> createExportJob(orgId, payload),

  });

  return NextResponse.json(

    { exportId: resultId, reused, idempotencyKey },

    { headers: { "x-idempotency-reused": String(reused) } }

  );

}

---

## **Minimal install notes**

Add dependency:

npm i @upstash/redis

If your tsconfig path alias differs from `@/`, update imports accordingly.

---

If you want the next step, I can generate an additional Codex task file that lists the first 5 routes to wrap with cache, the exact params to include in their keys, and the TTL policy per route.

Here is the additional Codex task file. It lists the first 5 routes to wrap, the exact params to include in cache keys, TTL policy per route, and invalidation triggers.

\# codex\_tasks\_redis\_cache.md

\#\# Objective  
Wrap the first 5 highest leverage API routes with Redis caching using read through cache, org scoped keying, cacheVersion inclusion, and stampede protection.  Add clear TTL policies and deterministic param sets.  Ensure safe fallback when Redis is disabled or unavailable.

\#\# Preconditions  
\- Redis modules exist:  
  \- src/redis/client.ts  
  \- src/redis/keys.ts  
  \- src/redis/meta.ts  
  \- src/redis/lock.ts  
  \- src/redis/cache.ts  
  \- src/redis/idempotency.ts  
  \- src/redis/rateLimit.ts  
\- Each route can resolve orgId deterministically (header, auth context, or session).

\#\# Global rules  
1\) Every cache key must include:  
   \- orgId  
   \- namespace (ns)  
   \- schema version  
   \- org cacheVersion  
   \- stable hash of params  
2\) Params must be explicit; no implicit defaults in the key.  Normalize defaults first, then build params.  
3\) Cache payload must be a derived response object, not raw database rows.  
4\) Set response header x-cache to hit, miss, or bypass.  
5\) If Redis errors; compute and return normally.

\---

\#\# Route 1: GET /api/dashboard/widgets  
\#\#\# Why first  
High traffic, repeated reads, heavy aggregation, multiple widgets per view.

\#\#\# Namespace and version  
\- ns: dash  
\- version: v2

\#\#\# Params included in cache key  
\- range:  
  \- startDate (YYYY-MM-DD)  
  \- endDate (YYYY-MM-DD)  
\- timezone (IANA string)  
\- channel (enum; googleAds, metaAds, linkedin, tiktok, all)  
\- currency (ISO 4217\)  
\- attributionModel (enum)  
\- compareMode (none, previous\_period, yoy)  
\- widgetSet (string identifier; if the API supports different layouts)  
\- filters:  
  \- campaignIds (sorted array)  
  \- adGroupIds (sorted array)  
  \- sourceTags (sorted array)  
  \- includeDrafts (boolean)

\#\#\# Normalization requirements  
\- Convert range shortcuts into explicit startDate and endDate.  
\- Sort arrays; remove duplicates.  
\- Coerce booleans.  
\- Provide explicit defaults for missing optional params.

\#\#\# TTL policy  
\- 60 seconds default.  
\- If endDate is older than today minus 30 days; TTL 6 hours.  
\- If range window length \> 180 days; TTL 12 hours.

\#\#\# Invalidation triggers  
\- bumpOrgCacheVersion(orgId) after:  
  \- ingest commit for any connected source  
  \- currency or attribution settings changes

\#\#\# Acceptance checks  
\- First call returns x-cache=miss.  
\- Second call returns x-cache=hit.  
\- After bumpOrgCacheVersion; next call returns x-cache=miss.

\---

\#\# Route 2: GET /api/forecasts/latest  
\#\#\# Why second  
Hot read on most pages; frequently requested; expensive if it joins models and artifacts.

\#\#\# Namespace and version  
\- ns: forecast  
\- version: v1

\#\#\# Params included in cache key  
\- modelKey (string; which forecast model or pipeline)  
\- horizonDays (number)  
\- granularity (daily, weekly, monthly)  
\- scenario (baseline, conservative, aggressive)  
\- channel (enum or all)  
\- range:  
  \- startDate  
  \- endDate  
\- includeConfidenceBands (boolean)

\#\#\# Normalization requirements  
\- Ensure horizonDays is clamped to allowed set.  
\- Explicit defaults for scenario and channel.

\#\#\# TTL policy  
\- 120 seconds for latest pointer style data.  
\- Additionally cache immutable run snapshots:  
  \- If route supports runId; cache runId response for 24 hours.

\#\#\# Invalidation triggers  
\- bumpOrgCacheVersion(orgId) after forecast run completion.  
\- bumpOrgCacheVersion(orgId) after ingest commit if forecasts depend on fresh spend and conversions.

\#\#\# Acceptance checks  
\- When a new run completes; latest endpoint cache should refresh on next request because cacheVersion increments.

\---

\#\# Route 3: GET /api/recommendations  
\#\#\# Why third  
LLM and scoring inputs can be expensive; results are reused across sessions.

\#\#\# Namespace and version  
\- ns: recs  
\- version: v1

\#\#\# Params included in cache key  
\- range:  
  \- startDate  
  \- endDate  
\- channel (enum or all)  
\- objective (enum; roi, roas, growth, efficiency)  
\- budgetMode (fixed, flexible)  
\- constraints:  
  \- maxDailyChangePct (number)  
  \- minSpendThreshold (number)  
  \- allowNewCampaigns (boolean)  
\- includeExplanations (boolean)  
\- language (BCP-47; optional)

\#\#\# Normalization requirements  
\- Clamp numeric constraints to safe ranges.  
\- Defaults for objective and budgetMode.  
\- If includeExplanations impacts payload size, it must be in the key.

\#\#\# TTL policy  
\- 10 minutes by default.  
\- 60 minutes when endDate is older than today minus 30 days.

\#\#\# Invalidation triggers  
\- bumpOrgCacheVersion(orgId) after:  
  \- ingest commit  
  \- forecast run completion if recommendations use forecasts  
  \- major settings changes; attribution, objective, or mapping rules

\#\#\# Additional note  
If the route triggers LLM calls; implement separate rate limiting (existing rateLimitFixedWindow) and cache the final recommendation response.  Do not cache raw prompts.

\---

\#\# Route 4: GET /api/signals/summary  
\#\#\# Why fourth  
External signal blends tend to be slow and can be shared across many views.

\#\#\# Namespace and version  
\- ns: signals  
\- version: v1

\#\#\# Params included in cache key  
\- range:  
  \- startDate  
  \- endDate  
\- sources (sorted array; googleTrends, semrush, similarweb, moz, other)  
\- industry (string id)  
\- geo (string; country or region)  
\- includeRaw (boolean)

\#\#\# Normalization requirements  
\- Sort sources; dedupe.  
\- Default geo to org setting; but include the resolved value in params.

\#\#\# TTL policy  
\- 6 hours by default.  
\- 24 hours if range is entirely historical (endDate older than today minus 30 days).

\#\#\# Invalidation triggers  
\- bumpOrgCacheVersion(orgId) after a signal refresh completes, only if signals are org scoped and stored per org.  
\- If signals are global and not org specific; do not use org cacheVersion.  Use a global version key instead, or keep org scoping but only bump when org specific configuration changes.

\#\#\# Acceptance checks  
\- Repeated calls hit cache.  
\- When refresh finishes; cache invalidates via version bump.

\---

\#\# Route 5: GET /api/reports/inputs  
\#\#\# Why fifth  
This powers exports and previews; it often repeats identical queries for a given report config.

\#\#\# Namespace and version  
\- ns: report\_inputs  
\- version: v1

\#\#\# Params included in cache key  
\- reportTemplateId (string)  
\- range:  
  \- startDate  
  \- endDate  
\- channel (enum or all)  
\- sections (sorted array; spend, roi, attribution, signals, forecast)  
\- formatting:  
  \- currency  
  \- timezone  
  \- numberFormat (string)  
\- filters:  
  \- campaignIds (sorted array)  
  \- tags (sorted array)

\#\#\# Normalization requirements  
\- Resolve template version if templates are mutable; include template version in params.  
\- Sort arrays; dedupe.

\#\#\# TTL policy  
\- 10 minutes default.  
\- 12 hours for historical ranges older than today minus 30 days.

\#\#\# Invalidation triggers  
\- bumpOrgCacheVersion(orgId) after ingest commit.  
\- bumpOrgCacheVersion(orgId) after forecast run completion if forecasts are included.  
\- bumpOrgCacheVersion(orgId) after template change if templates are org scoped and editable.

\---

\#\# Implementation steps for Codex  
1\) Identify file paths for these routes in the repo; map each to its handler file.  
2\) Add a shared helper:  
   \- normalizeRange(query, orgTimezone) \-\> { startDate, endDate }  
   \- normalizeArrayParam(values) \-\> sorted unique array  
3\) For each route:  
   \- Build params object from normalized values.  
   \- Wrap compute path with cached({ orgId, ns, version, params, ttlSeconds, compute }).  
   \- Set response header x-cache.  
4\) Add bumpOrgCacheVersion(orgId) calls to:  
   \- ingest commit path  
   \- forecast run completion path  
   \- signal refresh completion path if org scoped  
5\) Add basic route level metrics logging:  
   \- route name  
   \- x-cache status  
   \- computedMs when status is miss  
6\) Write tests:  
   \- unit tests for normalization.  
   \- integration tests for hit then miss after bump.

\#\# TTL helper policy  
Add helper:  
\- ttlForRange(startDate, endDate, baseSeconds, historicalSeconds)

Definition:  
\- If endDate \<= today \- 30 days; return historicalSeconds.  
\- Else return baseSeconds.

Use:  
\- dashboard: base 60, historical 21600  
\- forecasts latest: base 120, historical 21600  
\- recommendations: base 600, historical 3600  
\- signals summary: base 21600, historical 86400  
\- report inputs: base 600, historical 43200

\#\# Done criteria  
\- All 5 routes return x-cache header.  
\- Cache hit rate is observable in logs.  
\- Redis can be disabled without breaking routes.  
\- Org cache version bump reliably invalidates outputs.

If you want, I can also generate a `route_cache_map.ts` that centralizes each route’s ns, version, and TTL policy so the handlers stay thin and consistent.

// src/redis/routeCacheMap.ts  
//  
// Centralized cache policy map for API routes.  
// Keeps handlers thin and consistent.  
// This file is intentionally framework-agnostic.

export type CachePolicy \= {  
  ns: string;  
  version: string;

  // Base TTL for "recent" ranges.  
  baseTtlSeconds: number;

  // TTL for ranges whose endDate is sufficiently in the past.  
  historicalTtlSeconds: number;

  // How many days in the past an endDate must be to be considered historical.  
  historicalCutoffDays: number;

  // Lock TTL for stampede protection.  
  lockTtlSeconds: number;  
};

export type RouteKey \=  
  | "dashboard.widgets"  
  | "forecasts.latest"  
  | "recommendations.get"  
  | "signals.summary"  
  | "reports.inputs";

export const ROUTE\_CACHE\_MAP: Record\<RouteKey, CachePolicy\> \= {  
  "dashboard.widgets": {  
    ns: "dash",  
    version: "v2",  
    baseTtlSeconds: 60,  
    historicalTtlSeconds: 60 \* 60 \* 6, // 6 hours  
    historicalCutoffDays: 30,  
    lockTtlSeconds: 12,  
  },

  "forecasts.latest": {  
    ns: "forecast",  
    version: "v1",  
    baseTtlSeconds: 120,  
    historicalTtlSeconds: 60 \* 60 \* 6, // 6 hours  
    historicalCutoffDays: 30,  
    lockTtlSeconds: 12,  
  },

  "recommendations.get": {  
    ns: "recs",  
    version: "v1",  
    baseTtlSeconds: 60 \* 10, // 10 minutes  
    historicalTtlSeconds: 60 \* 60, // 60 minutes  
    historicalCutoffDays: 30,  
    lockTtlSeconds: 12,  
  },

  "signals.summary": {  
    ns: "signals",  
    version: "v1",  
    baseTtlSeconds: 60 \* 60 \* 6, // 6 hours  
    historicalTtlSeconds: 60 \* 60 \* 24, // 24 hours  
    historicalCutoffDays: 30,  
    lockTtlSeconds: 15,  
  },

  "reports.inputs": {  
    ns: "report\_inputs",  
    version: "v1",  
    baseTtlSeconds: 60 \* 10, // 10 minutes  
    historicalTtlSeconds: 60 \* 60 \* 12, // 12 hours  
    historicalCutoffDays: 30,  
    lockTtlSeconds: 12,  
  },  
};

// If you later add immutable "runId" caches, treat them as a separate route key,  
// for example "forecasts.runSnapshot", with a long TTL (24 hours or longer).

export function ttlForRange(args: {  
  endDate: string; // YYYY-MM-DD  
  baseTtlSeconds: number;  
  historicalTtlSeconds: number;  
  historicalCutoffDays: number;  
  now?: Date;  
}): number {  
  const now \= args.now ?? new Date();

  // Parse as UTC midnight to avoid timezone surprises.  
  const end \= new Date(\`${args.endDate}T00:00:00.000Z\`);  
  if (Number.isNaN(end.getTime())) return args.baseTtlSeconds;

  const cutoffMs \= args.historicalCutoffDays \* 24 \* 60 \* 60 \* 1000;  
  const ageMs \= now.getTime() \- end.getTime();

  if (ageMs \>= cutoffMs) return args.historicalTtlSeconds;  
  return args.baseTtlSeconds;  
}

export function getRoutePolicy(routeKey: RouteKey): CachePolicy {  
  return ROUTE\_CACHE\_MAP\[routeKey\];  
}

If you want the companion helper too, here is the thin integration pattern you can copy into handlers, using the centralized map:

// Example usage in a route handler:  
//  
// import { cached } from "@/redis/cache";  
// import { getRoutePolicy, ttlForRange } from "@/redis/routeCacheMap";  
//  
// const policy \= getRoutePolicy("dashboard.widgets");  
// const ttlSeconds \= ttlForRange({  
//   endDate: params.endDate,  
//   baseTtlSeconds: policy.baseTtlSeconds,  
//   historicalTtlSeconds: policy.historicalTtlSeconds,  
//   historicalCutoffDays: policy.historicalCutoffDays,  
// });  
//  
// const result \= await cached({  
//   orgId,  
//   ns: policy.ns,  
//   version: policy.version,  
//   params,  
//   ttlSeconds,  
//   lockTtlSeconds: policy.lockTtlSeconds,  
//   compute: () \=\> computeWidgets(orgId, params),  
// });

Want me to also generate `src/api/normalize.ts` with the `normalizeRange`, `normalizeArrayParam`, and `coerceBoolean` helpers referenced in the task doc, so the route params stay deterministic?

// src/api/normalize.ts  
//  
// Deterministic request param normalization helpers.  
// Goal: ensure cache keys are stable and semantically correct.  
//  
// Notes:  
// \- Normalize shortcuts into explicit values before building cache params.  
// \- Sort and dedupe arrays.  
// \- Coerce booleans and numbers.  
// \- Keep this module free of framework specifics.

export type DateRange \= {  
  startDate: string; // YYYY-MM-DD  
  endDate: string; // YYYY-MM-DD  
};

export type RangeInput \= {  
  // Explicit dates; preferred when provided.  
  startDate?: string | null;  
  endDate?: string | null;

  // Shortcut; optional.  
  // Examples: last\_7\_days, last\_30\_days, month\_to\_date, quarter\_to\_date, year\_to\_date  
  range?: string | null;  
};

function pad2(n: number): string {  
  return n \< 10 ? \`0${n}\` : String(n);  
}

export function toISODateUTC(d: Date): string {  
  const y \= d.getUTCFullYear();  
  const m \= pad2(d.getUTCMonth() \+ 1);  
  const day \= pad2(d.getUTCDate());  
  return \`${y}-${m}-${day}\`;  
}

export function parseISODate(dateStr: string): Date | null {  
  // Parse as UTC midnight to avoid local timezone drift.  
  const d \= new Date(\`${dateStr}T00:00:00.000Z\`);  
  if (Number.isNaN(d.getTime())) return null;  
  return d;  
}

export function clampNumber(value: number, min: number, max: number): number {  
  if (\!Number.isFinite(value)) return min;  
  return Math.max(min, Math.min(max, value));  
}

export function coerceBoolean(value: unknown, defaultValue \= false): boolean {  
  if (value \=== null || value \=== undefined) return defaultValue;  
  if (typeof value \=== "boolean") return value;

  if (typeof value \=== "number") return value \!== 0;

  if (typeof value \=== "string") {  
    const v \= value.trim().toLowerCase();  
    if (\["true", "1", "yes", "y", "on"\].includes(v)) return true;  
    if (\["false", "0", "no", "n", "off"\].includes(v)) return false;  
  }

  return defaultValue;  
}

export function coerceNumber(value: unknown, defaultValue: number, opts?: { min?: number; max?: number }): number {  
  let n: number;

  if (typeof value \=== "number") n \= value;  
  else if (typeof value \=== "string") n \= Number(value);  
  else n \= defaultValue;

  if (\!Number.isFinite(n)) n \= defaultValue;

  if (opts?.min \!== undefined) n \= Math.max(opts.min, n);  
  if (opts?.max \!== undefined) n \= Math.min(opts.max, n);

  return n;  
}

export function normalizeArrayParam\<T \= string\>(value: unknown, mapper?: (v: string) \=\> T): T\[\] {  
  const map \= mapper ?? ((v: string) \=\> v as unknown as T);

  if (value \=== null || value \=== undefined) return \[\];

  let items: string\[\] \= \[\];

  if (Array.isArray(value)) {  
    items \= value  
      .map((x) \=\> (x \=== null || x \=== undefined ? "" : String(x)))  
      .map((s) \=\> s.trim())  
      .filter(Boolean);  
  } else if (typeof value \=== "string") {  
    // Support comma separated.  
    items \= value  
      .split(",")  
      .map((s) \=\> s.trim())  
      .filter(Boolean);  
  } else {  
    items \= \[String(value).trim()\].filter(Boolean);  
  }

  // Dedupe and sort for deterministic keys.  
  const unique \= Array.from(new Set(items)).sort((a, b) \=\> a.localeCompare(b));

  return unique.map(map);  
}

export function normalizeEnum\<T extends string\>(value: unknown, allowed: readonly T\[\], defaultValue: T): T {  
  if (typeof value \!== "string") return defaultValue;  
  const v \= value.trim() as T;  
  return (allowed as readonly string\[\]).includes(v) ? v : defaultValue;  
}

export function normalizeTimezone(value: unknown, defaultTz \= "UTC"): string {  
  if (typeof value \!== "string") return defaultTz;  
  const v \= value.trim();  
  // Basic sanity; do not attempt full IANA validation here.  
  if (\!v || v.length \< 3\) return defaultTz;  
  return v;  
}

export function normalizeCurrency(value: unknown, defaultCurrency \= "USD"): string {  
  if (typeof value \!== "string") return defaultCurrency;  
  const v \= value.trim().toUpperCase();  
  if (\!/^\[A-Z\]{3}$/.test(v)) return defaultCurrency;  
  return v;  
}

export function normalizeLanguage(value: unknown, defaultLang \= "en-US"): string {  
  if (typeof value \!== "string") return defaultLang;  
  const v \= value.trim();  
  if (\!v) return defaultLang;  
  return v;  
}

export type RangeShortcut \=  
  | "last\_7\_days"  
  | "last\_14\_days"  
  | "last\_30\_days"  
  | "last\_90\_days"  
  | "month\_to\_date"  
  | "quarter\_to\_date"  
  | "year\_to\_date";

export function normalizeRange(input: RangeInput, now?: Date): DateRange {  
  const ref \= now ?? new Date();

  // If explicit dates exist and parse, trust them.  
  const start \= input.startDate ? parseISODate(input.startDate) : null;  
  const end \= input.endDate ? parseISODate(input.endDate) : null;

  if (start && end) {  
    const startIso \= toISODateUTC(start);  
    const endIso \= toISODateUTC(end);

    // Ensure start \<= end; swap if needed.  
    if (start.getTime() \<= end.getTime()) return { startDate: startIso, endDate: endIso };  
    return { startDate: endIso, endDate: startIso };  
  }

  const range \= (input.range ?? "last\_30\_days").toString().trim().toLowerCase() as RangeShortcut;

  // End date defaults to today (UTC) for deterministic server behavior.  
  const endDate \= new Date(Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth(), ref.getUTCDate()));

  function daysBack(n: number): DateRange {  
    const startDate \= new Date(endDate.getTime() \- (n \- 1\) \* 24 \* 60 \* 60 \* 1000);  
    return { startDate: toISODateUTC(startDate), endDate: toISODateUTC(endDate) };  
  }

  if (range \=== "last\_7\_days") return daysBack(7);  
  if (range \=== "last\_14\_days") return daysBack(14);  
  if (range \=== "last\_30\_days") return daysBack(30);  
  if (range \=== "last\_90\_days") return daysBack(90);

  if (range \=== "month\_to\_date") {  
    const startDate \= new Date(Date.UTC(endDate.getUTCFullYear(), endDate.getUTCMonth(), 1));  
    return { startDate: toISODateUTC(startDate), endDate: toISODateUTC(endDate) };  
  }

  if (range \=== "quarter\_to\_date") {  
    const month \= endDate.getUTCMonth(); // 0-11  
    const quarterStartMonth \= Math.floor(month / 3\) \* 3;  
    const startDate \= new Date(Date.UTC(endDate.getUTCFullYear(), quarterStartMonth, 1));  
    return { startDate: toISODateUTC(startDate), endDate: toISODateUTC(endDate) };  
  }

  if (range \=== "year\_to\_date") {  
    const startDate \= new Date(Date.UTC(endDate.getUTCFullYear(), 0, 1));  
    return { startDate: toISODateUTC(startDate), endDate: toISODateUTC(endDate) };  
  }

  // Default fallback.  
  return daysBack(30);  
}

export function normalizeIds(value: unknown): string\[\] {  
  // Useful for campaignIds, adGroupIds, etc.  
  return normalizeArrayParam(value, (v) \=\> v);  
}

export function normalizeTags(value: unknown): string\[\] {  
  return normalizeArrayParam(value, (v) \=\> v.toLowerCase());  
}

export function normalizeCompareMode(value: unknown): "none" | "previous\_period" | "yoy" {  
  return normalizeEnum(value, \["none", "previous\_period", "yoy"\] as const, "none");  
}

export function normalizeChannel(value: unknown): "googleAds" | "metaAds" | "linkedin" | "tiktok" | "all" {  
  return normalizeEnum(value, \["googleAds", "metaAds", "linkedin", "tiktok", "all"\] as const, "all");  
}

export function normalizeGranularity(value: unknown): "daily" | "weekly" | "monthly" {  
  return normalizeEnum(value, \["daily", "weekly", "monthly"\] as const, "daily");  
}

export function normalizeScenario(value: unknown): "baseline" | "conservative" | "aggressive" {  
  return normalizeEnum(value, \["baseline", "conservative", "aggressive"\] as const, "baseline");  
}

If you want one more small helper file to complete the loop, I can generate `src/api/cacheParams.ts` that builds the exact `params` objects for each of the five routes, using these normalizers, so handlers become basically “parse, normalize, cached(compute)”.

// src/api/cacheParams.ts  
//  
// Route-specific cache params builders.  
// Purpose: ensure every handler produces a deterministic params object for caching.  
// These builders should be the only place that decides defaults and normalization.  
//  
// Assumptions:  
// \- You can provide org defaults (timezone, currency, etc.) via the orgContext argument.  
// \- Callers pass raw query params (typically strings or string arrays).  
// \- Builders return a params object that is safe to hash and include in cache keys.

import {  
  clampNumber,  
  coerceBoolean,  
  coerceNumber,  
  normalizeArrayParam,  
  normalizeChannel,  
  normalizeCompareMode,  
  normalizeCurrency,  
  normalizeGranularity,  
  normalizeLanguage,  
  normalizeRange,  
  normalizeScenario,  
  normalizeTimezone,  
  normalizeEnum,  
  normalizeIds,  
  normalizeTags,  
} from "./normalize";

export type OrgContext \= {  
  timezone?: string | null;  
  currency?: string | null;  
  language?: string | null;  
  attributionModel?: string | null;

  // If your org can specify a default dashboard widget set, template versioning, etc.  
  defaultWidgetSet?: string | null;  
};

export type QueryValue \= string | string\[\] | null | undefined;  
export type QueryRecord \= Record\<string, QueryValue\>;

function getFirst(q: QueryRecord, key: string): string | null {  
  const v \= q\[key\];  
  if (v \=== null || v \=== undefined) return null;  
  if (Array.isArray(v)) return v.length ? String(v\[0\]) : null;  
  return String(v);  
}

function getAll(q: QueryRecord, key: string): string\[\] {  
  const v \= q\[key\];  
  return normalizeArrayParam(v, (s) \=\> s);  
}

// Stable numeric clamp helpers for route params  
function clampPct(n: number): number {  
  return clampNumber(n, 0, 100);  
}

function clampPositive(n: number, max \= 1\_000\_000\_000): number {  
  return clampNumber(n, 0, max);  
}

export function buildDashboardWidgetsParams(raw: QueryRecord, org: OrgContext) {  
  const timezone \= normalizeTimezone(getFirst(raw, "timezone"), org.timezone ?? "UTC");  
  const currency \= normalizeCurrency(getFirst(raw, "currency"), org.currency ?? "USD");

  const range \= normalizeRange(  
    {  
      startDate: getFirst(raw, "startDate"),  
      endDate: getFirst(raw, "endDate"),  
      range: getFirst(raw, "range"),  
    },  
    new Date()  
  );

  const channel \= normalizeChannel(getFirst(raw, "channel") ?? "all");

  const attributionModel \= (getFirst(raw, "attributionModel") ?? org.attributionModel ?? "default")  
    .toString()  
    .trim();

  const compareMode \= normalizeCompareMode(getFirst(raw, "compareMode") ?? "none");

  const widgetSet \= (getFirst(raw, "widgetSet") ?? org.defaultWidgetSet ?? "default").toString().trim();

  const campaignIds \= normalizeIds(getAll(raw, "campaignIds"));  
  const adGroupIds \= normalizeIds(getAll(raw, "adGroupIds"));  
  const sourceTags \= normalizeTags(getAll(raw, "sourceTags"));  
  const includeDrafts \= coerceBoolean(getFirst(raw, "includeDrafts"), false);

  return {  
    range,  
    timezone,  
    currency,  
    channel,  
    attributionModel,  
    compareMode,  
    widgetSet,  
    filters: {  
      campaignIds,  
      adGroupIds,  
      sourceTags,  
      includeDrafts,  
    },  
  };  
}

export function buildForecastsLatestParams(raw: QueryRecord, org: OrgContext) {  
  const timezone \= normalizeTimezone(getFirst(raw, "timezone"), org.timezone ?? "UTC");  
  const currency \= normalizeCurrency(getFirst(raw, "currency"), org.currency ?? "USD");

  const range \= normalizeRange(  
    {  
      startDate: getFirst(raw, "startDate"),  
      endDate: getFirst(raw, "endDate"),  
      range: getFirst(raw, "range"),  
    },  
    new Date()  
  );

  const channel \= normalizeChannel(getFirst(raw, "channel") ?? "all");  
  const granularity \= normalizeGranularity(getFirst(raw, "granularity") ?? "daily");  
  const scenario \= normalizeScenario(getFirst(raw, "scenario") ?? "baseline");

  // Model key is app-defined; keep string stable and trimmed.  
  const modelKey \= (getFirst(raw, "modelKey") ?? "default").toString().trim();

  // Horizon: clamp to a reasonable range unless you have a strict allowed set.  
  const horizonDays \= coerceNumber(getFirst(raw, "horizonDays"), 30, { min: 1, max: 365 });

  const includeConfidenceBands \= coerceBoolean(getFirst(raw, "includeConfidenceBands"), true);

  // If you later support runId; include it explicitly because it changes cache semantics.  
  const runId \= (getFirst(raw, "runId") ?? "").toString().trim() || null;

  return {  
    range,  
    timezone,  
    currency,  
    channel,  
    granularity,  
    scenario,  
    modelKey,  
    horizonDays,  
    includeConfidenceBands,  
    runId,  
  };  
}

export function buildRecommendationsParams(raw: QueryRecord, org: OrgContext) {  
  const timezone \= normalizeTimezone(getFirst(raw, "timezone"), org.timezone ?? "UTC");  
  const currency \= normalizeCurrency(getFirst(raw, "currency"), org.currency ?? "USD");  
  const language \= normalizeLanguage(getFirst(raw, "language"), org.language ?? "en-US");

  const range \= normalizeRange(  
    {  
      startDate: getFirst(raw, "startDate"),  
      endDate: getFirst(raw, "endDate"),  
      range: getFirst(raw, "range"),  
    },  
    new Date()  
  );

  const channel \= normalizeChannel(getFirst(raw, "channel") ?? "all");

  const objective \= normalizeEnum(  
    getFirst(raw, "objective"),  
    \["roi", "roas", "growth", "efficiency"\] as const,  
    "roi"  
  );

  const budgetMode \= normalizeEnum(getFirst(raw, "budgetMode"), \["fixed", "flexible"\] as const, "flexible");

  const maxDailyChangePct \= clampPct(coerceNumber(getFirst(raw, "maxDailyChangePct"), 20, { min: 0, max: 100 }));  
  const minSpendThreshold \= clampPositive(coerceNumber(getFirst(raw, "minSpendThreshold"), 0, { min: 0 }));  
  const allowNewCampaigns \= coerceBoolean(getFirst(raw, "allowNewCampaigns"), true);

  const includeExplanations \= coerceBoolean(getFirst(raw, "includeExplanations"), true);

  return {  
    range,  
    timezone,  
    currency,  
    language,  
    channel,  
    objective,  
    budgetMode,  
    constraints: {  
      maxDailyChangePct,  
      minSpendThreshold,  
      allowNewCampaigns,  
    },  
    includeExplanations,  
  };  
}

export function buildSignalsSummaryParams(raw: QueryRecord, org: OrgContext) {  
  const timezone \= normalizeTimezone(getFirst(raw, "timezone"), org.timezone ?? "UTC");

  const range \= normalizeRange(  
    {  
      startDate: getFirst(raw, "startDate"),  
      endDate: getFirst(raw, "endDate"),  
      range: getFirst(raw, "range"),  
    },  
    new Date()  
  );

  const sources \= normalizeArrayParam(getAll(raw, "sources"), (s) \=\> s)  
    .map((s) \=\> s.trim())  
    .filter(Boolean);

  const allowedSources \= new Set(\["googleTrends", "semrush", "similarweb", "moz"\]);  
  const normalizedSources \= Array.from(new Set(sources))  
    .filter((s) \=\> allowedSources.has(s))  
    .sort((a, b) \=\> a.localeCompare(b));

  const industry \= (getFirst(raw, "industry") ?? "unknown").toString().trim();  
  const geo \= (getFirst(raw, "geo") ?? "US").toString().trim();

  const includeRaw \= coerceBoolean(getFirst(raw, "includeRaw"), false);

  return {  
    range,  
    timezone,  
    sources: normalizedSources,  
    industry,  
    geo,  
    includeRaw,  
  };  
}

export function buildReportsInputsParams(raw: QueryRecord, org: OrgContext) {  
  const timezone \= normalizeTimezone(getFirst(raw, "timezone"), org.timezone ?? "UTC");  
  const currency \= normalizeCurrency(getFirst(raw, "currency"), org.currency ?? "USD");

  const range \= normalizeRange(  
    {  
      startDate: getFirst(raw, "startDate"),  
      endDate: getFirst(raw, "endDate"),  
      range: getFirst(raw, "range"),  
    },  
    new Date()  
  );

  const channel \= normalizeChannel(getFirst(raw, "channel") ?? "all");

  const reportTemplateId \= (getFirst(raw, "reportTemplateId") ?? "default").toString().trim();

  // If templates are mutable, include resolved version in the params from the caller.  
  // Keep this optional so you can pass it once you implement template versioning.  
  const reportTemplateVersion \= (getFirst(raw, "reportTemplateVersion") ?? "").toString().trim() || null;

  const sections \= normalizeArrayParam(getAll(raw, "sections"), (s) \=\> s)  
    .map((s) \=\> s.trim())  
    .filter(Boolean);

  const allowedSections \= new Set(\["spend", "roi", "attribution", "signals", "forecast"\]);  
  const normalizedSections \= Array.from(new Set(sections))  
    .filter((s) \=\> allowedSections.has(s))  
    .sort((a, b) \=\> a.localeCompare(b));

  const numberFormat \= (getFirst(raw, "numberFormat") ?? "standard").toString().trim();

  const campaignIds \= normalizeIds(getAll(raw, "campaignIds"));  
  const tags \= normalizeTags(getAll(raw, "tags"));

  return {  
    range,  
    timezone,  
    channel,  
    reportTemplateId,  
    reportTemplateVersion,  
    sections: normalizedSections,  
    formatting: {  
      currency,  
      numberFormat,  
    },  
    filters: {  
      campaignIds,  
      tags,  
    },  
  };  
}

// Optional: a small discriminator to prevent accidental mixing of params builders.  
export type BuiltCacheParams \=  
  | ReturnType\<typeof buildDashboardWidgetsParams\>  
  | ReturnType\<typeof buildForecastsLatestParams\>  
  | ReturnType\<typeof buildRecommendationsParams\>  
  | ReturnType\<typeof buildSignalsSummaryParams\>  
  | ReturnType\<typeof buildReportsInputsParams\>;

If you want one last glue layer, I can generate `src/api/cacheWrap.ts` that takes `(routeKey, orgId, params, compute)` and automatically pulls policy from `routeCacheMap`, computes TTL using the endDate in `params.range`, then calls `cached()` and returns `{ value, headers }` so each handler is basically five lines.

