/**
 * GDELT News Volume External Data Adapter
 *
 * STATUS: ACTIVE (Cheap Mode)
 * This adapter is active in cheap mode (free public API).
 * Included in DEFAULT_CHEAP_SOURCES.
 *
 * PURPOSE:
 * Fetches news article counts from the GDELT Project's Global Knowledge
 * Graph to measure media coverage and public interest in category topics.
 *
 * METRICS PROVIDED:
 * - category_interest: Normalized news volume (0-1 scale)
 *
 * API INTEGRATION:
 * - Uses GDELT DOC 2.0 API (Document API)
 * - Searches English-language news sources
 * - 4-week lookback window from weekEnd
 * - Returns up to 250 articles per query
 *
 * DATA CHARACTERISTICS:
 * - Media attention proxy (not direct consumer intent)
 * - Good for detecting trending topics and events
 * - Can spike during news events, controversies
 * - Best used alongside other signals
 *
 * NORMALIZATION:
 * - Article count normalized to 0-1 scale
 * - Baseline: 50 articles = 1.0 (adjustable)
 * - changeWk/changeYr approximated from current value
 *
 * COST:
 * - FREE: GDELT is publicly available
 * - No authentication required
 *
 * LIMITATIONS:
 * - Only uses primary term (first in categoryTerms)
 * - Approximate WoW/YoY (not computed from actual history)
 * - Falls back to deterministic stub on API errors
 *
 * FALLBACK:
 * - On API error, generates deterministic stub value from term+weekEnd
 * - Ensures consistent mock data for testing
 *
 * USED BY:
 * - buildContextPack.ts (when 'gdelt' in enabledCheapSources())
 *
 * API DOCUMENTATION:
 * - https://blog.gdeltproject.org/gdelt-doc-2-0-api-documentation/
 *
 * @module lib/external/cheap/gdelt
 * @status active
 * @mode cheap
 * @cost free
 */

import { subWeeks, parseISO, formatISO } from "date-fns";
import type { ExternalSignal, FetcherOpts } from "../types";
import { reportLiveFallback } from "../live-config";

const API_ENDPOINT = "https://api.gdeltproject.org/api/v2/doc/doc";

const stubValue = (term: string, weekEnd: string): number => {
  const seed = Array.from(term + weekEnd).reduce(
    (acc, ch) => acc * 31 + ch.charCodeAt(0),
    7
  );
  return (Math.abs(seed) % 1000) / 1000;
};

const fetchArticleCount = async (
  term: string,
  weekEnd: string,
  fetchImpl?: FetcherOpts["fetchImpl"]
): Promise<number> => {
  const fetchFn = fetchImpl ?? fetch;
  try {
    const endDate = parseISO(weekEnd);
    const startDate = subWeeks(endDate, 4);
    const query = new URLSearchParams({
      format: "json",
      maxrecords: "250",
      sort: "DateDesc",
      query: `${term} sourcelang:english`,
      startdatetime: formatISO(startDate, { representation: "complete" })
        .replace(/[-:]/g, "")
        .slice(0, 12),
      enddatetime: formatISO(endDate, { representation: "complete" })
        .replace(/[-:]/g, "")
        .slice(0, 12),
    });
    const url = `${API_ENDPOINT}?${query.toString()}`;
    const response = await fetchFn(url);
    if (!response.ok) {
      throw new Error(`GDELT response ${response.status}`);
    }
    const payload = (await response.json()) as {
      articles?: Array<{ url: string }>;
    };
    const count = payload.articles?.length ?? 0;
    return count;
  } catch (error) {
    reportLiveFallback("gdelt", "fetch-failed", error);
    return stubValue(term, weekEnd) * 50;
  }
};

export interface GdeltOptions extends FetcherOpts {
  categoryTerms: string[];
  weekEnd: string;
}

export async function fetchGdeltSignals(
  options: GdeltOptions
): Promise<ExternalSignal[]> {
  const { categoryTerms, weekEnd, fetchImpl } = options;

  if (categoryTerms.length === 0) {
    return [];
  }

  const [primaryTerm] = categoryTerms;
  if (!primaryTerm) {
    return [];
  }

  const count = await fetchArticleCount(primaryTerm, weekEnd, fetchImpl);

  const normalized = Math.min(1, count / 50);

  return [
    {
      source: "gdelt",
      metric: "category_interest",
      label: "GDELT News Volume",
      value: normalized,
      changeWk: Math.min(1, normalized * 0.1),
      changeYr: Math.min(1, normalized * 0.15),
      raw: { term: primaryTerm, count },
      ts: weekEnd,
      reliability: "medium",
    },
  ];
}
