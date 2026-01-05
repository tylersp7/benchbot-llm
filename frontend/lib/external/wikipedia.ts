/**
 * Wikipedia Pageviews External Data Adapter
 *
 * STATUS: ACTIVE (Cheap Mode)
 * This adapter is active in cheap mode (free public API).
 * Included in DEFAULT_CHEAP_SOURCES.
 *
 * PURPOSE:
 * Fetches Wikipedia article pageview data to measure public interest
 * in category topics as a proxy for consumer demand signals.
 *
 * METRICS PROVIDED:
 * - category_interest: Normalized pageview trend for category terms
 *
 * API INTEGRATION:
 * - Uses Wikimedia Pageviews REST API
 * - Monthly granularity (daily not supported for aggregation)
 * - English Wikipedia (en.wikipedia.org)
 * - All access types (desktop, mobile)
 *
 * DATA CHARACTERISTICS:
 * - Public interest proxy (not direct purchase intent)
 * - Can be noisy (events, controversies affect pageviews)
 * - Useful for broad category trends
 *
 * COST:
 * - FREE: Wikimedia API is publicly available
 * - Conservative rate limit: 5 QPS
 *
 * ARTICLE TITLE MAPPING:
 * - Spaces converted to underscores
 * - URL encoded for API compatibility
 *
 * AGGREGATION:
 * - Multiple terms: Pageviews summed by date
 * - 12-month historical window
 *
 * FALLBACK:
 * When API unavailable, returns mock data for development.
 *
 * USED BY:
 * - buildContextPack.ts (when 'wikipedia' in enabledCheapSources())
 *
 * API DOCUMENTATION:
 * - https://wikimedia.org/api/rest_v1/metrics/pageviews/
 *
 * @module lib/external/wikipedia
 * @status active
 * @mode cheap
 * @cost free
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

/**
 * MOCK: Simulates fetching Wikipedia pageview data.
 */
async function mockWikipedia(
  articleTitles: string[],
  weeks = 60
): Promise<SeriesPoint[]> {
  const base = 1000 + Math.random() * 2000;
  return Array.from({ length: weeks }, (_, i) => ({
    ts: new Date(Date.now() - (weeks - i) * 7 * 864e5)
      .toISOString()
      .slice(0, 10),
    value: Math.max(
      0,
      base + Math.sin(i / 5) * 500 + (Math.random() - 0.5) * 200
    ),
  }));
}

/**
 * Fetches Wikipedia pageview data for a given set of articles.
 * Uses the Wikimedia Pageviews API.
 * Docs: https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/{project}/{access}/{agent}/{article}/{granularity}/{start}/{end}
 */
async function fetchDirectWikipedia(
  terms: string[],
  weekEnd: string, // weekEnd will be used to determine the monthly range
  fetchImpl: (input: RequestInfo, init?: RequestInit) => Promise<Response>
): Promise<SeriesPoint[]> {
  const WIKIPEDIA_API_BASE =
    "https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article";
  const project = "en.wikipedia.org"; // English Wikipedia
  const access = "all-access"; // desktop, mobile-app, mobile-web, all-access
  const agent = "user"; // all-agents, user, spider, automated

  const endDate = new Date(weekEnd);
  // Wikipedia API typically works with daily or monthly granularity.
  // For weekly trends, we'll fetch monthly data for the last 12 months.
  // The API doesn't allow "weekly" granularity.
  const granularity = "monthly";

  const allSeriesPoints: SeriesPoint[] = [];

  for (const term of terms) {
    const article = encodeURIComponent(term.replace(/ /g, "_")); // Wikipedia article titles use underscores

    // Fetch last 12 months of data
    for (let i = 0; i < 12; i++) {
      const currentMonth = new Date(endDate);
      currentMonth.setMonth(endDate.getMonth() - i);
      const year = currentMonth.getFullYear();
      const month = String(currentMonth.getMonth() + 1).padStart(2, "0");
      const day = "01"; // API expects full date even for monthly granularity, but it's ignored

      const start = `${year}${month}${day}`;
      const end = `${year}${month}${day}`; // Fetching one month at a time for simplicity of date range

      const url = `${WIKIPEDIA_API_BASE}/${project}/${access}/${agent}/${article}/${granularity}/${start}/${end}`;

      try {
        await throttle("external:wikipedia", 5); // Conservative rate limit
        const res = await fetchImpl(url);
        if (!res.ok) {
          if (res.status === 404) {
            // Article not found, just skip
            continue;
          }
          console.warn(
            `Wikipedia fetch failed for term "${term}": ${res.status} - ${await res.text()}`
          );
          continue;
        }

        const data = await res.json();
        // The API returns 'items' array, each item has 'timestamp' and 'views'
        if (data.items && Array.isArray(data.items)) {
          data.items.forEach((item: { timestamp: string; views: number }) => {
            // timestamp is YYYYMMDDHH format, convert to YYYY-MM-DD
            const year = item.timestamp.substring(0, 4);
            const month = item.timestamp.substring(4, 6);
            const day = item.timestamp.substring(6, 8);
            allSeriesPoints.push({
              ts: `${year}-${month}-${day}`,
              value: item.views,
            });
          });
        }
      } catch (e) {
        console.warn(`Error fetching Wikipedia for "${term}"`, e);
      }
    }
  }

  // Aggregate pageviews by date (sum views for multiple terms on the same day/month)
  const aggregatedByTs = new Map<string, number>();
  allSeriesPoints.forEach(point => {
    const current = aggregatedByTs.get(point.ts) || 0;
    aggregatedByTs.set(point.ts, current + point.value);
  });

  const finalSeries = Array.from(aggregatedByTs.entries())
    .map(([ts, value]) => ({ ts, value }))
    .sort((a, b) => new Date(a.ts).getTime() - new Date(b.ts).getTime());

  return finalSeries;
}

