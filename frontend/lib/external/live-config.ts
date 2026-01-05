/**
 * Live Configuration Resolver
 *
 * STATUS: ACTIVE (Core Utility)
 * This module is a core utility used by all external adapters
 * to determine whether live fetching is enabled and configured.
 *
 * PURPOSE:
 * Resolves configuration for live data fetching based on:
 * - EXTERNAL_MODE environment variable (stub/cheap/live)
 * - Per-source environment variables (endpoints, API keys, rate limits)
 * - Runtime options passed to fetchers
 *
 * FUNCTIONALITY:
 * - Maps source names to environment variable names
 * - Resolves whether live fetching is enabled for a source
 * - Returns endpoint URL, API key, fetch implementation
 * - Handles rate limit configuration (per-minute or QPS)
 * - Reports fallback events for telemetry
 *
 * ENVIRONMENT VARIABLES PER SOURCE:
 * - {SOURCE}_LIVE_ENDPOINT: Proxy URL for live fetching
 * - {SOURCE}_API_KEY: API key for direct vendor calls
 * - {SOURCE}_RATE_LIMIT_PER_MIN: Rate limit in requests per minute
 * - {SOURCE}_QPS: Rate limit in queries per second
 *
 * MODES:
 * - stub: All sources return mock data
 * - cheap: Only free/low-cost sources enabled (bls, fred, census, calendar)
 * - live: All configured sources enabled
 *
 * TELEMETRY:
 * - Reports fallback events via emitExternalFetch()
 * - Logs warnings for debugging
 *
 * USED BY:
 * - All external adapters (ahrefs, bls, census, fred, gtrends, moz, semrush, similarweb, wikipedia)
 *
 * @module lib/external/live-config
 * @status active
 * @mode utility
 */

import type { FetchImplementation, FetcherOpts, Source } from "./types";
import { enabledCheapSources, resolveExternalMode } from "./mode";
import { emitExternalFetch } from "../telemetry";

type SourceEnvConfig = {
  endpointEnv?: string;
  apiKeyEnv?: string;
  rateLimitPerMinEnv?: string;
  rateLimitQpsEnv?: string;
};

type LiveSourceConfig = {
  requested: boolean;
  enabled: boolean;
  endpoint?: string;
  apiKey?: string;
  fetchImpl?: FetchImplementation;
  headers?: Record<string, string>;
  reason?: string;
  rateLimitQps?: number;
};

const SOURCE_ENV_MAP: Record<Source, SourceEnvConfig> = {
  semrush: {
    endpointEnv: "SEMRUSH_LIVE_ENDPOINT",
    apiKeyEnv: "SEMRUSH_API_KEY",
    rateLimitPerMinEnv: "SEMRUSH_RATE_LIMIT_PER_MIN",
    rateLimitQpsEnv: "SEMRUSH_QPS",
  },
  gtrends: {
    endpointEnv: "GTRENDS_LIVE_ENDPOINT",
    apiKeyEnv: "GTRENDS_API_KEY",
    rateLimitPerMinEnv: "GTRENDS_RATE_LIMIT_PER_MIN",
    rateLimitQpsEnv: "GTRENDS_QPS",
  },
  moz: {
    endpointEnv: "MOZ_LIVE_ENDPOINT",
    apiKeyEnv: "MOZ_API_KEY",
    rateLimitPerMinEnv: "MOZ_RATE_LIMIT_PER_MIN",
    rateLimitQpsEnv: "MOZ_QPS",
  },
  ahrefs: {
    endpointEnv: "AHREFS_LIVE_ENDPOINT",
    apiKeyEnv: "AHREFS_API_KEY",
    rateLimitPerMinEnv: "AHREFS_RATE_LIMIT_PER_MIN",
    rateLimitQpsEnv: "AHREFS_QPS",
  },
  similarweb: {
    endpointEnv: "SIMILARWEB_LIVE_ENDPOINT",
    apiKeyEnv: "SIMILARWEB_API_KEY",
    rateLimitPerMinEnv: "SIMILARWEB_RATE_LIMIT_PER_MIN",
    rateLimitQpsEnv: "SIMILARWEB_QPS",
  },
  wikipedia: {
    // Wikipedia API usually doesn't require an API key, but might have rate limits
    // We'll add endpointEnv just in case a proxy is used.
    endpointEnv: "WIKIPEDIA_LIVE_ENDPOINT",
    rateLimitPerMinEnv: "WIKIPEDIA_RATE_LIMIT_PER_MIN",
    rateLimitQpsEnv: "WIKIPEDIA_QPS",
  },
  fred: {
    apiKeyEnv: "FRED_API_KEY", // FRED requires an API key for direct access
    endpointEnv: "FRED_LIVE_ENDPOINT",
    rateLimitQpsEnv: "FRED_QPS",
  },
  bls: {
    apiKeyEnv: "BLS_API_KEY", // BLS requires registration for v2 API
    endpointEnv: "BLS_LIVE_ENDPOINT",
    rateLimitQpsEnv: "BLS_QPS",
  },
  census: {
    apiKeyEnv: "CENSUS_API_KEY", // Census API key is optional but increases rate limits
    endpointEnv: "CENSUS_LIVE_ENDPOINT",
    rateLimitQpsEnv: "CENSUS_QPS",
  },
  calendar: {},
  curated: {},
  gdelt: {},
  internal: {},
};

