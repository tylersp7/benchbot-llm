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

const requireToken = (credentials: Record<string, unknown>): string => {
  const token = credentials?.access_token as string | undefined;
  if (!token) {
    throw new Error("Missing access_token; complete OAuth flow first");
  }
  return token;
};

export async function fetchGoogleAdsData(
  orgId: string,
  credentials: Record<string, unknown>
): Promise<UnifiedFact[]> {
  requireToken(credentials);
  // TODO: Integrate Google Ads API fetch here using REST search API (fields: cost_micros, clicks, impressions, conversions, revenue) mapped to UnifiedFact.
  return stubFetch(orgId, "google_ads");
}

export async function fetchGA4Data(
  orgId: string,
  credentials: Record<string, unknown>
): Promise<UnifiedFact[]> {
  requireToken(credentials);
  // TODO: Integrate GA4 Data API (runReport) with dimensions date, source, metrics spend/clicks/impressions/conversions.
  return stubFetch(orgId, "ga4");
}

export async function fetchMetaAdsData(
  orgId: string,
  credentials: Record<string, unknown>
): Promise<UnifiedFact[]> {
  requireToken(credentials);
  // TODO: Call Meta Marketing API insights endpoint (level=account/adset, time_range) and map spend, impressions, clicks, actions.
  return stubFetch(orgId, "meta_ads");
}

export async function fetchLinkedInAdsData(
  orgId: string,
  credentials: Record<string, unknown>
): Promise<UnifiedFact[]> {
  requireToken(credentials);
  // TODO: Call LinkedIn Ads Reporting API (adAnalyticsV2) and map spend/impressions/clicks/conversions.
  return stubFetch(orgId, "linkedin_ads");
}

export async function fetchTikTokAdsData(
  orgId: string,
  credentials: Record<string, unknown>
): Promise<UnifiedFact[]> {
  requireToken(credentials);
  // TODO: Call TikTok Marketing API reporting endpoint and map spend/impressions/clicks/conversions/revenue.
  return stubFetch(orgId, "tiktok_ads");
}
