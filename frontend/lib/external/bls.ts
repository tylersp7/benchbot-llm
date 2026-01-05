/**
 * Bureau of Labor Statistics (BLS) External Data Adapter
 *
 * STATUS: ACTIVE (Cheap Mode)
 * This adapter is active in cheap mode (free API, no cost).
 * Included in DEFAULT_CHEAP_SOURCES.
 *
 * PURPOSE:
 * Fetches employment and economic indicators from the BLS public API
 * to provide macroeconomic context for marketing forecasts.
 *
 * METRICS PROVIDED:
 * - unemployment_rate: National/state unemployment rate
 * - employment_level: Total employment numbers
 * - cpi_inflation: Consumer Price Index (inflation proxy)
 * - nonfarm_payrolls: Job market health indicator
 *
 * COST:
 * - FREE: BLS API v2 is publicly available
 * - Rate limited to prevent abuse
 * - Optional API key for higher limits (25 req/day without, 500 with)
 *
 * DATA FRESHNESS:
 * - Unemployment: Monthly, released first Friday of month
 * - CPI: Monthly, mid-month release
 * - Employment: Monthly
 *
 * USED BY:
 * - buildContextPack.ts (when 'bls' in enabledCheapSources())
 *
 * API DOCUMENTATION:
 * https://www.bls.gov/developers/api_signature_v2.htm
 *
 * @module lib/external/bls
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
 * BLS Series IDs for key economic indicators.
 *
 * Series ID format:
 * - LNS14000000: National unemployment rate (seasonally adjusted)
 * - LAUST040000000000003: State unemployment rate (e.g., 04 = Arizona)
 * - CES0000000001: Total nonfarm employment
 * - CUUR0000SA0: Consumer Price Index (CPI-U)
 *
 * Docs: https://www.bls.gov/developers/api_signature_v2.htm
 */
export const BLS_SERIES = {
  // National unemployment rate (seasonally adjusted)
  UNEMPLOYMENT_NATIONAL: "LNS14000000",
  // Employment level
  EMPLOYMENT_LEVEL: "LNS12000000",
  // CPI-U All items (inflation proxy)
  CPI_ALL_ITEMS: "CUUR0000SA0",
  // Total nonfarm payrolls
  NONFARM_PAYROLLS: "CES0000000001",
} as const;

// State FIPS codes for state-level unemployment queries
export const STATE_FIPS: Record<string, string> = {
  AL: "01",
  AK: "02",
  AZ: "04",
  AR: "05",
  CA: "06",
  CO: "08",
  CT: "09",
  DE: "10",
  FL: "12",
  GA: "13",
  HI: "15",
  ID: "16",
  IL: "17",
  IN: "18",
  IA: "19",
  KS: "20",
  KY: "21",
  LA: "22",
  ME: "23",
  MD: "24",
  MA: "25",
  MI: "26",
  MN: "27",
  MS: "28",
  MO: "29",
  MT: "30",
  NE: "31",
  NV: "32",
  NH: "33",
  NJ: "34",
  NM: "35",
  NY: "36",
  NC: "37",
  ND: "38",
  OH: "39",
  OK: "40",
  OR: "41",
  PA: "42",
  RI: "44",
  SC: "45",
  SD: "46",
  TN: "47",
  TX: "48",
  UT: "49",
  VT: "50",
  VA: "51",
  WA: "53",
  WV: "54",
  WI: "55",
  WY: "56",
  DC: "11",
};

/**
 * Generate state unemployment series ID.
 * Format: LASST{FIPS}0000000000003
 */
export function getStateUnemploymentSeriesId(stateCode: string): string | null {
  const fips = STATE_FIPS[stateCode.toUpperCase()];
  if (!fips) return null;
  return `LASST${fips}0000000000003`;
}

type BLSObservation = {
  year: string;
  period: string;
  periodName: string;
  value: string;
  footnotes: Array<{ code: string; text: string }>;
};

type BLSSeriesResponse = {
  seriesID: string;
  data: BLSObservation[];
};

type BLSApiResponse = {
  status: string;
  responseTime: number;
  message?: string[];
  Results?: {
    series: BLSSeriesResponse[];
  };
};

/**
 * MOCK: Simulates fetching BLS series data.
 */