const toPositiveNumber = (value: unknown): number | undefined => {
  if (value === undefined || value === null) {
    return undefined;
  }
  const numberValue = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(numberValue) || numberValue <= 0) {
    return undefined;
  }
  return numberValue;
};

const bindFetch = (
  impl?: FetchImplementation
): FetchImplementation | undefined => {
  if (impl) {
    return impl;
  }

  if (typeof fetch === "function") {
    return fetch.bind(globalThis);
  }

  return undefined;
};

export function resolveLiveConfig(
  source: Source,
  opts?: FetcherOpts
): LiveSourceConfig {
  if (opts?.forceMock) {
    return { requested: false, enabled: false, reason: "forced-mock" };
  }

  const mode = resolveExternalMode();
  const cheapSet =
    mode === "cheap" ? new Set(enabledCheapSources()) : undefined;
  const globalFlag = process.env.EXTERNAL_LIVE_FETCH === "1";
  const requested =
    Boolean(opts?.forceLive) ||
    mode === "live" ||
    (mode === "cheap" && cheapSet?.has(source)) ||
    globalFlag;
  if (!requested) {
    return { requested: false, enabled: false };
  }

  const sourceConfig = SOURCE_ENV_MAP[source] ?? {};
  const endpoint =
    opts?.endpointOverride ??
    (sourceConfig.endpointEnv
      ? process.env[sourceConfig.endpointEnv]
      : undefined);

  const apiKey =
    opts?.apiKey ??
    (sourceConfig.apiKeyEnv ? process.env[sourceConfig.apiKeyEnv] : undefined);

  const fetchImpl = bindFetch(opts?.fetchImpl);
  const headers = opts?.headers;

  const envPerMin = toPositiveNumber(
    sourceConfig.rateLimitPerMinEnv
      ? process.env[sourceConfig.rateLimitPerMinEnv]
      : undefined
  );
  const envQps = toPositiveNumber(
    sourceConfig.rateLimitQpsEnv
      ? process.env[sourceConfig.rateLimitQpsEnv]
      : undefined
  );

  const perMinOverride = toPositiveNumber(opts?.rateLimitPerMin);
  const qpsOverride = toPositiveNumber(opts?.rateLimitQps);

  const perMinuteCandidate = perMinOverride ?? envPerMin;
  const rateLimitQps =
    qpsOverride ??
    envQps ??
    (perMinuteCandidate ? perMinuteCandidate / 60 : undefined);

  if (!endpoint) {
    const failureConfig: LiveSourceConfig = {
      requested: true,
      enabled: false,
      reason: "missing-endpoint",
    };
    if (apiKey) {
      failureConfig.apiKey = apiKey;
    }
    if (fetchImpl) {
      failureConfig.fetchImpl = fetchImpl;
    }
    return failureConfig;
  }

  if (!fetchImpl) {
    const failureConfig: LiveSourceConfig = {
      requested: true,
      enabled: false,
      reason: "missing-fetch",
    };
    failureConfig.endpoint = endpoint;
    if (apiKey) {
      failureConfig.apiKey = apiKey;
    }
    return failureConfig;
  }

  return {
    requested: true,
    enabled: true,
    endpoint,
    fetchImpl,
    ...(apiKey ? { apiKey } : {}),
    ...(headers ? { headers } : {}),
    ...(rateLimitQps ? { rateLimitQps } : {}),
  };
}

export function reportLiveFallback(
  source: Source,
  reason: string,
  error?: unknown
): void {
  if (process.env.NODE_ENV === "test") {
    return;
  }

  const context = {
    source,
    reason,
    error: error instanceof Error ? error.message : (error ?? null),
  };

  // eslint-disable-next-line no-console
  console.warn("[ExternalSignals][live-fallback]", JSON.stringify(context));

  // Emit telemetry for external fetch failures (BenchBot_Fixes.md: Telemetry #1)
  emitExternalFetch({
    orgId: "system", // External fetch happens at system level; no org context
    source,
    status: "error",
    durationMs: 0, // Duration not tracked at this level
    error: error instanceof Error ? error.message : String(error ?? reason),
  });
}
