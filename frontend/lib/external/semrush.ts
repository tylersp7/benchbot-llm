// src/external/semrush.ts  
import type { ContextPackInput, ExternalSignal, FetcherOpts, SeriesPoint } from "./types";
import { normalizeIndex, scale01 } from "./types";
import { resolveLiveConfig, reportLiveFallback } from "./live-config";
import { throttle } from "./ratelimit";

/** MOCK: Replace with real SEMrush REST calls. */  
async function mockSemrush(categoryTerms: string[], weekEnd: string) {  
  // Fake weekly volume index for last 60 weeks  
  const weeks = 60;  
  const base = Math.random() * 50 + 50;  
  const series: SeriesPoint[] = Array.from({ length: weeks }, (_, i) => ({  
    ts: new Date(Date.now() - (weeks - i) * 7 * 864e5).toISOString().slice(0, 10),  
    value: base + Math.sin(i / 3) * 15 + (i * 0.3),  
  }));  
  const competitionIndex = 62 + Math.random() * 25; // 0..100-ish  
  return { categoryVolumeIdx: series, competitionIndex, weekEnd, raw: { terms: categoryTerms } };  
}

export async function fetchSemrush(  
  input: Pick<ContextPackInput, 'categoryTerms' | 'weekEnd'>,  
  opts: FetcherOpts = {}
): Promise<ExternalSignal[]> {  
  // TODO: use opts.apiKey and call real endpoints  
  const liveConfig = resolveLiveConfig("semrush", opts);

  const buildSignals = (series: SeriesPoint[], competitionIndex: number | null | undefined): ExternalSignal[] => {
    const signals: ExternalSignal[] = [];

    if (series.length) {
      const n = normalizeIndex(series, 52);
      signals.push({
        source: "semrush",
        metric: "demand_index",
        label: "Search demand (category)",
        value: n.value01,
        changeWk: n.wow,
        changeYr: n.yoy,
        raw: { window: n.window, terms: input.categoryTerms },
        ts: input.weekEnd,
        reliability: "high",
      });
    }

    if (competitionIndex !== null && competitionIndex !== undefined) {
      const s = scale01(competitionIndex, 0, 100);
      signals.push({
        source: "semrush",
        metric: "competitiveness",
        label: "Competitive pressure",
        value: s.value01,
        ts: input.weekEnd,
        raw: { competitionIndex },
        reliability: "high",
      });
    }

    return signals;
  };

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

  if (liveConfig.enabled && liveConfig.endpoint && liveConfig.fetchImpl) {
    try {
      const params = new URLSearchParams();
      params.set("weekEnd", input.weekEnd);
      if (input.categoryTerms.length) {
        params.set("terms", input.categoryTerms.join(","));
      }

      const requestedQps =
        liveConfig.rateLimitQps ??
        opts.rateLimitQps ??
        (opts.rateLimitPerMin ? opts.rateLimitPerMin / 60 : undefined);
      await throttle("external:semrush", requestedQps && requestedQps > 0 ? requestedQps : 3);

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
        throw new Error(`Semrush fetch failed (${response.status})`);
      }

      const payload = (await response.json()) as {
        categoryVolumeIdx?: unknown;
        series?: unknown;
        competitionIndex?: unknown;
      };

      const primarySeries = coerceSeries(payload.categoryVolumeIdx);
      const series =
        primarySeries.length > 0
          ? primarySeries
          : coerceSeries(payload.series);
      const competitionIndex =
        typeof payload.competitionIndex === "number" ? payload.competitionIndex : null;

      if (series.length > 0 || competitionIndex !== null) {
        return buildSignals(series, competitionIndex);
      }

      throw new Error("Semrush response missing expected fields");
    } catch (error) {
      reportLiveFallback("semrush", "fetch-failed", error);
    }
  } else if (liveConfig.requested) {
    reportLiveFallback("semrush", liveConfig.reason ?? "not-configured");
  }

  const resp = await mockSemrush(input.categoryTerms, input.weekEnd);

  return buildSignals(resp.categoryVolumeIdx ?? [], resp.competitionIndex);
}
