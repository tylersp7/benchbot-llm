/**
 * Google Trends External Data Adapter
 *
 * STATUS: ACTIVE (Live Mode)
 * This adapter is active when EXTERNAL_MODE=live.
 * Supports multiple data sources for flexibility.
 *
 * PURPOSE:
 * Fetches search interest trends from Google Trends to measure
 * brand awareness and category demand signals for forecasting.
 *
 * METRICS PROVIDED:
 * - category_interest: Search interest for category terms (0-100 normalized)
 * - brand_interest: Search interest for brand terms (0-100 normalized)
 *
 * DATA SOURCES (in priority order):
 * 1. Custom proxy endpoint (GTRENDS_LIVE_ENDPOINT) - Self-hosted scraper
 * 2. SerpAPI Google Trends (SERPAPI_API_KEY) - Third-party API
 * 3. Mock data - For development/testing
 *
 * COST:
 * - SerpAPI: $50/month for 5,000 searches (most common)
 * - Custom proxy: Self-hosted costs vary
 * - Mock: FREE
 *
 * RATE LIMITS:
 * - SerpAPI: Depends on plan (100 free/month, then paid)
 * - Custom proxy: As configured
 * - Conservative default: 0.5 QPS (30 req/min)
 *
 * FEATURES:
 * - Multi-term comparison (up to 5 terms)
 * - Geographic filtering (country, state)
 * - Real-time trending topics discovery
 * - 12-month historical data
 *
 * AUTHENTICATION:
 * - GTRENDS_LIVE_ENDPOINT: Custom proxy URL (optional auth via headers)
 * - SERPAPI_API_KEY: SerpAPI authentication key
 *
 * USED BY:
 * - buildContextPack.ts (when 'gtrends' in enabledLiveSources())
 *
 * API DOCUMENTATION:
 * - SerpAPI: https://serpapi.com/google-trends-api
 * - Google Trends (unofficial): https://trends.google.com/trends/
 *
 * @module lib/external/gtrends
 * @status active
 * @mode live
 * @cost variable (free mock, paid SerpAPI)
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

const SERPAPI_TRENDS_BASE = "https://serpapi.com/search.json";

type SerpApiTrendsResponse = {
  interest_over_time?: {
    timeline_data?: Array<{
      date: string;
      timestamp?: string;
      values: Array<{
        query: string;
        value: string;
        extracted_value: number;
      }>;
    }>;
  };
  error?: string;
};

/** MOCK: Simulates Google Trends data. */
async function mockTrends(
  _terms: string[],
  weeks = 60
): Promise<SeriesPoint[]> {
  const base = 40 + Math.random() * 30;
  return Array.from({ length: weeks }, (_, i) => ({
    ts: new Date(Date.now() - (weeks - i) * 7 * 864e5)
      .toISOString()
      .slice(0, 10),
    value: Math.max(
      0,
      base + Math.sin(i / 4) * 25 + (Math.random() - 0.5) * 10
    ),
  }));
}

/**
 * Fetch trends data from SerpAPI Google Trends endpoint.
 *
 * Rate limits depend on plan:
 * - Free: 100 searches/month
 * - Paid: Higher limits
 */
async function fetchSerpApiTrends(
  apiKey: string,
  terms: string[],
  geo: string | undefined,
  fetchImpl: (input: RequestInfo, init?: RequestInit) => Promise<Response>
): Promise<SeriesPoint[]> {
  if (!terms.length) return [];

  // SerpAPI expects a single query string (comma-separated for comparisons)
  const query = terms.slice(0, 5).join(","); // Max 5 terms for comparison

  const params = new URLSearchParams({
    engine: "google_trends",
    q: query,
    api_key: apiKey,
    data_type: "TIMESERIES",
    date: "today 12-m", // Last 12 months
  });

  if (geo) {
    // Convert geo format (US-CA -> US-CA, US -> US)
    params.set("geo", geo);
  }

  try {
    await throttle("external:gtrends:serpapi", 0.5); // Conservative rate limit

    const response = await fetchImpl(
      `${SERPAPI_TRENDS_BASE}?${params.toString()}`
    );

    if (!response.ok) {
      console.warn(`SerpAPI Trends fetch failed: ${response.status}`);
      return [];
    }

    const data: SerpApiTrendsResponse = await response.json();

    if (data.error) {
      console.warn(`SerpAPI error: ${data.error}`);
      return [];
    }

    const timelineData = data.interest_over_time?.timeline_data;
    if (!timelineData?.length) return [];

    // Extract the first query's values (or average if multiple)
    const points: SeriesPoint[] = timelineData.map(point => {
      // Average across all compared terms
      const values = point.values
        .map(v => v.extracted_value)
        .filter(v => typeof v === "number");
      const avgValue = values.length
        ? values.reduce((a, b) => a + b, 0) / values.length
        : 0;

      // Parse date from "Dec 31 - Jan 6, 2024" or timestamp
      let ts: string;
      if (point.timestamp) {
        ts = new Date(parseInt(point.timestamp, 10) * 1000)
          .toISOString()
          .slice(0, 10);
      } else {
        // Extract end date from range or use current date
        const dateMatch = point.date.match(/\d{4}/);
        ts = dateMatch
          ? `${dateMatch[0]}-01-01`
          : new Date().toISOString().slice(0, 10);
      }

      return { ts, value: avgValue };
    });

    return points.sort((a, b) => a.ts.localeCompare(b.ts));
  } catch (e) {
    console.warn("Error fetching SerpAPI Trends", e);
    return [];
  }
}

