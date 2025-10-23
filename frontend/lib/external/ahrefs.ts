// src/external/ahrefs.ts  
import type { ContextPackInput, ExternalSignal, FetcherOpts } from "./types";
import { scale01 } from "./types";
import { resolveLiveConfig, reportLiveFallback } from "./live-config";
import { throttle } from "./ratelimit";

/** MOCK: Replace with Ahrefs API (DR, traffic, keywords). */  
async function mockAhrefs(domain?: string) {  
  return {  
    domainRating: 20 + Math.random() * 60, // 0..100  
    competitionIndex: 0.4 + Math.random() * 0.4, // 0..1-ish  
    raw: { domain },  
  };  
}

export async function fetchAhrefs(
  input: Pick<ContextPackInput, "domain" | "weekEnd">,
  opts: FetcherOpts = {}
): Promise<ExternalSignal[]> {
  const liveConfig = resolveLiveConfig("ahrefs", opts);

  const buildSignals = (domainRating: number, competitionIndex: number): ExternalSignal[] => {
    const out: ExternalSignal[] = [];

    const dr = scale01(domainRating, 0, 100);
    out.push({
      source: "ahrefs",
      metric: "visibility",
      label: "Domain visibility (Ahrefs DR)",
      value: dr.value01,
      ts: input.weekEnd,
      raw: { domainRating, domain: input.domain },
      reliability: "medium",
    });

    out.push({
      source: "ahrefs",
      metric: "competitiveness",
      label: "Competitive pressure (Ahrefs)",
      value: Math.max(0, Math.min(1, competitionIndex)),
      ts: input.weekEnd,
      raw: { competitionIndex },
      reliability: "medium",
    });

    return out;
  };

  if (liveConfig.enabled && liveConfig.endpoint && liveConfig.fetchImpl) {
    try {
      const params = new URLSearchParams({
        domain: input.domain ?? "",
        weekEnd: input.weekEnd,
      });

      const requestedQps =
        liveConfig.rateLimitQps ??
        opts.rateLimitQps ??
        (opts.rateLimitPerMin ? opts.rateLimitPerMin / 60 : undefined);
      await throttle("external:ahrefs", requestedQps && requestedQps > 0 ? requestedQps : 3);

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
        throw new Error(`Ahrefs fetch failed (${response.status})`);
      }

      const payload = (await response.json()) as {
        domainRating?: unknown;
        competitionIndex?: unknown;
      };

      const domainRating = typeof payload.domainRating === "number" ? payload.domainRating : null;
      const competitionIndex = typeof payload.competitionIndex === "number" ? payload.competitionIndex : null;

      if (domainRating !== null && competitionIndex !== null) {
        return buildSignals(domainRating, competitionIndex);
      }

      throw new Error("Ahrefs response missing expected fields");
    } catch (error) {
      reportLiveFallback("ahrefs", "fetch-failed", error);
    }
  } else if (liveConfig.requested) {
    reportLiveFallback("ahrefs", liveConfig.reason ?? "not-configured");
  }

  const data = await mockAhrefs(input.domain);
  return buildSignals(data.domainRating, data.competitionIndex);
}
