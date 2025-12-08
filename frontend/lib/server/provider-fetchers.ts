import type { UnifiedFact } from "./etl";

const today = new Date().toISOString().slice(0, 10);

const stubFetch = async (orgId: string, source: string): Promise<UnifiedFact[]> => [
  {
    orgId,
    date: today,
    source,
    spend: 100,
    impressions: 10000,
    clicks: 250,
    conversions: 12,
    revenue: 1200,
  },
];

export async function fetchGoogleAdsData(
  orgId: string,
  _credentials: Record<string, unknown>
): Promise<UnifiedFact[]> {
  return stubFetch(orgId, "google_ads");
}

export async function fetchGA4Data(
  orgId: string,
  _credentials: Record<string, unknown>
): Promise<UnifiedFact[]> {
  return stubFetch(orgId, "ga4");
}

export async function fetchMetaAdsData(
  orgId: string,
  _credentials: Record<string, unknown>
): Promise<UnifiedFact[]> {
  return stubFetch(orgId, "meta_ads");
}

export async function fetchLinkedInAdsData(
  orgId: string,
  _credentials: Record<string, unknown>
): Promise<UnifiedFact[]> {
  return stubFetch(orgId, "linkedin_ads");
}

export async function fetchTikTokAdsData(
  orgId: string,
  _credentials: Record<string, unknown>
): Promise<UnifiedFact[]> {
  return stubFetch(orgId, "tiktok_ads");
}
