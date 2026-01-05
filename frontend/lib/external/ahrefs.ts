/**
 * Ahrefs External Data Adapter
 *
 * STATUS: ACTIVE (Live Mode Only)
 * This adapter is only active when EXTERNAL_MODE=live.
 * Requires paid Ahrefs API subscription.
 *
 * PURPOSE:
 * Fetches domain authority and backlink metrics from Ahrefs to enrich
 * forecasting with competitive intelligence signals.
 *
 * METRICS PROVIDED:
 * - domain_rating: Ahrefs Domain Rating (0-100 scale)
 * - competition_index: Derived competition intensity metric
 *
 * COST:
 * - Ahrefs API is paid; costs vary by plan
 * - Rate limited to 1 req/s to respect API limits
 *
 * FALLBACK:
 * When API unavailable or in stub/cheap mode, returns mock data
 * for development and testing purposes.
 *
 * USED BY:
 * - buildContextPack.ts (when mode === 'live')
 *
 * API DOCUMENTATION:
 * https://docs.ahrefs.com/api/site-explorer/domain-rating
 *
 * @module lib/external/ahrefs
 * @status active
 * @mode live
 * @see lib/external/mode.ts - Mode configuration
 */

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

/**
 * Direct Ahrefs API integration
 * Uses Ahrefs v3 API for domain rating metrics
 * Docs: https://docs.ahrefs.com/api/site-explorer/domain-rating
 */
async function fetchDirectAhrefs(
  apiKey: string,
  domain: string,
  fetchImpl: (input: RequestInfo, init?: RequestInit) => Promise<Response>
) {
  // Ahrefs v3 API uses Bearer token authentication
  const url = `https://api.ahrefs.com/v3/site-explorer/domain-rating?target=${encodeURIComponent(domain)}&mode=subdomains`;

  try {
    await throttle("external:ahrefs", 1); // Respect rate limits (conservative 1 req/s)
    const res = await fetchImpl(url, {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: "application/json",
      },
    });

    if (!res.ok) {
      throw new Error(`Ahrefs API failed: ${res.status} ${res.statusText}`);
    }

    const data = await res.json();
    // Response format: { domain_rating: 75.2, ahrefs_rank: 12345, ... }
    const domainRating = data.domain_rating ?? data.domainRating;

    // Also try to fetch backlinks/referring domains for competition index
    // For now, estimate competition from DR (higher DR = more competitive niche)
    // A more accurate approach would call the backlinks endpoint separately
    const competitionIndex =
      domainRating !== null
        ? Math.min(1, Math.max(0, (domainRating / 100) * 0.8 + 0.1))
        : null;

    return {
      domainRating: typeof domainRating === "number" ? domainRating : null,
      competitionIndex,
    };
  } catch (error) {
    console.warn("Ahrefs direct fetch error:", error);
    throw error;
  }
}

export async function fetchAhrefs(
  input: Pick<ContextPackInput, "domain" | "weekEnd">,
  opts: FetcherOpts = {}
): Promise<ExternalSignal[]> {
  const liveConfig = resolveLiveConfig("ahrefs", opts);

  const buildSignals = (
    domainRating: number,
    competitionIndex: number
  ): ExternalSignal[] => {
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
      await throttle(
        "external:ahrefs",
        requestedQps && requestedQps > 0 ? requestedQps : 3
      );

      const response = await liveConfig.fetchImpl(
        `${liveConfig.endpoint}${liveConfig.endpoint.includes("?") ? "&" : "?"}${params.toString()}`,
        {
          headers: {
            Accept: "application/json",
            ...(liveConfig.apiKey
              ? { Authorization: `Bearer ${liveConfig.apiKey}` }
              : {}),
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

      const domainRating =
        typeof payload.domainRating === "number" ? payload.domainRating : null;
      const competitionIndex =
        typeof payload.competitionIndex === "number"
          ? payload.competitionIndex
          : null;

      if (domainRating !== null && competitionIndex !== null) {
        return buildSignals(domainRating, competitionIndex);
      }

      throw new Error("Ahrefs response missing expected fields");
    } catch (error) {
      reportLiveFallback("ahrefs", "fetch-failed", error);
    }
  }

  // Case 2: Direct Vendor Integration (API key, no proxy endpoint)
  // Note: Check 'requested' not 'enabled' because live-config returns enabled=false when no endpoint
  else if (
    liveConfig.requested &&
    !liveConfig.endpoint &&
    liveConfig.apiKey &&
    liveConfig.fetchImpl &&
    input.domain
  ) {
    try {
      const directData = await fetchDirectAhrefs(
        liveConfig.apiKey,
        input.domain,
        liveConfig.fetchImpl
      );
      if (directData && directData.domainRating !== null) {
        return buildSignals(
          directData.domainRating,
          directData.competitionIndex ?? 0.5
        );
      }
    } catch (error) {
      reportLiveFallback("ahrefs", "direct-fetch-failed", error);
    }
  }

  // Case 3: Fallback to mock
  else if (liveConfig.requested) {
    reportLiveFallback("ahrefs", liveConfig.reason ?? "not-configured");
  }

  const data = await mockAhrefs(input.domain);
  return buildSignals(data.domainRating, data.competitionIndex);
}
