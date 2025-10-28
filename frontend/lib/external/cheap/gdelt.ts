import { subWeeks, parseISO, formatISO } from "date-fns";
import type { ExternalSignal, FetcherOpts } from "../types";
import { reportLiveFallback } from "../live-config";

const API_ENDPOINT = "https://api.gdeltproject.org/api/v2/doc/doc";

const stubValue = (term: string, weekEnd: string): number => {
  const seed = Array.from(term + weekEnd).reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 7);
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
      startdatetime: formatISO(startDate, { representation: "complete" }).replace(/[-:]/g, "").slice(0, 12),
      enddatetime: formatISO(endDate, { representation: "complete" }).replace(/[-:]/g, "").slice(0, 12),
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

export async function fetchGdeltSignals(options: GdeltOptions): Promise<ExternalSignal[]> {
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