async function mockBLS(seriesId: string, months = 36): Promise<SeriesPoint[]> {
  const baseValue = seriesId.includes("LNS14")
    ? 4.0 // unemployment ~4%
    : seriesId.includes("CPI")
      ? 300 // CPI index
      : 100;

  const volatility = seriesId.includes("LNS14") ? 0.5 : 2;

  return Array.from({ length: months }, (_, i) => {
    const date = new Date();
    date.setMonth(date.getMonth() - (months - i));
    return {
      ts: date.toISOString().slice(0, 10),
      value: Math.max(
        0,
        baseValue +
          Math.sin(i / 6) * volatility +
          (Math.random() - 0.5) * volatility
      ),
    };
  });
}

/**
 * Convert BLS period format (M01-M12) to ISO date string.
 */
function blsPeriodToDate(year: string, period: string): string {
  const month = period.replace("M", "").padStart(2, "0");
  return `${year}-${month}-01`;
}

/**
 * Fetches data directly from BLS API v2.
 * Docs: https://www.bls.gov/developers/api_signature_v2.htm
 *
 * Rate limits:
 * - Unregistered: 25 queries/day, 10 years of data
 * - Registered (API key): 500 queries/day, 20 years of data
 */
async function fetchDirectBLS(
  apiKey: string | undefined,
  seriesIds: string[],
  startYear: number,
  endYear: number,
  fetchImpl: (input: RequestInfo, init?: RequestInit) => Promise<Response>
): Promise<Map<string, SeriesPoint[]>> {
  const BLS_API_BASE = "https://api.bls.gov/publicAPI/v2/timeseries/data/";

  const payload: Record<string, unknown> = {
    seriesid: seriesIds,
    startyear: startYear.toString(),
    endyear: endYear.toString(),
  };

  // API key enables higher rate limits and more data
  if (apiKey) {
    payload.registrationkey = apiKey;
  }

  try {
    await throttle("external:bls", 0.5); // BLS is conservative; limit to 0.5 QPS

    const res = await fetchImpl(BLS_API_BASE, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      console.warn(`BLS fetch failed: ${res.status} - ${await res.text()}`);
      return new Map();
    }

    const data: BLSApiResponse = await res.json();

    if (data.status !== "REQUEST_SUCCEEDED" || !data.Results?.series) {
      console.warn(`BLS API error:`, data.message);
      return new Map();
    }

    const result = new Map<string, SeriesPoint[]>();

    for (const series of data.Results.series) {
      const points: SeriesPoint[] = series.data
        .filter(obs => obs.value !== "-" && !isNaN(parseFloat(obs.value)))
        .map(obs => ({
          ts: blsPeriodToDate(obs.year, obs.period),
          value: parseFloat(obs.value),
        }))
        .reverse(); // BLS returns newest first; we want oldest first

      result.set(series.seriesID, points);
    }

    return result;
  } catch (e) {
    console.warn("Error fetching BLS data", e);
    return new Map();
  }
}

export type BLSFetchInput = Pick<ContextPackInput, "weekEnd" | "geo">;

/**
 * Main BLS fetcher for the external signals pipeline.
 *
 * Fetches key economic indicators and normalizes them for forecast adjustments.
 */
