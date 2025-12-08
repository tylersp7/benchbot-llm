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
  credentials: Record<string, unknown>
): Promise<UnifiedFact[]> {
  const accessToken = credentials?.access_token as string | undefined;
  const refreshToken = credentials?.refresh_token as string | undefined;
  if (!accessToken && !refreshToken) {
    throw new Error("Missing Google Ads credentials");
  }

  // TODO: Integrate Google Ads API fetch here. For now, return deterministic sample data.
  return stubFetch(orgId, "google_ads");
}

export async function fetchGA4Data(
  orgId: string,
  credentials: Record<string, unknown>
): Promise<UnifiedFact[]> {
  if (!credentials?.access_token && !credentials?.refresh_token) {
    throw new Error("Missing GA4 credentials");
  }
  return stubFetch(orgId, "ga4");
}

export async function fetchMetaAdsData(
  orgId: string,
  credentials: Record<string, unknown>
): Promise<UnifiedFact[]> {
  if (!credentials?.access_token && !credentials?.refresh_token) {
    throw new Error("Missing Meta credentials");
  }
  return stubFetch(orgId, "meta_ads");
}

export async function fetchLinkedInAdsData(
  orgId: string,
  credentials: Record<string, unknown>
): Promise<UnifiedFact[]> {
  if (!credentials?.access_token && !credentials?.refresh_token) {
    throw new Error("Missing LinkedIn credentials");
  }
  return stubFetch(orgId, "linkedin_ads");
}

export async function fetchTikTokAdsData(
  orgId: string,
  credentials: Record<string, unknown>
): Promise<UnifiedFact[]> {
  if (!credentials?.access_token && !credentials?.refresh_token) {
    throw new Error("Missing TikTok credentials");
  }
  return stubFetch(orgId, "tiktok_ads");
}
