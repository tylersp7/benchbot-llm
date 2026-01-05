/**
 * SimilarWeb External Data Adapter
 *
 * STATUS: ACTIVE (Live Mode Only)
 * This adapter is only active when EXTERNAL_MODE=live.
 * Requires paid SimilarWeb API subscription.
 *
 * PURPOSE:
 * Fetches website traffic and engagement metrics from SimilarWeb
 * to provide category traffic share signals for forecasting.
 *
 * METRICS PROVIDED:
 * - traffic_share: Normalized category traffic index (0-1)
 *
 * API INTEGRATION:
 * - Uses SimilarWeb Total Traffic & Engagement endpoint
 * - Returns monthly visit data over 12-month period
 * - Values normalized to millions for scaling
 *
 * COST:
 * - SimilarWeb API is paid; pricing varies by plan
 * - Conservative rate limit: 0.5 QPS (30 req/min)
 *
 * AUTHENTICATION:
 * - SIMILARWEB_API_KEY: API key from SimilarWeb account
 * - SIMILARWEB_LIVE_ENDPOINT: Optional proxy URL
 *
 * DATA PROVIDED:
 * - Monthly visits for a domain
 * - Global traffic (country=world)
 * - Main domain only or including subdomains
 *
 * RESPONSE FORMAT:
 * - { visits: [{ date: "2024-01", visits: 12345678 }, ...] }
 *
 * FALLBACK:
 * When API unavailable or in stub/cheap mode, returns mock data
 * for development and testing purposes.
 *
 * USED BY:
 * - buildContextPack.ts (when mode === 'live')
 *
 * API DOCUMENTATION:
 * - https://developer.similarweb.com/docs/web/total-traffic-and-engagement
 *
 * @module lib/external/similarweb
 * @status active
 * @mode live
 * @cost paid
 */

import type {
  ContextPackInput,
  ExternalSignal,
  FetcherOpts,
  SeriesPoint,
} from "./types";
import { normalizeIndex } from "./types";
import { resolveLiveConfig, reportLiveFallback } from "./live-config";
import { throttle } from "./ratelimit";

/** MOCK: Replace with Similarweb Category API (traffic index per category). */
async function mockSimilarweb(
  _category: string | undefined
): Promise<SeriesPoint[]> {
  const weeks = 60;
  const base = 70 + Math.random() * 20;
  return Array.from({ length: weeks }, (_, i) => ({
    ts: new Date(Date.now() - (weeks - i) * 7 * 864e5)
      .toISOString()
      .slice(0, 10),
    value: base + Math.cos(i / 3) * 18 + (Math.random() - 0.5) * 8,
  }));
}

/**
 * Direct SimilarWeb API integration
 * Uses the Total Traffic endpoint to get monthly visits as a time series
 * Docs: https://developer.similarweb.com/docs/web/total-traffic-and-engagement
 */
async function fetchDirectSimilarweb(
  apiKey: string,
  domain: string,
  fetchImpl: (input: RequestInfo, init?: RequestInit) => Promise<Response>
): Promise<SeriesPoint[]> {
  // Calculate date range (last 12 months to get enough weekly data)
  const endDate = new Date();
  const startDate = new Date(endDate);
  startDate.setMonth(startDate.getMonth() - 12);

  const formatMonth = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

  const url = `https://api.similarweb.com/v1/website/${encodeURIComponent(domain)}/total-traffic-and-engagement/visits?api_key=${apiKey}&start_date=${formatMonth(startDate)}&end_date=${formatMonth(endDate)}&country=world&granularity=monthly&main_domain_only=false&format=json`;

  try {
    await throttle("external:similarweb", 0.5); // Conservative rate limit (0.5 req/s)
    const res = await fetchImpl(url, {
      headers: {
        Accept: "application/json",
      },
    });

    if (!res.ok) {
      throw new Error(`SimilarWeb API failed: ${res.status} ${res.statusText}`);
    }

    const data = await res.json();
    // Response format: { visits: [{ date: "2024-01", visits: 12345678 }, ...] }
    const visits = data.visits || [];

    if (!Array.isArray(visits) || visits.length === 0) {
      throw new Error("SimilarWeb response missing visits data");
    }

    // Convert to SeriesPoint format
    // Note: SimilarWeb returns monthly data, we'll use it as-is for normalization
    const series: SeriesPoint[] = visits
      .map((v: { date?: string; visits?: number }) => {
        if (!v.date || typeof v.visits !== "number") return null;
        return {
          ts: `${v.date}-01`, // Convert "2024-01" to "2024-01-01"
          value: v.visits / 1000000, // Normalize to millions for scaling
        };
      })
      .filter((p): p is SeriesPoint => p !== null);

    return series;
  } catch (error) {
    console.warn("SimilarWeb direct fetch error:", error);
    throw error;
  }
}

