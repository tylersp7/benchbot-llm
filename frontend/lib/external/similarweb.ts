// src/external/similarweb.ts  
import type { ContextPackInput, ExternalSignal, FetcherOpts, SeriesPoint } from "./types";
import { normalizeIndex } from "./types";
import { resolveLiveConfig, reportLiveFallback } from "./live-config";
import { throttle } from "./ratelimit";

/** MOCK: Replace with Similarweb Category API (traffic index per category). */  
async function mockSimilarweb(_category: string | undefined): Promise<SeriesPoint[]> {  
  const weeks = 60;  
  const base = 70 + Math.random() * 20;  
  return Array.from({ length: weeks }, (_, i) => ({  
    ts: new Date(Date.now() - (weeks - i) * 7 * 864e5).toISOString().slice(0, 10),  
    value: base + Math.cos(i / 3) * 18 + (Math.random() - 0.5) * 8,  
  }));  
}

export async function fetchSimilarweb(
  input: Pick<ContextPackInput, "category" | "weekEnd">,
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
      await throttle("external:similarweb", requestedQps && requestedQps > 0 ? requestedQps : 3);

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
  } else if (liveConfig.requested) {
    reportLiveFallback("similarweb", liveConfig.reason ?? "not-configured");
  }

  const series = await mockSimilarweb(input.category);
  return buildSignals(series);
}
