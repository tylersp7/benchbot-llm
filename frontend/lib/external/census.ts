/**
 * US Census Bureau Economic Data Adapter
 *
 * STATUS: ACTIVE (Cheap Mode)
 * This adapter is active in cheap mode (free public API).
 * Included in DEFAULT_CHEAP_SOURCES.
 *
 * PURPOSE:
 * Fetches retail sales and economic indicators from Census Bureau
 * to provide industry-specific demand signals for forecasting.
 *
 * METRICS PROVIDED:
 * - retail_sales: Monthly retail sales by NAICS category
 * - ecommerce_sales: Online retail performance
 * - industry_trend: Category-specific economic trends
 *
 * NAICS CATEGORIES SUPPORTED:
 * - Total Retail (44X45)
 * - E-commerce (454)
 * - Motor Vehicles (441)
 * - Electronics (443)
 * - Clothing (448)
 * - And more (see RETAIL_NAICS constant)
 *
 * COST:
 * - FREE: Census API is publicly available
 * - Optional API key for higher rate limits
 *
 * DATA FRESHNESS:
 * - Monthly Retail Trade Survey: Released ~2 weeks after month end
 *
 * USED BY:
 * - buildContextPack.ts (when 'census' in enabledCheapSources())
 *
 * API DOCUMENTATION:
 * - https://www.census.gov/data/developers/data-sets.html
 * - https://api.census.gov/data/timeseries/eits.html
 *
 * @module lib/external/census
 * @status active
 * @mode cheap
 * @cost free
 */

import type { ContextPackInput, ExternalSignal, FetcherOpts, SeriesPoint } from "./types";
import { normalizeIndex } from "./types";
import { resolveLiveConfig, reportLiveFallback } from "./live-config";
import { throttle } from "./ratelimit";

/**
 * Census Bureau Economic Indicators API
 *
 * Primary data sources:
 * - Monthly Retail Trade Survey (MRTS): Retail sales by category
 * - Economic Indicators Time Series: Business inventories, housing starts
 *
 * Docs:
 * - https://www.census.gov/data/developers/data-sets.html
 * - https://api.census.gov/data/timeseries/eits.html
 */

// NAICS codes for retail categories relevant to marketing/advertising
export const RETAIL_NAICS = {
  TOTAL_RETAIL: "44X45",           // Total retail trade and food services
  ECOMMERCE: "454",                // Nonstore retailers (mostly e-commerce)
  MOTOR_VEHICLES: "441",           // Motor vehicle and parts dealers
  FURNITURE: "442",                // Furniture and home furnishings
  ELECTRONICS: "443",              // Electronics and appliance stores
  BUILDING_MATERIALS: "444",       // Building material and garden equipment
  FOOD_BEVERAGE: "445",            // Food and beverage stores
  HEALTH_PERSONAL: "446",          // Health and personal care stores
  GASOLINE: "447",                 // Gasoline stations
  CLOTHING: "448",                 // Clothing and clothing accessories
  SPORTING_GOODS: "451",           // Sporting goods, hobby, book, music
  GENERAL_MERCHANDISE: "452",      // General merchandise stores
  MISC_RETAIL: "453",              // Miscellaneous store retailers
  FOOD_SERVICES: "722",            // Food services and drinking places
} as const;

// Category mapping for industry-specific lookups
export const INDUSTRY_TO_NAICS: Record<string, string[]> = {
  "home_services": [RETAIL_NAICS.BUILDING_MATERIALS, RETAIL_NAICS.FURNITURE],
  "ecommerce": [RETAIL_NAICS.ECOMMERCE, RETAIL_NAICS.TOTAL_RETAIL],
  "automotive": [RETAIL_NAICS.MOTOR_VEHICLES],
  "healthcare": [RETAIL_NAICS.HEALTH_PERSONAL],
  "restaurants": [RETAIL_NAICS.FOOD_SERVICES, RETAIL_NAICS.FOOD_BEVERAGE],
  "retail": [RETAIL_NAICS.TOTAL_RETAIL, RETAIL_NAICS.GENERAL_MERCHANDISE],
  "apparel": [RETAIL_NAICS.CLOTHING],
  "electronics": [RETAIL_NAICS.ELECTRONICS],
};

type CensusDataPoint = {
  time: string;
  cell_value: string;
  NAICS?: string;
  category_code?: string;
  seasonally_adj?: string;
  error_data?: string;
};

type CensusApiResponse = [string[], ...CensusDataPoint[]];

/**
 * MOCK: Simulates Census retail sales data.
 */