export async function fetchSimilarweb(
  input: Pick<ContextPackInput, "category" | "weekEnd" | "domain">,
  opts: FetcherOpts = {}
): Promise<ExternalSignal[]> {
  const liveConfig = resolveLiveConfig("similarweb", opts);

  const coerceSeries = (value: unknown): SeriesPoint[] => {
    if (!Array.isArray(value)) {
      return [];
    }

    return value
      .map(point => {
        if (!point || typeof point !== "object") return null;
        const ts = (point as Record<string, unknown>).ts;
        const val = (point as Record<string, unknown>).value;
        if (typeof ts !== "string" || typeof val !== "number") {
          return null;
        }
        return { ts, value: val };
      })
      .filter((p): p is SeriesPoint => Boolean(p));
  };

  const buildSignals = (series: SeriesPoint[]): ExternalSignal[] => {
    const normalized = normalizeIndex(series, 52);
    return [
      {
        source: "similarweb",
        metric: "traffic_share",
        label: "Category traffic index (Similarweb)",
        value: normalized.value01,
        changeWk: normalized.wow,
        changeYr: normalized.yoy,
        raw: { category: input.category, window: normalized.window },
        ts: input.weekEnd,
        reliability: "medium",
      },
    ];
  };

  if (liveConfig.enabled && liveConfig.endpoint && liveConfig.fetchImpl) {
    try {
      const params = new URLSearchParams({
        category: input.category ?? "",
        weekEnd: input.weekEnd,
      });

      const requestedQps =
        liveConfig.rateLimitQps ??
        opts.rateLimitQps ??
        (opts.rateLimitPerMin ? opts.rateLimitPerMin / 60 : undefined);
      await throttle(
        "external:similarweb",
        requestedQps && requestedQps > 0 ? requestedQps : 3
      );

      const response = await liveConfig.fetchImpl(
        `${liveConfig.endpoint}${liveConfig.endpoint.includes("?") ? "&" : "?"}${params.toString()}`,
        {
          headers: {
            Accept: "application/json",
            ...(liveConfig.apiKey
              ? { Authorization: `Bearer ${liveConfig.apiKey}` }
              : {}),
            ...(liveConfig.headers ?? {}),
          },
        }
      );

      if (!response.ok) {
        throw new Error(`Similarweb fetch failed (${response.status})`);
      }

      const payload = (await response.json()) as { series?: unknown };
      const series = coerceSeries(payload.series);

      if (series.length) {
        return buildSignals(series);
      }

      throw new Error("Similarweb response missing expected fields");
    } catch (error) {
      reportLiveFallback("similarweb", "fetch-failed", error);
    }
  }

  // Case 2: Direct Vendor Integration (API key, no proxy endpoint)
  // Note: Check 'requested' not 'enabled' because live-config returns enabled=false when no endpoint
  else if (
    liveConfig.requested &&
    !liveConfig.endpoint &&
    liveConfig.apiKey &&
    liveConfig.fetchImpl &&
    input.domain
  ) {
    try {
      const series = await fetchDirectSimilarweb(
        liveConfig.apiKey,
        input.domain,
        liveConfig.fetchImpl
      );
      if (series.length) {
        return buildSignals(series);
      }
    } catch (error) {
      reportLiveFallback("similarweb", "direct-fetch-failed", error);
    }
  }

  // Case 3: Fallback to mock
  else if (liveConfig.requested) {
    reportLiveFallback("similarweb", liveConfig.reason ?? "not-configured");
  }

  const series = await mockSimilarweb(input.category);
  return buildSignals(series);
}
