// src/external/moz.ts  
import type { ContextPackInput, ExternalSignal, FetcherOpts } from "./types";
import { scale01 } from "./types";
import { resolveLiveConfig, reportLiveFallback } from "./live-config";
import { throttle } from "./ratelimit";

/** MOCK: Replace with Moz API (domain authority, visibility, keyword difficulty). */  
async function mockMoz(domain?: string) {  
  return {  
    domainAuthority: 25 + Math.random() * 50, // 0..100  
    keywordDifficulty: 30 + Math.random() * 50, // 0..100  
    raw: { domain },  
  };  
}

export async function fetchMoz(
  input: Pick<ContextPackInput, "domain" | "weekEnd">,
  opts: FetcherOpts = {}
): Promise<ExternalSignal[]> {
  const liveConfig = resolveLiveConfig("moz", opts);

  const buildSignals = (domainAuthority: number, keywordDifficulty: number): ExternalSignal[] => {
    const signals: ExternalSignal[] = [];

    const da = scale01(domainAuthority, 0, 100);
    signals.push({
      source: "moz",
      metric: "visibility",
      label: "Domain visibility (Moz DA)",
      value: da.value01,
      ts: input.weekEnd,
      raw: { domainAuthority, domain: input.domain },
      reliability: "medium",
    });

    const kd = scale01(keywordDifficulty, 0, 100);
    signals.push({
      source: "moz",
      metric: "competitiveness",
      label: "Keyword difficulty (Moz)",
      value: kd.value01,
      ts: input.weekEnd,
      raw: { keywordDifficulty },
      reliability: "medium",
    });

    return signals;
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
      await throttle("external:moz", requestedQps && requestedQps > 0 ? requestedQps : 3);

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
        throw new Error(`Moz fetch failed (${response.status})`);
      }

      const payload = (await response.json()) as {
        domainAuthority?: unknown;
        keywordDifficulty?: unknown;
      };

      const domainAuthority = typeof payload.domainAuthority === "number" ? payload.domainAuthority : null;
      const keywordDifficulty = typeof payload.keywordDifficulty === "number" ? payload.keywordDifficulty : null;

      if (domainAuthority !== null && keywordDifficulty !== null) {
        return buildSignals(domainAuthority, keywordDifficulty);
      }

      throw new Error("Moz response missing expected fields");
    } catch (error) {
      reportLiveFallback("moz", "fetch-failed", error);
    }
  } else if (liveConfig.requested) {
    reportLiveFallback("moz", liveConfig.reason ?? "not-configured");
  }

  const data = await mockMoz(input.domain);
  return buildSignals(data.domainAuthority, data.keywordDifficulty);
}
