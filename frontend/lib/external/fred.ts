/**
 * Federal Reserve Economic Data (FRED) Adapter
 *
 * STATUS: ACTIVE (Cheap Mode)
 * This adapter is active in cheap mode (free API with registration).
 * Included in DEFAULT_CHEAP_SOURCES.
 *
 * PURPOSE:
 * Fetches macroeconomic indicators from the St. Louis Federal Reserve's
 * FRED database to provide economic context for marketing forecasts.
 *
 * METRICS PROVIDED:
 * - retail_index: E-Commerce Retail Sales (ECOMPCTSA)
 * - inflation_rate: Consumer Price Index - All Items (CPIAUCSL)
 *
 * SERIES IDS SUPPORTED:
 * - ECOMPCTSA: E-Commerce Retail Sales as Percent of Total
 * - CPIAUCSL: Consumer Price Index for All Urban Consumers
 * - GDPC1: Real Gross Domestic Product (mapped but not fetched by default)
 *
 * COST:
 * - FREE: FRED API requires registration but is free to use
 * - Rate limit: 120 requests/minute with API key
 *
 * DATA FRESHNESS:
 * - Most series are monthly, released 2-4 weeks after period end
 * - GDPC1 is quarterly
 *
 * AUTHENTICATION:
 * - Requires FRED_API_KEY environment variable
 * - Get key at: https://fred.stlouisfed.org/docs/api/api_key.html
 *
 * USED BY:
 * - buildContextPack.ts (when 'fred' in enabledCheapSources())
 *
 * API DOCUMENTATION:
 * - https://fred.stlouisfed.org/docs/api/fred/
 * - Series observations: https://fred.stlouisfed.org/docs/api/fred/series_observations.html
 *
 * @module lib/external/fred
 * @status active
 * @mode cheap
 * @cost free (with registration)
 */

import type {
  ContextPackInput,
  ExternalSignal,
  FetcherOpts,
  SeriesPoint,
  SignalMetric,
} from "./types";
import { normalizeIndex } from "./types";

// Map FRED series IDs to SignalMetric values
const FRED_SERIES_TO_METRIC: Record<string, SignalMetric> = {
  ECOMPCTSA: "retail_index",
  CPIAUCSL: "inflation_rate",
  GDPC1: "gdp_growth",
};
import { resolveLiveConfig, reportLiveFallback } from "./live-config";
import { throttle } from "./ratelimit";

/**
 * MOCK: Simulates fetching FRED series data.
 */
async function mockFred(seriesId: string, weeks = 60): Promise<SeriesPoint[]> {
  const base = Math.random() * 5 + 95; // e.g., index around 100
  return Array.from({ length: weeks }, (_, i) => ({
    ts: new Date(Date.now() - (weeks - i) * 7 * 864e5)
      .toISOString()
      .slice(0, 10),
    value: Math.max(0, base + Math.sin(i / 7) * 3 + (Math.random() - 0.5) * 1),
  }));
}

/**
 * Fetches data directly from FRED API.
 * Docs: https://fred.stlouisfed.org/docs/api/fred/
 */
async function fetchDirectFred(
  apiKey: string,
  seriesId: string,
  weekEnd: string,
  fetchImpl: (input: RequestInfo, init?: RequestInit) => Promise<Response>
): Promise<SeriesPoint[]> {
  const FRED_API_BASE = "https://api.stlouisfed.org/fred/series/observations";
  const observationStart = "2020-01-01"; // Fetch data from a fixed start date
  const frequency = "m"; // Monthly frequency for most series
  const _units = "pc1"; // Percent Change from Year Ago (for some series) or "lin" for levels
  const fileType = "json";

  const params = new URLSearchParams({
    series_id: seriesId,
    api_key: apiKey,
    observation_start: observationStart,
    observation_end: weekEnd, // End date
    frequency,
    units: "lin", // Linear units for raw values
    file_type: fileType,
  });

  const url = `${FRED_API_BASE}?${params.toString()}`;

  try {
    await throttle("external:fred", 1); // FRED API is usually 120 req/minute, so 1 QPS is safe
    const res = await fetchImpl(url);

    if (!res.ok) {
      console.warn(
        `FRED fetch failed for series "${seriesId}": ${res.status} - ${await res.text()}`
      );
      return [];
    }

    const data = await res.json();
    if (data.observations && Array.isArray(data.observations)) {
      const seriesPoints: SeriesPoint[] = data.observations
        .filter(
          (obs: { value: string }) =>
            obs.value !== "." && !isNaN(parseFloat(obs.value))
        )
        .map((obs: { date: string; value: string }) => ({
          ts: obs.date, // FRED dates are YYYY-MM-DD
          value: parseFloat(obs.value),
        }));
      return seriesPoints;
    }
    return [];
  } catch (e) {
    console.warn(`Error fetching FRED for "${seriesId}"`, e);
    return [];
  }
}