export async function fetchWikipedia(
  input: Pick<ContextPackInput, "categoryTerms" | "weekEnd">,
  opts: FetcherOpts = {}
): Promise<ExternalSignal[]> {
  const liveConfig = resolveLiveConfig("wikipedia", opts);

  const buildSignals = (series: SeriesPoint[]): ExternalSignal[] => {
    const signals: ExternalSignal[] = [];

    if (series.length) {
      const n = normalizeIndex(series, 52); // Use 52 weeks for normalization, even if data is monthly
      signals.push({
        source: "wikipedia",
        metric: "category_interest", // Re-use category_interest for now
        label: "Wikipedia Pageviews (category)",
        value: n.value01,
        changeWk: n.wow, // WoW will be for month-over-month effectively
        changeYr: n.yoy,
        raw: { window: n.window, terms: input.categoryTerms },
        ts: input.weekEnd,
        reliability: "medium", // Wikipedia can be noisy
      });
    }

    return signals;
  };

  if (liveConfig.enabled && liveConfig.fetchImpl) {
    // Direct API integration
    if (!liveConfig.endpoint) {
      try {
        const series = await fetchDirectWikipedia(
          input.categoryTerms,
          input.weekEnd,
          liveConfig.fetchImpl
        );
        if (series.length > 0) {
          return buildSignals(series);
        }
        throw new Error("No pageview data found for terms");
      } catch (error) {
        reportLiveFallback("wikipedia", "direct-fetch-failed", error);
      }
    }
    // Proxy endpoint integration (if configured for Wikipedia)
    else {
      try {
        const params = new URLSearchParams();
        params.set("weekEnd", input.weekEnd);
        if (input.categoryTerms.length) {
          params.set("terms", input.categoryTerms.join(","));
        }

        await throttle("external:wikipedia", liveConfig.rateLimitQps ?? 5);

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
          throw new Error(`Wikipedia proxy fetch failed (${response.status})`);
        }

        const payload = (await response.json()) as { series?: unknown };
        const series = Array.isArray(payload.series)
          ? payload.series.map((p: any) => ({ ts: p.ts, value: p.value }))
          : [];

        if (series.length > 0) {
          return buildSignals(series);
        }

        throw new Error("Wikipedia proxy response missing expected fields");
      } catch (error) {
        reportLiveFallback("wikipedia", "proxy-fetch-failed", error);
      }
    }
  } else if (liveConfig.requested) {
    reportLiveFallback("wikipedia", liveConfig.reason ?? "not-configured");
  }

  // Fallback to mock
  const series = await mockWikipedia(input.categoryTerms, 60); // Mock 60 weeks
  return buildSignals(series);
}
