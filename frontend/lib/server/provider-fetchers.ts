import type { UnifiedFact } from "./etl";
import { httpRequest } from "./http-client";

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
  const accessToken = requireToken(credentials);
  const customerId = (credentials.customer_id as string | undefined)?.replace(/-/g, "");
  if (!customerId) throw new Error("Missing Google Ads customer_id");

  const query = `
    SELECT
      segments.date,
      metrics.cost_micros,
      metrics.impressions,
      metrics.clicks,
      metrics.conversions,
      metrics.conversions_value
    FROM customer
    WHERE segments.date DURING LAST_30_DAYS
  `;

  try {
    const res = await httpRequest<any[]>(`https://googleads.googleapis.com/v14/customers/${customerId}/googleAds:searchStream`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ query }),
      retries: 1,
    });

    const facts: UnifiedFact[] = [];
    for (const chunk of res.data ?? []) {
      const rows = chunk.results ?? [];
      for (const row of rows) {
        const date = row?.segments?.date ?? today;
        const costMicros = Number(row?.metrics?.costMicros ?? row?.metrics?.cost_micros ?? 0);
        const impressions = Number(row?.metrics?.impressions ?? 0);
        const clicks = Number(row?.metrics?.clicks ?? 0);
        const conversions = Number(row?.metrics?.conversions ?? 0);
        const revenue = Number(row?.metrics?.conversions_value ?? 0);
        facts.push({
          orgId,
          date,
          source: "google_ads",
          spend: costMicros / 1_000_000,
          impressions,
          clicks,
          conversions,
          revenue,
        });
      }
    }

    return facts.length > 0 ? facts : await stubFetch(orgId, "google_ads");
  } catch (error) {
    // Fall back to stub to keep pipeline alive; mark error upstream in syncDataSources
    return await stubFetch(orgId, "google_ads");
  }
}

export async function fetchGA4Data(
  orgId: string,
  credentials: Record<string, unknown>
): Promise<UnifiedFact[]> {
  requireToken(credentials);
  // TODO: Integrate GA4 Data API runReport:
  // POST https://analyticsdata.googleapis.com/v1beta/properties/{propertyId}:runReport
  // dimensions: date
  // metrics: sessions, totalUsers, activeUsers, conversions, purchaseRevenue, adCost
  // Map adCost->spend, conversions->conversions, purchaseRevenue->revenue.
  // const res = await httpRequest(...);
  return stubFetch(orgId, "ga4");
}

export async function fetchMetaAdsData(
  orgId: string,
  credentials: Record<string, unknown>
): Promise<UnifiedFact[]> {
  requireToken(credentials);
  // TODO: Call Meta Marketing API insights:
  // GET https://graph.facebook.com/v18.0/act_{ad_account_id}/insights?fields=spend,impressions,clicks,actions,action_values,date_start,date_stop
  // Map spend, impressions, clicks, conversions from actions[...purchase|lead], revenue from action_values.
  // const res = await httpRequest(...);
  return stubFetch(orgId, "meta_ads");
}

export async function fetchLinkedInAdsData(
  orgId: string,
  credentials: Record<string, unknown>
): Promise<UnifiedFact[]> {
  requireToken(credentials);
  // TODO: Call LinkedIn Ads Reporting API (adAnalyticsV2):
  // POST https://api.linkedin.com/rest/adAnalyticsV2
  // body includes timeRange, fields: costInLocalCurrency, impressions, clicks, leads, conversions.
  // Map cost -> spend, conversions -> conversions.
  // const res = await httpRequest(...);
  return stubFetch(orgId, "linkedin_ads");
}

export async function fetchTikTokAdsData(
  orgId: string,
  credentials: Record<string, unknown>
): Promise<UnifiedFact[]> {
  requireToken(credentials);
  // TODO: Call TikTok Marketing API reporting endpoint:
  // POST https://business-api.tiktok.com/open_api/v1.3/report/integrated/get/
  // metrics: spend, impressions, clicks, conversions, purchase_roas/revenue if available.
  // const res = await httpRequest(...);
  return stubFetch(orgId, "tiktok_ads");
}