export async function fetchBLS(
  input: BLSFetchInput,
  opts: FetcherOpts = {}
): Promise<ExternalSignal[]> {
  const liveConfig = resolveLiveConfig("bls", opts);

  const currentYear = new Date(input.weekEnd).getFullYear();
  const startYear = currentYear - 3; // Get 3 years of data for trend analysis

  // Build list of series to fetch
  const seriesToFetch: Array<{ id: string; label: string; metric: string }> = [
    {
      id: BLS_SERIES.UNEMPLOYMENT_NATIONAL,
      label: "Unemployment Rate (National)",
      metric: "unemployment",
    },
    {
      id: BLS_SERIES.CPI_ALL_ITEMS,
      label: "Consumer Price Index",
      metric: "cpi",
    },
  ];

  // Add state-level unemployment if geo is specified
  if (input.geo && input.geo.startsWith("US-")) {
    const stateCode = input.geo.replace("US-", "");
    const stateSeriesId = getStateUnemploymentSeriesId(stateCode);
    if (stateSeriesId) {
      seriesToFetch.push({
        id: stateSeriesId,
        label: `Unemployment Rate (${stateCode})`,
        metric: "unemployment_state",
      });
    }
  }

  const buildSignals = (
    seriesMap: Map<string, SeriesPoint[]>
  ): ExternalSignal[] => {
    const signals: ExternalSignal[] = [];

    for (const series of seriesToFetch) {
      const points = seriesMap.get(series.id);
      if (!points || points.length === 0) continue;

      const normalized = normalizeIndex(points, 12); // 12 months window

      signals.push({
        source: "bls",
        metric: series.metric as ExternalSignal["metric"],
        label: series.label,
        value: normalized.value01,
        changeWk: normalized.wow, // Actually month-over-month for BLS
        changeYr: normalized.yoy,
        raw: {
          seriesId: series.id,
          latestValue: points[points.length - 1]?.value,
          latestDate: points[points.length - 1]?.ts,
        },
        ts: input.weekEnd,
        reliability: "high", // BLS is a primary government source
      });
    }

    return signals;
  };

  // Try live fetch if configured
  if (liveConfig.enabled && liveConfig.fetchImpl) {
    try {
      const seriesMap = await fetchDirectBLS(
        liveConfig.apiKey,
        seriesToFetch.map(s => s.id),
        startYear,
        currentYear,
        liveConfig.fetchImpl
      );

      if (seriesMap.size > 0) {
        return buildSignals(seriesMap);
      }

      throw new Error("No BLS data returned");
    } catch (error) {
      reportLiveFallback("bls", "direct-fetch-failed", error);
    }
  } else if (liveConfig.requested) {
    // BLS can work without an API key (v1 API), but with lower rate limits
    // Try direct fetch even without explicit endpoint configuration
    if (liveConfig.fetchImpl) {
      try {
        const seriesMap = await fetchDirectBLS(
          liveConfig.apiKey,
          seriesToFetch.map(s => s.id),
          startYear,
          currentYear,
          liveConfig.fetchImpl
        );

        if (seriesMap.size > 0) {
          return buildSignals(seriesMap);
        }
      } catch (error) {
        reportLiveFallback("bls", liveConfig.reason ?? "fetch-failed", error);
      }
    } else {
      reportLiveFallback("bls", liveConfig.reason ?? "not-configured");
    }
  }

  // Fallback to mock data
  const mockMap = new Map<string, SeriesPoint[]>();
  for (const series of seriesToFetch) {
    mockMap.set(series.id, await mockBLS(series.id, 36));
  }

  return buildSignals(mockMap);
}

/**
 * Fetch BLS unemployment data for geographic overlays.
 * Returns data formatted for geo map integration.
 */
export async function fetchBLSGeoOverlay(
  states: string[],
  opts: FetcherOpts = {}
): Promise<
  Array<{ geo: string; value: number; date: string; seriesId: string }>
> {
  const liveConfig = resolveLiveConfig("bls", opts);
  const currentYear = new Date().getFullYear();

  const seriesIds = states
    .map(state => ({ state, id: getStateUnemploymentSeriesId(state) }))
    .filter((s): s is { state: string; id: string } => s.id !== null);

  if (seriesIds.length === 0) return [];

  let seriesMap: Map<string, SeriesPoint[]>;

  if (liveConfig.enabled && liveConfig.fetchImpl) {
    try {
      seriesMap = await fetchDirectBLS(
        liveConfig.apiKey,
        seriesIds.map(s => s.id),
        currentYear - 1,
        currentYear,
        liveConfig.fetchImpl
      );
    } catch {
      // Fallback to mock
      seriesMap = new Map();
      for (const s of seriesIds) {
        seriesMap.set(s.id, await mockBLS(s.id, 12));
      }
    }
  } else {
    seriesMap = new Map();
    for (const s of seriesIds) {
      seriesMap.set(s.id, await mockBLS(s.id, 12));
    }
  }

  const results: Array<{
    geo: string;
    value: number;
    date: string;
    seriesId: string;
  }> = [];

  for (const { state, id } of seriesIds) {
    const points = seriesMap.get(id);
    if (!points || points.length === 0) continue;

    const latest = points[points.length - 1];
    results.push({
      geo: state,
      value: latest.value,
      date: latest.ts,
      seriesId: id,
    });
  }

  return results;
}
