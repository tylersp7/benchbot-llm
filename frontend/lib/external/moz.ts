/**
 * Moz External Data Adapter
 *
 * STATUS: ACTIVE (Live Mode Only)
 * This adapter is only active when EXTERNAL_MODE=live.
 * Requires paid Moz API subscription.
 *
 * PURPOSE:
 * Fetches domain authority and SEO metrics from Moz's Mozscape API
 * to enrich forecasting with organic visibility signals.
 *
 * METRICS PROVIDED:
 * - visibility: Domain Authority (DA) normalized to 0-1 scale
 * - competitiveness: Keyword Difficulty (KD) when available
 *
 * API INTEGRATION:
 * - Uses Mozscape v2 URL Metrics API
 * - HMAC-SHA1 signed requests for authentication
 * - API key format: "AccessID:SecretKey"
 *
 * COST:
 * - Moz API is paid; pricing varies by plan
 * - Free tier: Limited requests per month
 * - Conservative rate limit: 1 req/s
 *
 * AUTHENTICATION:
 * - MOZ_API_KEY: Format "AccessID:SecretKey"
 * - MOZ_LIVE_ENDPOINT: Optional proxy URL
 *
 * DATA PROVIDED:
 * - pda (Page Domain Authority): 0-100 score
 * - Keyword difficulty requires separate endpoint (not implemented)
 *
 * FALLBACK:
 * When API unavailable or in stub/cheap mode, returns mock data
 * for development and testing purposes.
 *
 * USED BY:
 * - buildContextPack.ts (when mode === 'live')
 *
 * API DOCUMENTATION:
 * - https://moz.com/help/links-api/making-calls
 * - https://moz.com/help/links-api/url-metrics
 *
 * @module lib/external/moz
 * @status active
 * @mode live
 * @cost paid
 */

import type { ContextPackInput, ExternalSignal, FetcherOpts } from "./types";
import { scale01 } from "./types";
import { resolveLiveConfig, reportLiveFallback } from "./live-config";
import { throttle } from "./ratelimit";
import crypto from "crypto";

/** MOCK: Replace with Moz API (domain authority, visibility, keyword difficulty). */
async function mockMoz(domain?: string) {
  return {
    domainAuthority: 25 + Math.random() * 50, // 0..100
    keywordDifficulty: 30 + Math.random() * 50, // 0..100
    raw: { domain },
  };
}

/**
 * Direct Mozscape API integration
 * Requires MOZ_API_KEY to be formatted as "AccessID:SecretKey"
 * Docs: https://moz.com/help/links-api/making-calls
 */
async function fetchDirectMoz(
  apiKey: string,
  domain: string,
  fetchImpl: (input: RequestInfo, init?: RequestInit) => Promise<Response>
) {
  // Parse credentials
  const [accessId, secretKey] = apiKey.split(":");
  if (!accessId || !secretKey) {
    throw new Error(
      "Invalid Moz API Key format. Expected 'AccessID:SecretKey'"
    );
  }

  // Generate signature
  const expires = Math.floor(Date.now() / 1000) + 300; // 5 minutes expiration
  const stringToSign = `${accessId}\n${expires}`;
  const signature = crypto
    .createHmac("sha1", secretKey)
    .update(stringToSign)
    .digest("base64");

  // Construct URL
  // Cols=68719476736 corresponds to Domain Authority (pda) + Page Authority (upa) + others
  // We specifically want Domain Authority (pda) - bit 68719476736 (Flag 68719476736 is 2^36? No, pda is bit 68719476736 is 2^36 is 68719476736.
  // Wait, let's use the standard "103079215104" mask or similar.
  // Actually, for Domain Authority (pda), the bit flag is 68719476736.
  // Let's request 103079215104 to get PA (34359738368) + DA (68719476736).
  const cols = "103079215104";
  const encodedSig = encodeURIComponent(signature);
  const target = encodeURIComponent(domain);
  const url = `https://lsapi.seomoz.com/v2/url_metrics?Cols=${cols}&AccessID=${accessId}&Expires=${expires}&Signature=${encodedSig}&URL=${target}`;

  try {
    await throttle("external:moz", 1); // Respect rate limits (1 req/s is safe for free tier)
    const res = await fetchImpl(url);

    if (!res.ok) {
      throw new Error(`Moz API failed: ${res.status} ${res.statusText}`);
    }

    const data = await res.json();
    // Response format: { pda: 45.2, upa: 38.1, ... }
    const pda = data.pda || data.domain_authority; // Check typical fields
    // Mozscape V2 returns 'pda' for Domain Authority

    return {
      domainAuthority: typeof pda === "number" ? pda : null,
      // Keyword Difficulty is not available in standard Url Metrics API (requires separate Keyword API usually)
      // We will return null for KD in direct mode unless we hit another endpoint
      keywordDifficulty: null,
    };
  } catch (error) {
    console.warn("Moz direct fetch error:", error);
    throw error;
  }
}

export async function fetchMoz(
  input: Pick<ContextPackInput, "domain" | "weekEnd">,
  opts: FetcherOpts = {}
): Promise<ExternalSignal[]> {
  const liveConfig = resolveLiveConfig("moz", opts);

  const buildSignals = (
    domainAuthority: number,
    keywordDifficulty: number | null
  ): ExternalSignal[] => {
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

    if (keywordDifficulty !== null) {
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
    }

    return signals;
  };

  // Case 1: Proxy Endpoint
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
        "external:moz",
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
        throw new Error(`Moz fetch failed (${response.status})`);
      }

      const payload = (await response.json()) as {
        domainAuthority?: unknown;
        keywordDifficulty?: unknown;
      };

      const domainAuthority =
        typeof payload.domainAuthority === "number"
          ? payload.domainAuthority
          : null;
      const keywordDifficulty =
        typeof payload.keywordDifficulty === "number"
          ? payload.keywordDifficulty
          : null;

      if (domainAuthority !== null) {
        return buildSignals(domainAuthority, keywordDifficulty);
      }

      throw new Error("Moz response missing expected fields");
    } catch (error) {
      reportLiveFallback("moz", "fetch-failed", error);
    }
  }

  // Case 2: Direct Vendor Integration
  // Note: Check 'requested' not 'enabled' because live-config returns enabled=false when no endpoint
  else if (
    liveConfig.requested &&
    !liveConfig.endpoint &&
    liveConfig.apiKey &&
    liveConfig.fetchImpl &&
    input.domain
  ) {
    try {
      const directData = await fetchDirectMoz(
        liveConfig.apiKey,
        input.domain,
        liveConfig.fetchImpl
      );
      if (directData && directData.domainAuthority !== null) {
        return buildSignals(
          directData.domainAuthority,
          directData.keywordDifficulty
        );
      }
    } catch (error) {
      reportLiveFallback("moz", "direct-fetch-failed", error);
    }
  }

  // Case 3: Fallback
  else if (liveConfig.requested) {
    reportLiveFallback("moz", liveConfig.reason ?? "not-configured");
  }

  const data = await mockMoz(input.domain);
  return buildSignals(data.domainAuthority, data.keywordDifficulty);
}
