import type { FetchImplementation, FetcherOpts, Source } from "./types";

type SourceEnvConfig = {
  endpointEnv?: string;
  apiKeyEnv?: string;
};

type LiveSourceConfig = {
  requested: boolean;
  enabled: boolean;
  endpoint?: string;
  apiKey?: string;
  fetchImpl?: FetchImplementation;
  headers?: Record<string, string>;
  reason?: string;
};

const SOURCE_ENV_MAP: Record<Source, SourceEnvConfig> = {
  semrush: { endpointEnv: "SEMRUSH_LIVE_ENDPOINT", apiKeyEnv: "SEMRUSH_API_KEY" },
  gtrends: { endpointEnv: "GTRENDS_LIVE_ENDPOINT", apiKeyEnv: "GTRENDS_API_KEY" },
  moz: { endpointEnv: "MOZ_LIVE_ENDPOINT", apiKeyEnv: "MOZ_API_KEY" },
  ahrefs: { endpointEnv: "AHREFS_LIVE_ENDPOINT", apiKeyEnv: "AHREFS_API_KEY" },
  similarweb: { endpointEnv: "SIMILARWEB_LIVE_ENDPOINT", apiKeyEnv: "SIMILARWEB_API_KEY" },
  calendar: {},
  curated: {},
};

const GLOBAL_FLAG = process.env.EXTERNAL_LIVE_FETCH === "1";

const bindFetch = (impl?: FetchImplementation): FetchImplementation | undefined => {
  if (impl) {
    return impl;
  }

  if (typeof fetch === "function") {
    return fetch.bind(globalThis);
  }

  return undefined;
};

export function resolveLiveConfig(source: Source, opts?: FetcherOpts): LiveSourceConfig {
  if (opts?.forceMock) {
    return { requested: false, enabled: false, reason: "forced-mock" };
  }

  const requested = Boolean(opts?.forceLive) || GLOBAL_FLAG;
  if (!requested) {
    return { requested: false, enabled: false };
  }

  const sourceConfig = SOURCE_ENV_MAP[source] ?? {};
  const endpoint =
    opts?.endpointOverride ??
    (sourceConfig.endpointEnv ? process.env[sourceConfig.endpointEnv] : undefined);

  const apiKey =
    opts?.apiKey ??
    (sourceConfig.apiKeyEnv ? process.env[sourceConfig.apiKeyEnv] : undefined);

  const fetchImpl = bindFetch(opts?.fetchImpl);
  const headers = opts?.headers;

  if (!endpoint) {
    return {
      requested: true,
      enabled: false,
      endpoint,
      apiKey,
      fetchImpl,
      reason: "missing-endpoint",
    };
  }

  if (!fetchImpl) {
    return {
      requested: true,
      enabled: false,
      endpoint,
      apiKey,
      reason: "missing-fetch",
    };
  }

  return {
    requested: true,
    enabled: true,
    endpoint,
    apiKey,
    fetchImpl,
    headers,
  };
}

export function reportLiveFallback(source: Source, reason: string, error?: unknown): void {
  if (process.env.NODE_ENV === "test") {
    return;
  }

  const context = {
    source,
    reason,
    error: error instanceof Error ? error.message : error ?? null,
  };

  // eslint-disable-next-line no-console
  console.warn("[ExternalSignals][live-fallback]", JSON.stringify(context));
}