async function mockCensus(naicsCode: string, months = 36): Promise<SeriesPoint[]> {
  // Simulate retail sales in millions of dollars
  const baseValue = naicsCode === RETAIL_NAICS.TOTAL_RETAIL ? 500000 :
                    naicsCode === RETAIL_NAICS.ECOMMERCE ? 100000 :
                    50000;

  const seasonality = (month: number): number => {
    // Holiday shopping spike in November/December
    if (month === 11 || month === 12) return 0.15;
    // Summer bump
    if (month >= 6 && month <= 8) return 0.05;
    // Post-holiday dip
    if (month === 1) return -0.1;
    return 0;
  };

  return Array.from({ length: months }, (_, i) => {
    const date = new Date();
    date.setMonth(date.getMonth() - (months - i));
    const month = date.getMonth() + 1;

    const seasonal = seasonality(month);
    const trend = i * 0.002; // Slight upward trend
    const noise = (Math.random() - 0.5) * 0.03;

    return {
      ts: date.toISOString().slice(0, 10),
      value: Math.max(0, baseValue * (1 + seasonal + trend + noise)),
    };
  });
}

/**
 * Parse Census API date format (YYYYMM or YYYYQ#) to ISO date.
 */
function parseCensusDate(timeStr: string): string {
  // Monthly format: YYYYMM (e.g., "202401")
  if (/^\d{6}$/.test(timeStr)) {
    const year = timeStr.slice(0, 4);
    const month = timeStr.slice(4, 6);
    return `${year}-${month}-01`;
  }
  // Quarterly format: YYYYQ# (e.g., "2024Q1")
  if (/^\d{4}Q[1-4]$/.test(timeStr)) {
    const year = timeStr.slice(0, 4);
    const quarter = parseInt(timeStr.slice(5), 10);
    const month = ((quarter - 1) * 3 + 1).toString().padStart(2, "0");
    return `${year}-${month}-01`;
  }
  // Fallback: assume year only
  return `${timeStr}-01-01`;
}

/**
 * Fetch data from Census Economic Indicators Time Series API.
 *
 * API Endpoint: https://api.census.gov/data/timeseries/eits/mrtssales
 *
 * Rate limits:
 * - No key: 500 requests/day
 * - With key: Higher limits
 */
async function fetchDirectCensus(
  apiKey: string | undefined,
  naicsCodes: string[],
  startYear: number,
  endYear: number,
  fetchImpl: (input: RequestInfo, init?: RequestInit) => Promise<Response>
): Promise<Map<string, SeriesPoint[]>> {
  const CENSUS_API_BASE = "https://api.census.gov/data/timeseries/eits/mrtssales";

  const result = new Map<string, SeriesPoint[]>();

  for (const naics of naicsCodes) {
    try {
      await throttle("external:census", 1); // Conservative rate limit

      const params = new URLSearchParams({
        get: "cell_value",
        time: `from ${startYear} to ${endYear}`,
        category_code: "SM", // Sales, Monthly
        NAICS: naics,
        seasonally_adj: "yes",
      });

      if (apiKey) {
        params.set("key", apiKey);
      }

      const url = `${CENSUS_API_BASE}?${params.toString()}`;
      const res = await fetchImpl(url);

      if (!res.ok) {
        console.warn(`Census fetch failed for NAICS ${naics}: ${res.status}`);
        continue;
      }

      const data: CensusApiResponse = await res.json();

      if (!Array.isArray(data) || data.length < 2) {
        continue;
      }

      // First row is headers: ["cell_value", "time", ...]
      const headers = data[0] as string[];
      const valueIdx = headers.indexOf("cell_value");
      const timeIdx = headers.indexOf("time");

      if (valueIdx === -1 || timeIdx === -1) continue;

      const points: SeriesPoint[] = [];

      for (let i = 1; i < data.length; i++) {
        const row = data[i] as unknown as string[];
        const value = parseFloat(row[valueIdx]);
        const time = row[timeIdx];

        if (!isNaN(value) && time) {
          points.push({
            ts: parseCensusDate(time),
            value,
          });
        }
      }

      // Sort by date (oldest first)
      points.sort((a, b) => a.ts.localeCompare(b.ts));
      result.set(naics, points);
    } catch (e) {
      console.warn(`Error fetching Census data for NAICS ${naics}`, e);
    }
  }

  return result;
}

export type CensusFetchInput = Pick<ContextPackInput, 'weekEnd' | 'category'>;

/**
 * Main Census fetcher for the external signals pipeline.
 *
 * Fetches retail sales data and normalizes for forecast adjustments.
 */