export async function fetchFred(
  input: Pick<ContextPackInput, "weekEnd">,
  opts: FetcherOpts = {}
): Promise<ExternalSignal[]> {
  const liveConfig = resolveLiveConfig("fred", opts);

  const buildSignals = (
    series: SeriesPoint[],
    seriesId: string,
    label: string
  ): ExternalSignal[] => {
    const signals: ExternalSignal[] = [];
    // Map FRED series ID to SignalMetric, default to retail_index if not found
    const metric: SignalMetric =
      FRED_SERIES_TO_METRIC[seriesId] ?? "retail_index";

    if (series.length) {
      const n = normalizeIndex(series, 12); // Use 12 months for normalization
      signals.push({
        source: "fred",
        metric,
        label: label,
        value: n.value01,
        changeWk: n.wow, // This will effectively be month-over-month for FRED monthly data
        changeYr: n.yoy,
        raw: { seriesId },
        ts: input.weekEnd,
        reliability: "high", // FRED data is reliable
      });
    }

    return signals;
  };

  // Define FRED series to fetch based on general categories
  // ECOMPCTSA: E-Commerce Retail Sales as Percent of Total Retail Sales (monthly)
  // GDPC1: Real Gross Domestic Product (quarterly)
  // CPIAUCSL: Consumer Price Index for All Urban Consumers: All Items (monthly)
  const fredSeriesToFetch = {
    ECOMPCTSA: "E-Commerce Retail Sales",
    CPIAUCSL: "Consumer Price Index (Inflation)",
    // Add more as needed based on analysis. For now, just these two.
  };

  const allFredSignals: ExternalSignal[] = [];

  if (liveConfig.enabled && liveConfig.fetchImpl && liveConfig.apiKey) {
    // Direct API integration
    if (!liveConfig.endpoint) {
      // If no proxy endpoint is specified, use direct FRED API
      try {
        for (const seriesId in fredSeriesToFetch) {
          const series = await fetchDirectFred(
            liveConfig.apiKey,
            seriesId,
            input.weekEnd,
            liveConfig.fetchImpl
          );
          const signals = buildSignals(
            series,
            seriesId,
            fredSeriesToFetch[seriesId as keyof typeof fredSeriesToFetch]
          );
          allFredSignals.push(...signals);
        }
        if (allFredSignals.length > 0) {
          return allFredSignals;
        }
        throw new Error("No FRED data found for terms");
      } catch (error) {
        reportLiveFallback("fred", "direct-fetch-failed", error);
      }
    }
    // Proxy endpoint integration (if configured for FRED)
    else {
      // Logic for proxy fetch, similar to Wikipedia/Semrush if a generic FRED proxy exists
      // For simplicity, we assume direct integration if API key exists for FRED.
      // If endpoint is set, it means a custom proxy, so use that.
      try {
        const params = new URLSearchParams();
        params.set("weekEnd", input.weekEnd);
        // Maybe pass series IDs to the proxy
        params.set("seriesIds", Object.keys(fredSeriesToFetch).join(","));

        await throttle("external:fred", liveConfig.rateLimitQps ?? 5);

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
          throw new Error(`FRED proxy fetch failed (${response.status})`);
        }

        const payload = (await response.json()) as { signals?: unknown[] };
        if (Array.isArray(payload.signals)) {
          // Assuming proxy returns signals already in ExternalSignal format
          allFredSignals.push(...(payload.signals as ExternalSignal[]));
        }

        if (allFredSignals.length > 0) {
          return allFredSignals;
        }

        throw new Error("FRED proxy response missing expected fields");
      } catch (error) {
        reportLiveFallback("fred", "proxy-fetch-failed", error);
      }
    }
  } else if (liveConfig.requested) {
    reportLiveFallback("fred", liveConfig.reason ?? "not-configured");
  }

  // Fallback to mock
  for (const seriesId in fredSeriesToFetch) {
    const series = await mockFred(seriesId, 60); // Mock 60 weeks
    const signals = buildSignals(
      series,
      seriesId,
      fredSeriesToFetch[seriesId as keyof typeof fredSeriesToFetch]
    );
    allFredSignals.push(...signals);
  }
  return allFredSignals;
}
