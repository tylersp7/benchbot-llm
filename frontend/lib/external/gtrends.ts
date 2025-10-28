// src/external/gtrends.ts  
import type { ContextPackInput, ExternalSignal, FetcherOpts, SeriesPoint } from "./types";
import { normalizeIndex } from "./types";
import { resolveLiveConfig, reportLiveFallback } from "./live-config";
import { throttle } from "./ratelimit";

/** MOCK: Replace with real Google Trends library/API. */  
async function mockTrends(_terms: string[], weeks = 60): Promise<SeriesPoint[]> {  
  const base = 40 + Math.random() * 30;  
  return Array.from({ length: weeks }, (_, i) => ({  
    ts: new Date(Date.now() - (weeks - i) * 7 * 864e5).toISOString().slice(0, 10),  
    value: Math.max(0, base + Math.sin(i / 4) * 25 + (Math.random() - 0.5) * 10),  
  }));  
}

export async function fetchGTrends(
  input: Pick<ContextPackInput, "brandTerms" | "categoryTerms" | "weekEnd" | "geo">,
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

  const buildSignals = (categorySeries: SeriesPoint[], brandSeries: SeriesPoint[]): ExternalSignal[] => {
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
      await throttle("external:gtrends", requestedQps && requestedQps > 0 ? requestedQps : 5);

      const response = await liveConfig.fetchImpl(
        `${liveConfig.endpoint}${liveConfig.endpoint.includes("?") ? "&" : "?"}${params.toString()}`,
        {
          headers: {
            Accept: "application/json",
            ...(liveConfig.apiKey ? { Authorization: `Bearer ${liveConfig.apiKey}` } : {}),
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
    reportLiveFallback("gtrends", liveConfig.reason ?? "not-configured");
  }

  const [catSeries, brandSeries] = await Promise.all([
    mockTrends(input.categoryTerms),
    mockTrends(input.brandTerms),
  ]);

  return buildSignals(catSeries, brandSeries);
}