export async function fetchCensus(
  input: CensusFetchInput,
  opts: FetcherOpts = {}
): Promise<ExternalSignal[]> {
  const liveConfig = resolveLiveConfig("census", opts);

  const currentYear = new Date(input.weekEnd).getFullYear();
  const startYear = currentYear - 3;

  // Determine which NAICS codes to fetch based on category
  const categoryNaics = input.category
    ? INDUSTRY_TO_NAICS[input.category.toLowerCase()] ?? []
    : [];

  const naicsCodesToFetch = [
    RETAIL_NAICS.TOTAL_RETAIL, // Always include total retail
    RETAIL_NAICS.ECOMMERCE,     // E-commerce is broadly relevant
    ...categoryNaics,
  ];

  // Deduplicate
  const uniqueNaics = Array.from(new Set(naicsCodesToFetch));

  const naicsLabels: Record<string, string> = {
    [RETAIL_NAICS.TOTAL_RETAIL]: "Total Retail Sales",
    [RETAIL_NAICS.ECOMMERCE]: "E-Commerce Sales",
    [RETAIL_NAICS.MOTOR_VEHICLES]: "Motor Vehicle Sales",
    [RETAIL_NAICS.FURNITURE]: "Furniture Sales",
    [RETAIL_NAICS.ELECTRONICS]: "Electronics Sales",
    [RETAIL_NAICS.BUILDING_MATERIALS]: "Building Materials Sales",
    [RETAIL_NAICS.FOOD_BEVERAGE]: "Food & Beverage Sales",
    [RETAIL_NAICS.HEALTH_PERSONAL]: "Health & Personal Care Sales",
    [RETAIL_NAICS.CLOTHING]: "Clothing Sales",
    [RETAIL_NAICS.FOOD_SERVICES]: "Restaurant Sales",
  };

  const buildSignals = (seriesMap: Map<string, SeriesPoint[]>): ExternalSignal[] => {
    const signals: ExternalSignal[] = [];

    for (const naics of uniqueNaics) {
      const points = seriesMap.get(naics);
      if (!points || points.length === 0) continue;

      const normalized = normalizeIndex(points, 12);

      signals.push({
        source: "census",
        metric: "retail_sales" as ExternalSignal["metric"],
        label: naicsLabels[naics] ?? `Retail Sales (${naics})`,
        value: normalized.value01,
        changeWk: normalized.wow,
        changeYr: normalized.yoy,
        raw: {
          naicsCode: naics,
          latestValue: points[points.length - 1]?.value,
          latestDate: points[points.length - 1]?.ts,
          category: input.category,
        },
        ts: input.weekEnd,
        reliability: "high",
      });
    }

    return signals;
  };

  // Try live fetch if configured
  if (liveConfig.enabled && liveConfig.fetchImpl) {
    try {
      const seriesMap = await fetchDirectCensus(
        liveConfig.apiKey,
        uniqueNaics,
        startYear,
        currentYear,
        liveConfig.fetchImpl
      );

      if (seriesMap.size > 0) {
        return buildSignals(seriesMap);
      }

      throw new Error("No Census data returned");
    } catch (error) {
      reportLiveFallback("census", "direct-fetch-failed", error);
    }
  } else if (liveConfig.requested) {
    // Census API works without a key (with lower limits)
    if (liveConfig.fetchImpl) {
      try {
        const seriesMap = await fetchDirectCensus(
          liveConfig.apiKey,
          uniqueNaics,
          startYear,
          currentYear,
          liveConfig.fetchImpl
        );

        if (seriesMap.size > 0) {
          return buildSignals(seriesMap);
        }
      } catch (error) {
        reportLiveFallback("census", liveConfig.reason ?? "fetch-failed", error);
      }
    } else {
      reportLiveFallback("census", liveConfig.reason ?? "not-configured");
    }
  }

  // Fallback to mock data
  const mockMap = new Map<string, SeriesPoint[]>();
  for (const naics of uniqueNaics) {
    mockMap.set(naics, await mockCensus(naics, 36));
  }

  return buildSignals(mockMap);
}

/**
 * Fetch Census retail data for industry benchmarking.
 * Returns simplified data for dashboard display.
 */
export async function fetchCensusIndustryBenchmark(
  industry: string,
  opts: FetcherOpts = {}
): Promise<{
  totalRetail: { value: number; change: number } | null;
  industryRetail: { value: number; change: number; label: string } | null;
}> {
  const signals = await fetchCensus(
    { weekEnd: new Date().toISOString().slice(0, 10), category: industry },
    opts
  );

  const totalSignal = signals.find(s => s.raw?.naicsCode === RETAIL_NAICS.TOTAL_RETAIL);
  const industrySignal = signals.find(s =>
    s.raw?.naicsCode !== RETAIL_NAICS.TOTAL_RETAIL &&
    s.raw?.naicsCode !== RETAIL_NAICS.ECOMMERCE
  );

  return {
    totalRetail: totalSignal?.raw?.latestValue
      ? {
          value: totalSignal.raw.latestValue as number,
          change: (totalSignal.changeYr ?? 0) * 100,
        }
      : null,
    industryRetail: industrySignal?.raw?.latestValue
      ? {
          value: industrySignal.raw.latestValue as number,
          change: (industrySignal.changeYr ?? 0) * 100,
          label: industrySignal.label,
        }
      : null,
  };
}