export async function fetchGTrends(
  input: Pick<
    ContextPackInput,
    "brandTerms" | "categoryTerms" | "weekEnd" | "geo"
  >,
  opts: FetcherOpts = {}
): Promise<ExternalSignal[]> {
  const liveConfig = resolveLiveConfig("gtrends", opts);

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
      .filter((point): point is SeriesPoint => Boolean(point));
  };

  const buildSignals = (
    categorySeries: SeriesPoint[],
    brandSeries: SeriesPoint[]
  ): ExternalSignal[] => {
    const signals: ExternalSignal[] = [];

    if (categorySeries.length) {
      const normalized = normalizeIndex(categorySeries, 52);
      signals.push({
        source: "gtrends",
        metric: "category_interest",
        label: "Google Trends (category)",
        value: normalized.value01,
        changeWk: normalized.wow,
        changeYr: normalized.yoy,
        raw: { terms: input.categoryTerms },
        ts: input.weekEnd,
        reliability: "medium",
      });
    }

    if (brandSeries.length) {
      const normalized = normalizeIndex(brandSeries, 52);
      signals.push({
        source: "gtrends",
        metric: "brand_interest",
        label: "Google Trends (brand)",
        value: normalized.value01,
        changeWk: normalized.wow,
        changeYr: normalized.yoy,
        raw: { terms: input.brandTerms },
        ts: input.weekEnd,
        reliability: "medium",
      });
    }

    return signals;
  };

  if (liveConfig.enabled && liveConfig.endpoint && liveConfig.fetchImpl) {
    try {
      const params = new URLSearchParams({
        weekEnd: input.weekEnd,
      });
      if (input.geo) {
        params.set("geo", input.geo);
      }
      if (input.brandTerms.length) {
        params.set("brandTerms", input.brandTerms.join(","));
      }
      if (input.categoryTerms.length) {
        params.set("categoryTerms", input.categoryTerms.join(","));
      }

      const requestedQps =
        liveConfig.rateLimitQps ??
        opts.rateLimitQps ??
        (opts.rateLimitPerMin ? opts.rateLimitPerMin / 60 : undefined);
      await throttle(
        "external:gtrends",
        requestedQps && requestedQps > 0 ? requestedQps : 5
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
        throw new Error(`GTrends fetch failed (${response.status})`);
      }

      const payload = (await response.json()) as {
        categorySeries?: unknown;
        brandSeries?: unknown;
      };

      const categorySeries = coerceSeries(payload.categorySeries);
      const brandSeries = coerceSeries(payload.brandSeries);

      if (categorySeries.length || brandSeries.length) {
        return buildSignals(categorySeries, brandSeries);
      }

      throw new Error("GTrends response missing expected fields");
    } catch (error) {
      reportLiveFallback("gtrends", "fetch-failed", error);
    }
  } else if (liveConfig.requested) {
    // Try SerpAPI if SERPAPI_API_KEY is set (alternative to custom proxy)
    const serpApiKey = process.env.SERPAPI_API_KEY;
    if (serpApiKey && liveConfig.fetchImpl) {
      try {
        const [catSeries, brandSeries] = await Promise.all([
          input.categoryTerms.length
            ? fetchSerpApiTrends(
                serpApiKey,
                input.categoryTerms,
                input.geo,
                liveConfig.fetchImpl
              )
            : Promise.resolve([]),
          input.brandTerms.length
            ? fetchSerpApiTrends(
                serpApiKey,
                input.brandTerms,
                input.geo,
                liveConfig.fetchImpl
              )
            : Promise.resolve([]),
        ]);

        if (catSeries.length || brandSeries.length) {
          return buildSignals(catSeries, brandSeries);
        }
      } catch (error) {
        reportLiveFallback("gtrends", "serpapi-failed", error);
      }
    } else {
      reportLiveFallback("gtrends", liveConfig.reason ?? "not-configured");
    }
  }

  // Fallback to mock data
  const [catSeries, brandSeries] = await Promise.all([
    mockTrends(input.categoryTerms),
    mockTrends(input.brandTerms),
  ]);

  return buildSignals(catSeries, brandSeries);
}

/**
 * Fetch real-time trending topics for a region.
 * Useful for discovering emerging search trends.
 */
export async function fetchTrendingTopics(
  geo: string = "US",
  opts: FetcherOpts = {}
): Promise<Array<{ title: string; traffic: number; articles: number }>> {
  const serpApiKey = process.env.SERPAPI_API_KEY;
  if (!serpApiKey) return [];

  const fetchImpl =
    opts.fetchImpl ??
    (typeof fetch === "function" ? fetch.bind(globalThis) : null);
  if (!fetchImpl) return [];

  try {
    await throttle("external:gtrends:trending", 0.5);

    const params = new URLSearchParams({
      engine: "google_trends_trending_now",
      geo,
      api_key: serpApiKey,
    });

    const response = await fetchImpl(
      `${SERPAPI_TRENDS_BASE}?${params.toString()}`
    );

    if (!response.ok) return [];

    const data = (await response.json()) as {
      trending_searches?: Array<{
        query: string;
        traffic?: string;
        articles?: Array<unknown>;
      }>;
    };

    return (data.trending_searches ?? []).slice(0, 10).map(item => ({
      title: item.query,
      traffic: parseInt(item.traffic?.replace(/[^\d]/g, "") ?? "0", 10),
      articles: item.articles?.length ?? 0,
    }));
  } catch {
    return [];
  }
}
