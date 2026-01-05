/**
 * Wikipedia Pageviews Adapter (Daily Granularity)
 *
 * STATUS: RESERVED FOR FUTURE USE
 * This module is intentionally not used in the current implementation.
 * It is kept for potential future enhancements requiring daily-level data.
 *
 * DIFFERENCE FROM lib/external/wikipedia.ts:
 * - This version: Uses DAILY granularity (56 days of data)
 * - Root version: Uses MONTHLY granularity (12 months of data)
 *
 * WHY IT EXISTS:
 * Daily pageview data provides higher-resolution trend detection for:
 * - Short-term viral events or news spikes
 * - Week-over-week pattern analysis
 * - Real-time brand monitoring use cases
 *
 * The root wikipedia.ts was chosen for production because:
 * - Monthly data is more stable for forecasting
 * - Lower API call volume (fewer data points)
 * - Better alignment with marketing campaign cycles
 *
 * TO ACTIVATE:
 * In buildContextPack.ts, change the import from:
 *   import { fetchWikipediaSignals as _fetchWikipediaSignals } from "./cheap/wikipedia";
 * To:
 *   import { fetchWikipediaSignals } from "./cheap/wikipedia";
 * And update the wantsSource() check to use "wikipedia_daily" as the source key.
 *
 * API DOCUMENTATION:
 * https://wikimedia.org/api/rest_v1/#/Pageviews%20data
 *
 * @module lib/external/cheap/wikipedia
 * @status reserved
 * @see lib/external/wikipedia.ts - Active monthly-granularity version
 */

import { subDays, formatISO, parseISO } from "date-fns";
import type { ExternalSignal, FetcherOpts, SeriesPoint } from "../types";
import { normalizeIndex } from "../types";
import { reportLiveFallback } from "../live-config";

const API_ENDPOINT =
  "https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article";
const DEFAULT_PROJECT = "en.wikipedia";
const MAX_POINTS = 56; // ~8 weeks daily

const encodeTitle = (term: string): string =>
  term
    .trim()
    .replace(/\s+/g, "_")
    .replace(/[^\w\-]/g, "_");

const stubSeries = (term: string, weekEnd: string): SeriesPoint[] => {
  const hash = Array.from(term + weekEnd).reduce(
    (acc, ch) => acc + ch.charCodeAt(0),
    0
  );
  const base = 50 + (hash % 40);
  return Array.from({ length: MAX_POINTS }, (_, index) => {
    const value =
      base +
      Math.sin((index + hash) / 5) * 15 +
      Math.cos((index + hash / 2) / 7) * 8 +
      ((hash + index * 13) % 10);
    const day = subDays(parseISO(weekEnd), MAX_POINTS - index);
    return {
      ts: formatISO(day, { representation: "date" }),
      value,
    };
  });
};

const fetchPageviews = async (
  term: string,
  weekEnd: string,
  fetchImpl?: FetcherOpts["fetchImpl"]
): Promise<SeriesPoint[]> => {
  const fetchFn = fetchImpl ?? fetch;
  try {
    const end = formatISO(parseISO(weekEnd), {
      representation: "date",
    }).replace(/-/g, "");
    const start = formatISO(subDays(parseISO(weekEnd), MAX_POINTS * 2), {
      representation: "date",
    }).replace(/-/g, "");
    const url = `${API_ENDPOINT}/${encodeURIComponent(
      DEFAULT_PROJECT
    )}/all-access/all-agents/${encodeURIComponent(encodeTitle(term))}/daily/${start}/${end}`;
    const response = await fetchFn(url);
    if (!response.ok) {
      throw new Error(`MediaWiki response ${response.status}`);
    }
    const payload = (await response.json()) as {
      items?: Array<{ timestamp: string; views: number }>;
    };
    if (!payload.items || payload.items.length === 0) {
      throw new Error("MediaWiki empty");
    }
    const points = payload.items.slice(-MAX_POINTS).map(item => ({
      ts: `${item.timestamp.slice(0, 4)}-${item.timestamp.slice(4, 6)}-${item.timestamp.slice(6, 8)}`,
      value: item.views,
    }));
    return points;
  } catch (error) {
    reportLiveFallback("wikipedia", "fetch-failed", error);
    return stubSeries(term, weekEnd);
  }
};

export interface WikipediaOptions extends FetcherOpts {
  brandTerms: string[];
  categoryTerms: string[];
  weekEnd: string;
}

const buildSignal = (
  series: SeriesPoint[],
  label: string,
  metric: "brand_interest" | "category_interest",
  terms: string[],
  weekEnd: string
): ExternalSignal | null => {
  if (!series.length) {
    return null;
  }
  const normalized = normalizeIndex(series, 52);
  return {
    source: "wikipedia",
    metric,
    label,
    value: normalized.value01,
    changeWk: normalized.wow,
    changeYr: normalized.yoy,
    raw: { terms, window: normalized.window },
    ts: weekEnd,
    reliability: "medium",
  };
};

export async function fetchWikipediaSignals(
  options: WikipediaOptions
): Promise<ExternalSignal[]> {
  const { brandTerms, categoryTerms, weekEnd, fetchImpl } = options;
  const signals: ExternalSignal[] = [];

  if (categoryTerms.length) {
    const primaryTerm = categoryTerms[0];
    if (!primaryTerm) {
      // Skip if the term is undefined/empty even though array length > 0
    } else {
      const series = await fetchPageviews(primaryTerm, weekEnd, fetchImpl);
      const signal = buildSignal(
        series,
        "Wikipedia Pageviews (category)",
        "category_interest",
        categoryTerms,
        weekEnd
      );
      if (signal) {
        signals.push(signal);
      }
    }
  }

  if (brandTerms.length) {
    const primaryTerm = brandTerms[0];
    if (!primaryTerm) {
      // Skip undefined primary brand term
    } else {
      const series = await fetchPageviews(primaryTerm, weekEnd, fetchImpl);
      const signal = buildSignal(
        series,
        "Wikipedia Pageviews (brand)",
        "brand_interest",
        brandTerms,
        weekEnd
      );
      if (signal) {
        signals.push(signal);
      }
    }
  }

  return signals;
}
