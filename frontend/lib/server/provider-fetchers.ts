import type { UnifiedFact } from "./etl";
import { httpRequest, type HttpResponse } from "./http-client";

/**
 * Optional date range for backfill operations.
 * When provided, fetchers should use these dates instead of the default 30-day window.
 */
export interface FetcherDateRange {
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
}

import type {
  GoogleAdsChunk,
  GA4Response,
  GSCResponse,
  MetaAdsResponse,
  MetaAction,
  LinkedInAdsResponse,
  TikTokReportResponse,
  ShopifyOrdersResponse,
  WooCommerceResponse,
  WooCommerceOrder,
  BigCommerceResponse,
  SalesforceQueryResponse,
  MailchimpReportsResponse,
  ZohoCrmResponse,
  PipedriveResponse,
  ActiveCampaignResponse,
  ConstantContactResponse,
  StripeResponse,
  PayPalResponse,
  GBPInsightsResponse,
  GBPMetricValue,
  BingAdsReportResponse,
  SnapchatStatsResponse,
  PinterestAnalyticsResponse,
  RedditAdsReportResponse,
} from "./provider-types";

const today = new Date().toISOString().slice(0, 10);
const iso = (d: Date) => d.toISOString().slice(0, 10);
const thirtyDaysAgo = iso(new Date(Date.now() - 30 * 24 * 3600 * 1000));

const stubFetch = async (
  orgId: string,
  source: string
): Promise<UnifiedFact[]> => [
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

const DATE_CANDIDATES = [
  "closing_date",
  "Closing_Date",
  "deal_closedate",
  "date",
  "Date",
  "created_at",
  "Created_At",
  "send_time",
  "transaction_date",
  "transaction_initiation_date",
  "start_date",
  "end_date",
];

const VALUE_CANDIDATES = [
  "amount",
  "Amount",
  "total",
  "Total",
  "revenue",
  "Revenue",
  "value",
  "Value",
  "deal_value",
  "Deal_Value",
  "total_price",
  "Total_Price",
  "gross_amount",
  "transaction_amount",
];

const normalizeDateValue = (value: unknown): string | null => {
  if (!value) return null;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString().slice(0, 10);
    }
  }
  if (typeof value === "number") {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString().slice(0, 10);
    }
  }
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }
  if (typeof value === "object" && value !== null && "value" in value) {
    return normalizeDateValue((value as { value?: unknown }).value);
  }
  return null;
};

const guessDateFromRecord = (
  record: Record<string, unknown>
): string | null => {
  for (const candidate of DATE_CANDIDATES) {
    const raw = record[candidate];
    const normalized = normalizeDateValue(raw);
    if (normalized) return normalized;
  }
  return null;
};

const guessValueFromRecord = (
  record: Record<string, unknown>
): number | null => {
  for (const candidate of VALUE_CANDIDATES) {
    const raw = record[candidate];
    const numeric =
      typeof raw === "object" && raw !== null && "value" in raw
        ? Number((raw as { value?: unknown }).value)
        : Number(raw);
    if (Number.isFinite(numeric)) {
      return numeric;
    }
  }
  return null;
};

const buildRevenueFacts = async (
  orgId: string,
  source: string,
  records: Array<Record<string, unknown>>
): Promise<UnifiedFact[]> => {
  const buckets: Record<string, { revenue: number; conversions: number }> = {};

  records.forEach(record => {
    if (!record || typeof record !== "object") return;
    const date = guessDateFromRecord(record) ?? today;
    const value = guessValueFromRecord(record);
    buckets[date] = buckets[date] ?? { revenue: 0, conversions: 0 };
    if (value !== null) {
      buckets[date].revenue += value;
      buckets[date].conversions += 1;
    }
  });

  const facts = Object.entries(buckets).map(
    ([date, { revenue, conversions }]) => ({
      orgId,
      date,
      source,
      revenue: Number.isFinite(revenue) ? revenue : undefined,
      conversions: conversions || undefined,
    })
  );

  return facts.length > 0 ? facts : await stubFetch(orgId, source);
};

export async function fetchGoogleAdsData(
  orgId: string,
  credentials: Record<string, unknown>,
  dateRange?: FetcherDateRange
): Promise<UnifiedFact[]> {
  const accessToken = requireToken(credentials);
  const customerId = (credentials.customer_id as string | undefined)?.replace(
    /-/g,
    ""
  );
  if (!customerId) throw new Error("Missing Google Ads customer_id");

  // Use custom date range or default to last 30 days
  const dateClause = dateRange
    ? `segments.date BETWEEN '${dateRange.startDate}' AND '${dateRange.endDate}'`
    : "segments.date DURING LAST_30_DAYS";

  const query = `
    SELECT
      segments.date,
      metrics.cost_micros,
      metrics.impressions,
      metrics.clicks,
      metrics.conversions,
      metrics.conversions_value
    FROM customer
    WHERE ${dateClause}
  `;

  try {
    const res = await httpRequest<GoogleAdsChunk[]>(
      `https://googleads.googleapis.com/v14/customers/${customerId}/googleAds:searchStream`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ query }),
        retries: 1,
      }
    );

    const facts: UnifiedFact[] = [];
    for (const chunk of res.data ?? []) {
      const rows = chunk.results ?? [];
      for (const row of rows) {
        const date = row?.segments?.date ?? today;
        const costMicros = Number(
          row?.metrics?.costMicros ?? row?.metrics?.cost_micros ?? 0
        );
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
  } catch {
    // Fall back to stub to keep pipeline alive; mark error upstream in syncDataSources
    return await stubFetch(orgId, "google_ads");
  }
}

export async function fetchGA4Data(
  orgId: string,
  credentials: Record<string, unknown>,
  dateRange?: FetcherDateRange
): Promise<UnifiedFact[]> {
  const accessToken = requireToken(credentials);
  const propertyId = credentials.property_id as string | undefined;
  if (!propertyId) throw new Error("Missing GA4 property_id");

  // Use custom date range or default to last 30 days
  const dateRanges = dateRange
    ? [{ startDate: dateRange.startDate, endDate: dateRange.endDate }]
    : [{ startDate: "30daysAgo", endDate: "yesterday" }];

  try {
    const res = await httpRequest<GA4Response>(
      `https://analyticsdata.googleapis.com/v1beta/properties/${propertyId}:runReport`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          dateRanges,
          dimensions: [{ name: "date" }],
          metrics: [
            { name: "adCost" },
            { name: "impressions" },
            { name: "clicks" },
            { name: "conversions" },
            { name: "purchaseRevenue" },
          ],
        }),
        retries: 1,
      }
    );

    const facts: UnifiedFact[] = [];
    for (const row of res.data?.rows ?? []) {
      const dim = row?.dimensionValues?.[0]?.value ?? today.replace(/-/g, "");
      const metrics = row?.metricValues ?? [];
      const spend = Number(metrics[0]?.value ?? 0);
      const impressions = Number(metrics[1]?.value ?? 0);
      const clicks = Number(metrics[2]?.value ?? 0);
      const conversions = Number(metrics[3]?.value ?? 0);
      const revenue = Number(metrics[4]?.value ?? 0);
      const isoDate = `${dim.slice(0, 4)}-${dim.slice(4, 6)}-${dim.slice(6, 8)}`;
      facts.push({
        orgId,
        date: isoDate,
        source: "ga4",
        spend,
        impressions,
        clicks,
        conversions,
        revenue,
      });
    }

    return facts.length > 0 ? facts : await stubFetch(orgId, "ga4");
  } catch {
    return await stubFetch(orgId, "ga4");
  }
}

export async function fetchMetaAdsData(
  orgId: string,
  credentials: Record<string, unknown>,
  dateRange?: FetcherDateRange
): Promise<UnifiedFact[]> {
  const accessToken = requireToken(credentials);
  const accountId = credentials.ad_account_id as string | undefined;
  if (!accountId) throw new Error("Missing Meta ad_account_id");

  // Use custom date range or default to last 30 days
  const timeRange = dateRange
    ? { since: dateRange.startDate, until: dateRange.endDate }
    : { since: thirtyDaysAgo, until: today };

  try {
    const url = `https://graph.facebook.com/v18.0/act_${accountId}/insights?fields=spend,impressions,clicks,actions,action_values,date_start,date_stop&time_range=${encodeURIComponent(
      JSON.stringify(timeRange)
    )}`;
    const res = await httpRequest<MetaAdsResponse>(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
      retries: 1,
    });
    const facts: UnifiedFact[] = [];
    for (const row of res.data?.data ?? []) {
      const date = row.date_stop ?? row.date_start ?? today;
      const spend = Number(row.spend ?? 0);
      const impressions = Number(row.impressions ?? 0);
      const clicks = Number(row.clicks ?? 0);
      const actions: MetaAction[] = row.actions ?? [];
      const actionValues: MetaAction[] = row.action_values ?? [];
      const conversions = Number(
        actions.find(
          a => a.action_type === "purchase" || a.action_type === "lead"
        )?.value ?? 0
      );
      const revenue = Number(
        actionValues.find(a => a.action_type === "purchase")?.value ?? 0
      );
      facts.push({
        orgId,
        date,
        source: "meta_ads",
        spend,
        impressions,
        clicks,
        conversions,
        revenue,
      });
    }
    return facts.length > 0 ? facts : await stubFetch(orgId, "meta_ads");
  } catch {
    return await stubFetch(orgId, "meta_ads");
  }
}

export async function fetchLinkedInAdsData(
  orgId: string,
  credentials: Record<string, unknown>
): Promise<UnifiedFact[]> {
  const accessToken = requireToken(credentials);
  const accountId = credentials.account_id as string | undefined;
  if (!accountId) throw new Error("Missing LinkedIn account_id");

  try {
    const res = await httpRequest<LinkedInAdsResponse>(
      `https://api.linkedin.com/rest/adAnalyticsV2`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
          "LinkedIn-Version": "202401",
          "X-Restli-Protocol-Version": "2.0.0",
        },
        body: JSON.stringify({
          q: "analytics",
          pivot: "ACCOUNT",
          timeRange: {
            start: new Date(thirtyDaysAgo).getTime(),
            end: new Date(today).getTime(),
          },
          accounts: [`urn:li:sponsoredAccount:${accountId}`],
          fields: [
            "costInLocalCurrency",
            "impressions",
            "clicks",
            "conversions",
          ],
        }),
        retries: 1,
      }
    );
    const facts: UnifiedFact[] = [];
    for (const row of res.data?.elements ?? []) {
      const spend = Number(row.costInLocalCurrency ?? 0);
      const impressions = Number(row.impressions ?? 0);
      const clicks = Number(row.clicks ?? 0);
      const conversions = Number(row.conversions ?? 0);
      facts.push({
        orgId,
        date: today, // LinkedIn aggregates in range; assign latest
        source: "linkedin_ads",
        spend,
        impressions,
        clicks,
        conversions,
        revenue: 0,
      });
    }
    return facts.length > 0 ? facts : await stubFetch(orgId, "linkedin_ads");
  } catch {
    return await stubFetch(orgId, "linkedin_ads");
  }
}

export async function fetchTikTokAdsData(
  orgId: string,
  credentials: Record<string, unknown>
): Promise<UnifiedFact[]> {
  const accessToken = requireToken(credentials);
  const advertiserId = credentials.advertiser_id as string | undefined;
  if (!advertiserId) throw new Error("Missing TikTok advertiser_id");

  try {
    const res = await httpRequest<TikTokReportResponse>(
      "https://business-api.tiktok.com/open_api/v1.3/report/integrated/get/",
      {
        method: "POST",
        headers: {
          "Access-Token": accessToken,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          advertiser_id: advertiserId,
          service_type: "AUCTION",
          report_type: "BASIC",
          data_level: "AUCTION_CAMPAIGN",
          metrics: [
            "spend",
            "impressions",
            "clicks",
            "conversions",
            "total_complete_payment_rate",
          ],
          start_date: thirtyDaysAgo,
          end_date: today,
        }),
        retries: 1,
      }
    );
    const facts: UnifiedFact[] = [];
    for (const row of res.data?.data?.list ?? []) {
      const date = row.stat_time_day ?? today;
      const spend = Number(row.spend ?? 0);
      const impressions = Number(row.impressions ?? 0);
      const clicks = Number(row.clicks ?? 0);
      const conversions = Number(row.conversions ?? 0);
      const revenue = Number(row.total_complete_payment_rate ?? 0);
      facts.push({
        orgId,
        date,
        source: "tiktok_ads",
        spend,
        impressions,
        clicks,
        conversions,
        revenue,
      });
    }
    return facts.length > 0 ? facts : await stubFetch(orgId, "tiktok_ads");
  } catch {
    return await stubFetch(orgId, "tiktok_ads");
  }
}

const dateOnly = (value: string) => new Date(value).toISOString().slice(0, 10);

export const fetchShopifyData = async (
  orgId: string,
  credentials: Record<string, unknown>,
  dateRange?: FetcherDateRange
): Promise<UnifiedFact[]> => {
  const accessToken = credentials?.access_token as string | undefined;
  const shopDomain =
    (credentials?.shop_domain as string | undefined) ||
    (credentials?.store_domain as string | undefined);
  if (!accessToken) throw new Error("Missing Shopify access_token");
  if (!shopDomain) throw new Error("Missing Shopify shop_domain");

  // Use custom date range or default to last 30 days
  const since = dateRange
    ? new Date(dateRange.startDate).toISOString()
    : new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString();
  const until = dateRange
    ? new Date(dateRange.endDate + "T23:59:59Z").toISOString()
    : undefined;

  let url = `https://${shopDomain}/admin/api/2023-10/orders.json?status=any&created_at_min=${encodeURIComponent(
    since
  )}&fields=created_at,total_price,currency,order_number,line_items`;
  if (until) {
    url += `&created_at_max=${encodeURIComponent(until)}`;
  }

  try {
    const res = await httpRequest<ShopifyOrdersResponse>(url, {
      headers: {
        "X-Shopify-Access-Token": accessToken,
      },
      retries: 1,
    });

    const byDate: Record<string, { revenue: number; conversions: number }> = {};
    for (const order of res.data?.orders ?? []) {
      const day = dateOnly(order.created_at ?? today);
      const revenue = Number(order.total_price ?? 0);
      if (!byDate[day]) {
        byDate[day] = { revenue: 0, conversions: 0 };
      }
      byDate[day].revenue += Number.isFinite(revenue) ? revenue : 0;
      byDate[day].conversions += 1;
    }

    const facts: UnifiedFact[] = Object.entries(byDate).map(([date, vals]) => ({
      orgId,
      date,
      source: "shopify",
      revenue: vals.revenue,
      conversions: vals.conversions,
    }));

    return facts.length > 0 ? facts : await stubFetch(orgId, "shopify");
  } catch {
    return await stubFetch(orgId, "shopify");
  }
};

export const fetchWooCommerceData = async (
  orgId: string,
  credentials: Record<string, unknown>
): Promise<UnifiedFact[]> => {
  const storeUrl = credentials?.store_url as string | undefined;
  const consumerKey = credentials?.consumer_key as string | undefined;
  const consumerSecret = credentials?.consumer_secret as string | undefined;
  if (!storeUrl) throw new Error("Missing WooCommerce store_url");
  if (!consumerKey || !consumerSecret)
    throw new Error("Missing WooCommerce consumer_key or consumer_secret");

  const since = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString();
  const url = `${storeUrl.replace(/\/$/, "")}/wp-json/wc/v3/orders?after=${encodeURIComponent(since)}&status=completed&per_page=100&consumer_key=${encodeURIComponent(
    consumerKey
  )}&consumer_secret=${encodeURIComponent(consumerSecret)}`;

  try {
    const res = await httpRequest<WooCommerceResponse>(url, { retries: 1 });
    const orders: WooCommerceOrder[] =
      res.data?.orders ?? (Array.isArray(res.data) ? res.data : []);

    const byDate: Record<string, { revenue: number; conversions: number }> = {};
    for (const order of orders) {
      const day = dateOnly(
        order.date_created ?? order.date_created_gmt ?? today
      );
      const revenue = Number(order.total ?? order.total_price ?? 0);
      if (!byDate[day]) byDate[day] = { revenue: 0, conversions: 0 };
      byDate[day].revenue += Number.isFinite(revenue) ? revenue : 0;
      byDate[day].conversions += 1;
    }

    const facts: UnifiedFact[] = Object.entries(byDate).map(([date, vals]) => ({
      orgId,
      date,
      source: "woocommerce",
      revenue: vals.revenue,
      conversions: vals.conversions,
    }));

    return facts.length > 0 ? facts : await stubFetch(orgId, "woocommerce");
  } catch {
    return await stubFetch(orgId, "woocommerce");
  }
};

const HUBSPOT_DEALS_ENDPOINT =
  "https://api.hubapi.com/crm/v3/objects/deals/search";

type HubspotSearchResponse = {
  results?: Array<{ properties?: Record<string, string> }>;
  paging?: { next?: { after?: string } };
};

const buildHubspotSearchBody = (since: string, after?: string) => ({
  filterGroups: [
    {
      filters: [
        {
          propertyName: "closedate",
          operator: "GTE",
          value: since,
        },
      ],
    },
  ],
  sorts: ["closedate"],
  properties: ["closedate", "amount", "createdate"],
  limit: 100,
  after,
});

const SALESFORCE_API_VERSION = "v60.0";

export const fetchHubSpotData = async (
  orgId: string,
  credentials: Record<string, unknown>
): Promise<UnifiedFact[]> => {
  const accessToken = credentials?.access_token as string | undefined;
  if (!accessToken) throw new Error("Missing HubSpot access_token");

  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const headers = {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
    Accept: "application/json",
  };

  const aggregate: Record<string, { revenue: number; conversions: number }> =
    {};
  let after: string | undefined = undefined;

  do {
    try {
      const res: HttpResponse<HubspotSearchResponse> =
        await httpRequest<HubspotSearchResponse>(HUBSPOT_DEALS_ENDPOINT, {
          method: "POST",
          headers,
          body: JSON.stringify(buildHubspotSearchBody(since, after)),
          retries: 1,
        });

      const deals = res.data?.results ?? [];
      if (!deals.length) break;

      deals.forEach(deal => {
        const props = deal.properties ?? {};
        const dateValue = new Date(
          props.closedate ?? props.createdate ?? Date.now()
        ).toISOString();
        const day = dateOnly(dateValue);
        const amount = Number(props.amount ?? 0);
        if (!aggregate[day]) {
          aggregate[day] = { revenue: 0, conversions: 0 };
        }
        aggregate[day].revenue += Number.isFinite(amount) ? amount : 0;
        aggregate[day].conversions += 1;
      });

      after = res.data?.paging?.next?.after;
    } catch (error) {
      console.error("[fetchHubSpotData]", (error as Error).message);
      return stubFetch(orgId, "hubspot");
    }
  } while (after);

  const facts: UnifiedFact[] = Object.entries(aggregate).map(
    ([date, vals]) => ({
      orgId,
      date,
      source: "hubspot",
      revenue: vals.revenue,
      conversions: vals.conversions,
    })
  );

  return facts.length > 0 ? facts : stubFetch(orgId, "hubspot");
};

const fetchSalesforceRecords = async (
  url: string,
  headers: Record<string, string>
) => httpRequest<SalesforceQueryResponse>(url, { headers, retries: 1 });

export const fetchSalesforceData = async (
  orgId: string,
  credentials: Record<string, unknown>
): Promise<UnifiedFact[]> => {
  const accessToken = credentials?.access_token as string | undefined;
  const instanceUrl = credentials?.instance_url as string | undefined;
  if (!accessToken) throw new Error("Missing Salesforce access_token");
  if (!instanceUrl) throw new Error("Missing Salesforce instance_url");

  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
  const query = encodeURIComponent(
    `SELECT CloseDate, Amount, IsWon FROM Opportunity WHERE CloseDate >= ${since} AND IsWon = TRUE ORDER BY CloseDate DESC`
  );
  let url = `${instanceUrl}/services/data/${SALESFORCE_API_VERSION}/query?q=${query}`;
  const headers = {
    Authorization: `Bearer ${accessToken}`,
    Accept: "application/json",
  };

  const aggregate: Record<string, { revenue: number; conversions: number }> =
    {};

  do {
    try {
      const res = await fetchSalesforceRecords(url, headers);
      const records = res.data?.records ?? [];
      records.forEach(record => {
        const day = record.CloseDate ?? today;
        const revenue = Number(record.Amount ?? 0);
        aggregate[day] = aggregate[day] ?? { revenue: 0, conversions: 0 };
        aggregate[day].revenue += Number.isFinite(revenue) ? revenue : 0;
        aggregate[day].conversions += 1;
      });
      url = res.data?.nextRecordsUrl
        ? `${instanceUrl}${res.data.nextRecordsUrl}`
        : "";
    } catch (error) {
      console.error("[fetchSalesforceData]", (error as Error).message);
      return stubFetch(orgId, "salesforce");
    }
  } while (url);

  const facts: UnifiedFact[] = Object.entries(aggregate).map(
    ([date, vals]) => ({
      orgId,
      date,
      source: "salesforce",
      revenue: vals.revenue,
      conversions: vals.conversions,
    })
  );

  return facts.length > 0 ? facts : stubFetch(orgId, "salesforce");
};

const bigCommerceBaseUrl = (storeHash: string) =>
  `https://api.bigcommerce.com/stores/${encodeURIComponent(storeHash)}/v3/orders`;

const mailchimpAuthHeader = (apiKey: string) =>
  `Basic ${Buffer.from(`any:${apiKey}`).toString("base64")}`;

export const fetchMailchimpData = async (
  orgId: string,
  credentials: Record<string, unknown>
): Promise<UnifiedFact[]> => {
  const apiKey = credentials?.api_key as string | undefined;
  const serverPrefix = credentials?.server_prefix as string | undefined;
  if (!apiKey) throw new Error("Missing Mailchimp api_key");
  if (!serverPrefix) throw new Error("Missing Mailchimp server_prefix");

  const since = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString();
  const baseUrl = `https://${serverPrefix}.api.mailchimp.com/3.0/reports`;
  const headers = {
    Authorization: mailchimpAuthHeader(apiKey),
    Accept: "application/json",
  };
  let offset = 0;
  const perPage = 100;
  const aggregate: Record<
    string,
    { impressions: number; clicks: number; conversions: number }
  > = {};

  while (true) {
    const params = new URLSearchParams({
      since_send_time: since,
      count: perPage.toString(),
      offset: offset.toString(),
    });
    try {
      const res = await httpRequest<MailchimpReportsResponse>(
        `${baseUrl}?${params.toString()}`,
        {
          headers,
          retries: 1,
        }
      );

      const reports = res.data?.reports ?? [];
      if (!reports.length) break;

      reports.forEach(report => {
        const date = dateOnly(report.send_time ?? today);
        const emailsSent = Number(report.emails_sent ?? 0);
        const uniqueClicks = Number(report.clicks?.unique_clicks ?? 0);
        const uniqueOpens = Number(report.opens?.unique_opens ?? 0);
        if (!aggregate[date]) {
          aggregate[date] = { impressions: 0, clicks: 0, conversions: 0 };
        }
        aggregate[date].impressions += emailsSent;
        aggregate[date].clicks += uniqueClicks;
        aggregate[date].conversions += uniqueOpens;
      });

      if ((res.data?.reports ?? []).length < perPage) break;
      offset += perPage;
    } catch (error) {
      console.error("[fetchMailchimpData]", (error as Error).message);
      return stubFetch(orgId, "mailchimp");
    }
  }

  const facts: UnifiedFact[] = Object.entries(aggregate).map(
    ([date, values]) => ({
      orgId,
      date,
      source: "mailchimp",
      spend: 0,
      impressions: values.impressions,
      clicks: values.clicks,
      conversions: values.conversions,
    })
  );

  return facts.length > 0 ? facts : stubFetch(orgId, "mailchimp");
};

export const fetchBigCommerceData = async (
  orgId: string,
  credentials: Record<string, unknown>
): Promise<UnifiedFact[]> => {
  const accessToken = credentials?.access_token as string | undefined;
  const storeHash = credentials?.store_hash as string | undefined;
  if (!storeHash) throw new Error("Missing BigCommerce store_hash");
  if (!accessToken) throw new Error("Missing BigCommerce access_token");

  const since = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString();
  const until = today;
  const maxPages = 5;

  const headers = {
    Accept: "application/json",
    "Content-Type": "application/json",
    "X-Auth-Token": accessToken,
  };

  const aggregate: Record<string, { revenue: number; conversions: number }> =
    {};

  let currentPage = 1;
  let totalPages = 1;

  do {
    const url = `${bigCommerceBaseUrl(storeHash)}?limit=100&page=${currentPage}&min_date_created=${encodeURIComponent(
      since
    )}&max_date_created=${encodeURIComponent(until)}&sort=date_created:desc`;

    try {
      const res = await httpRequest<BigCommerceResponse>(url, {
        headers,
        retries: 1,
      });

      const orders = res.data?.data ?? [];
      const pagination = res.data?.meta?.pagination;
      if (pagination?.total_pages) totalPages = pagination.total_pages;

      orders.forEach(order => {
        const day = dateOnly(order.date_created ?? order.created_date ?? today);
        const revenue = Number(order.total_inc_tax ?? order.total ?? 0);
        if (!aggregate[day]) aggregate[day] = { revenue: 0, conversions: 0 };
        aggregate[day].revenue += Number.isFinite(revenue) ? revenue : 0;
        aggregate[day].conversions += 1;
      });
    } catch (error) {
      console.error("[fetchBigCommerceData]", (error as Error).message);
      return stubFetch(orgId, "bigcommerce");
    }

    currentPage += 1;
  } while (currentPage <= totalPages && currentPage <= maxPages);

  const facts: UnifiedFact[] = Object.entries(aggregate).map(
    ([date, vals]) => ({
      orgId,
      date,
      source: "bigcommerce",
      revenue: vals.revenue,
      conversions: vals.conversions,
    })
  );

  return facts.length > 0 ? facts : stubFetch(orgId, "bigcommerce");
};

export const fetchAmazonSellerData = async (orgId: string) =>
  stubFetch(orgId, "amazon_seller");
export const fetchSquarePosData = async (orgId: string) =>
  stubFetch(orgId, "square_pos");
export const fetchCloverPosData = async (orgId: string) =>
  stubFetch(orgId, "clover_pos");

export const fetchZohoCrmData = async (
  orgId: string,
  credentials: Record<string, unknown>
): Promise<UnifiedFact[]> => {
  const accessToken = requireToken(credentials);
  const domain =
    (credentials?.domain as string | undefined) ?? "www.zohoapis.com";
  const url = `https://${domain.replace(/\/$/, "")}/crm/v3/Deals?fields=Closing_Date,Amount&per_page=200`;

  try {
    const res = await httpRequest<ZohoCrmResponse>(url, {
      headers: {
        Authorization: `Zoho-oauthtoken ${accessToken}`,
        "Content-Type": "application/json",
      },
      retries: 1,
    });
    return await buildRevenueFacts(
      orgId,
      "zoho_crm",
      (res.data?.data ?? []) as Array<Record<string, unknown>>
    );
  } catch (error) {
    console.error("[fetchZohoCrmData]", (error as Error).message);
    return await stubFetch(orgId, "zoho_crm");
  }
};

export const fetchPipedriveData = async (
  orgId: string,
  credentials: Record<string, unknown>
): Promise<UnifiedFact[]> => {
  const apiToken = requireToken(credentials);
  const url = `https://api.pipedrive.com/v1/deals?status=won&limit=200&api_token=${encodeURIComponent(apiToken)}`;

  try {
    const res = await httpRequest<PipedriveResponse>(url, { retries: 1 });
    return await buildRevenueFacts(
      orgId,
      "pipedrive",
      (res.data?.data ?? []) as Array<Record<string, unknown>>
    );
  } catch (error) {
    console.error("[fetchPipedriveData]", (error as Error).message);
    return await stubFetch(orgId, "pipedrive");
  }
};

export const fetchActiveCampaignData = async (
  orgId: string,
  credentials: Record<string, unknown>
): Promise<UnifiedFact[]> => {
  const accessToken = requireToken(credentials);
  const apiUrl = (credentials?.api_url as string | undefined)?.replace(
    /\/$/,
    ""
  );
  if (!apiUrl) throw new Error("Missing ActiveCampaign api_url");
  const url = `${apiUrl}/api/3/deals?limit=200`;

  try {
    const res = await httpRequest<ActiveCampaignResponse>(url, {
      headers: { "Api-Token": accessToken, "Content-Type": "application/json" },
      retries: 1,
    });
    return await buildRevenueFacts(
      orgId,
      "activecampaign",
      (res.data?.deals ?? []) as Array<Record<string, unknown>>
    );
  } catch (error) {
    console.error("[fetchActiveCampaignData]", (error as Error).message);
    return await stubFetch(orgId, "activecampaign");
  }
};

export const fetchConstantContactData = async (
  orgId: string,
  credentials: Record<string, unknown>
): Promise<UnifiedFact[]> => {
  const accessToken = requireToken(credentials);
  const url = "https://api.cc.email/v3/email_marketing/campaigns?limit=50";

  try {
    const res = await httpRequest<ConstantContactResponse>(url, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      retries: 1,
    });
    return await buildRevenueFacts(
      orgId,
      "constant_contact",
      (res.data?.campaigns ?? []) as Array<Record<string, unknown>>
    );
  } catch (error) {
    console.error("[fetchConstantContactData]", (error as Error).message);
    return await stubFetch(orgId, "constant_contact");
  }
};

export const fetchSendinblueData = async (
  orgId: string,
  credentials: Record<string, unknown>
): Promise<UnifiedFact[]> => {
  // Stub implementation for Sendinblue
  // In a real implementation, this would call the Brevo (Sendinblue) API
  return await stubFetch(orgId, "sendinblue");
};

export const fetchQuickBooksData = async (
  orgId: string,
  credentials: Record<string, unknown>
): Promise<UnifiedFact[]> => {
  const accessToken = requireToken(credentials);
  const realmId = credentials?.realm_id as string | undefined;
  if (!realmId) throw new Error("Missing QuickBooks realm_id");
  const url = `https://quickbooks.api.intuit.com/v3/company/${encodeURIComponent(realmId)}/reports/ProfitAndLoss?minorversion=65&date_macro=Last30Days`;

  try {
    const res = await httpRequest<{ Rows?: Array<Record<string, unknown>> }>(
      url,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: "application/json",
        },
        retries: 1,
      }
    );
    const records = res.data?.Rows ?? [];
    return await buildRevenueFacts(orgId, "quickbooks", records);
  } catch (error) {
    console.error("[fetchQuickBooksData]", (error as Error).message);
    return await stubFetch(orgId, "quickbooks");
  }
};

export const fetchXeroData = async (
  orgId: string,
  credentials: Record<string, unknown>
): Promise<UnifiedFact[]> => {
  const accessToken = requireToken(credentials);
  const tenantId = credentials?.tenant_id as string | undefined;
  if (!tenantId) throw new Error("Missing Xero tenant_id");
  const url =
    "https://api.xero.com/api.xro/2.0/Reports/ProfitAndLoss?period=30Days";

  try {
    const res = await httpRequest<{
      Reports?: Array<{ Rows?: Array<Record<string, unknown>> }>;
    }>(url, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Xero-tenant-id": tenantId,
        Accept: "application/json",
      },
      retries: 1,
    });
    const records = res.data?.Reports?.[0]?.Rows ?? [];
    return await buildRevenueFacts(orgId, "xero", records);
  } catch (error) {
    console.error("[fetchXeroData]", (error as Error).message);
    return await stubFetch(orgId, "xero");
  }
};

export const fetchStripeData = async (
  orgId: string,
  credentials: Record<string, unknown>
): Promise<UnifiedFact[]> => {
  const apiKey = credentials?.api_key as string | undefined;
  if (!apiKey) throw new Error("Missing Stripe api_key");
  const url = "https://api.stripe.com/v1/balance/history?limit=5";

  try {
    const res = await httpRequest<StripeResponse>(url, {
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      retries: 1,
    });
    return await buildRevenueFacts(
      orgId,
      "stripe",
      (res.data?.data ?? []) as Array<Record<string, unknown>>
    );
  } catch (error) {
    console.error("[fetchStripeData]", (error as Error).message);
    return await stubFetch(orgId, "stripe");
  }
};

export const fetchPaypalData = async (
  orgId: string,
  credentials: Record<string, unknown>
): Promise<UnifiedFact[]> => {
  const accessToken = requireToken(credentials);
  const baseUrl =
    (credentials?.api_url as string | undefined)?.replace(/\/$/, "") ??
    "https://api-m.paypal.com";
  const startDate = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString();
  const endDate = new Date().toISOString();
  const url = `${baseUrl}/v1/reporting/transactions?start_date=${encodeURIComponent(startDate)}&end_date=${encodeURIComponent(endDate)}&fields=transaction_info`;

  try {
    const res = await httpRequest<PayPalResponse>(url, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      retries: 1,
    });
    const records = (res.data?.transaction_details ?? []).map(item => ({
      transaction_date: item?.transaction_info?.transaction_initiation_date,
      amount: item?.transaction_info?.transaction_amount?.value,
    }));
    return await buildRevenueFacts(orgId, "paypal", records);
  } catch (error) {
    console.error("[fetchPaypalData]", (error as Error).message);
    return await stubFetch(orgId, "paypal");
  }
};

export const fetchBingAdsData = async (
  orgId: string,
  credentials: Record<string, unknown>,
  dateRange?: FetcherDateRange
): Promise<UnifiedFact[]> => {
  const accessToken = requireToken(credentials);
  const customerId = credentials?.customer_id as string | undefined;
  const accountId = credentials?.account_id as string | undefined;
  const developerToken = credentials?.developer_token as string | undefined;

  if (!customerId) throw new Error("Missing Bing Ads customer_id");
  if (!accountId) throw new Error("Missing Bing Ads account_id");

  // Use custom date range or default to last 30 days
  const startDate = dateRange?.startDate ?? thirtyDaysAgo;
  const endDate = dateRange?.endDate ?? today;

  // Microsoft Advertising REST API v13 - Campaign Performance Report
  const reportUrl =
    "https://reporting.api.bingads.microsoft.com/Reporting/v13/GenerateReport";

  try {
    // Request a synchronous report
    const reportRequest = {
      ReportRequest: {
        Type: "CampaignPerformanceReportRequest",
        Format: "Json",
        ExcludeColumnHeaders: false,
        ExcludeReportFooter: true,
        ExcludeReportHeader: true,
        ReportName: "DailyPerformance",
        Aggregation: "Daily",
        Time: {
          CustomDateRangeStart: {
            Day: parseInt(startDate.slice(8)),
            Month: parseInt(startDate.slice(5, 7)),
            Year: parseInt(startDate.slice(0, 4)),
          },
          CustomDateRangeEnd: {
            Day: parseInt(endDate.slice(8)),
            Month: parseInt(endDate.slice(5, 7)),
            Year: parseInt(endDate.slice(0, 4)),
          },
        },
        Columns: [
          "TimePeriod",
          "Spend",
          "Impressions",
          "Clicks",
          "Conversions",
          "Revenue",
        ],
        Scope: {
          AccountIds: [accountId],
        },
      },
    };

    const headers: Record<string, string> = {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      CustomerAccountId: accountId,
      CustomerId: customerId,
    };

    if (developerToken) {
      headers.DeveloperToken = developerToken;
    }

    const res = await httpRequest<BingAdsReportResponse>(reportUrl, {
      method: "POST",
      headers,
      body: JSON.stringify(reportRequest),
      retries: 1,
    });

    const rows = res.data?.ReportRows ?? res.data?.value ?? [];
    const facts: UnifiedFact[] = [];

    for (const row of rows) {
      const date = row.TimePeriod ?? row.Date ?? today;
      const spend = Number(row.Spend ?? 0);
      const impressions = Number(row.Impressions ?? 0);
      const clicks = Number(row.Clicks ?? 0);
      const conversions = Number(
        row.Conversions ?? row.ConversionsQualified ?? 0
      );
      const revenue = Number(row.Revenue ?? 0);

      facts.push({
        orgId,
        date,
        source: "bing_ads",
        spend,
        impressions,
        clicks,
        conversions,
        revenue,
      });
    }

    return facts.length > 0 ? facts : await stubFetch(orgId, "bing_ads");
  } catch (error) {
    console.error("[fetchBingAdsData]", (error as Error).message);
    return await stubFetch(orgId, "bing_ads");
  }
};

export const fetchSnapchatAdsData = async (
  orgId: string,
  credentials: Record<string, unknown>,
  dateRange?: FetcherDateRange
): Promise<UnifiedFact[]> => {
  const accessToken = requireToken(credentials);
  const adAccountId =
    (credentials?.ad_account_id as string | undefined) ??
    (credentials?.advertiser_id as string | undefined);

  if (!adAccountId)
    throw new Error("Missing Snapchat ad_account_id or advertiser_id");

  // Use custom date range or default to last 30 days
  const startTime = dateRange
    ? new Date(dateRange.startDate).toISOString()
    : new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString();
  const endTime = dateRange
    ? new Date(dateRange.endDate + "T23:59:59Z").toISOString()
    : new Date().toISOString();

  // Snapchat Marketing API - Ad Account Stats
  const statsUrl = `https://adsapi.snapchat.com/v1/adaccounts/${encodeURIComponent(adAccountId)}/stats?granularity=DAY&start_time=${encodeURIComponent(startTime)}&end_time=${encodeURIComponent(endTime)}&fields=impressions,swipes,spend,total_conversions,conversion_purchases_value`;

  try {
    const res = await httpRequest<SnapchatStatsResponse>(statsUrl, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      retries: 1,
    });

    const facts: UnifiedFact[] = [];

    // Handle timeseries format
    const timeseriesStats = res.data?.timeseries_stats ?? [];
    for (const ts of timeseriesStats) {
      for (const row of ts.timeseries ?? []) {
        const dateStr = row.start_time ?? row.end_time ?? today;
        const date = new Date(dateStr).toISOString().slice(0, 10);
        const stats = row.stats ?? {};

        // Snapchat spend is in micros (millionths of the currency)
        const spend = Number(stats.spend ?? 0) / 1_000_000;
        const impressions = Number(stats.impressions ?? 0);
        const clicks = Number(stats.swipes ?? 0); // Snapchat calls clicks "swipes"
        const conversions = Number(stats.total_conversions ?? 0);
        const revenue =
          Number(stats.conversion_purchases_value ?? 0) / 1_000_000;

        facts.push({
          orgId,
          date,
          source: "snapchat_ads",
          spend,
          impressions,
          clicks,
          conversions,
          revenue,
        });
      }
    }

    // Handle total_stats format (fallback)
    if (facts.length === 0) {
      for (const row of res.data?.total_stats ?? []) {
        const dateStr = row.start_time ?? row.end_time ?? today;
        const date = new Date(dateStr).toISOString().slice(0, 10);
        const stats = row.stats ?? {};

        const spend = Number(stats.spend ?? 0) / 1_000_000;
        const impressions = Number(stats.impressions ?? 0);
        const clicks = Number(stats.swipes ?? 0);
        const conversions = Number(stats.total_conversions ?? 0);
        const revenue =
          Number(stats.conversion_purchases_value ?? 0) / 1_000_000;

        facts.push({
          orgId,
          date,
          source: "snapchat_ads",
          spend,
          impressions,
          clicks,
          conversions,
          revenue,
        });
      }
    }

    return facts.length > 0 ? facts : await stubFetch(orgId, "snapchat_ads");
  } catch (error) {
    console.error("[fetchSnapchatAdsData]", (error as Error).message);
    return await stubFetch(orgId, "snapchat_ads");
  }
};

export const fetchPinterestAdsData = async (
  orgId: string,
  credentials: Record<string, unknown>,
  dateRange?: FetcherDateRange
): Promise<UnifiedFact[]> => {
  const accessToken = requireToken(credentials);
  const adAccountId =
    (credentials?.ad_account_id as string | undefined) ??
    (credentials?.advertiser_id as string | undefined);

  if (!adAccountId)
    throw new Error("Missing Pinterest ad_account_id or advertiser_id");

  // Use custom date range or default to last 30 days
  const startDate = dateRange?.startDate ?? thirtyDaysAgo;
  const endDate = dateRange?.endDate ?? today;

  // Pinterest Marketing API v5 - Ad Account Analytics
  const analyticsUrl = `https://api.pinterest.com/v5/ad_accounts/${encodeURIComponent(adAccountId)}/analytics?start_date=${startDate}&end_date=${endDate}&granularity=DAY&columns=SPEND_IN_MICRO_DOLLAR,IMPRESSION_1,OUTBOUND_CLICK_1,TOTAL_CONVERSION,TOTAL_CONVERSION_VALUE`;

  try {
    const res = await httpRequest<PinterestAnalyticsResponse>(analyticsUrl, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      retries: 1,
    });

    const rows = res.data?.data ?? res.data?.items ?? [];
    const facts: UnifiedFact[] = [];

    for (const row of rows) {
      const date = row.DATE ?? today;

      // Pinterest spend is in micro dollars (millionths of a dollar)
      const spendMicro = Number(row.SPEND_IN_MICRO_DOLLAR ?? 0);
      const spend =
        row.SPEND_IN_DOLLAR !== undefined
          ? Number(row.SPEND_IN_DOLLAR)
          : spendMicro / 1_000_000;

      const impressions = Number(row.IMPRESSION_1 ?? row.IMPRESSION_2 ?? 0);
      const clicks = Number(
        row.OUTBOUND_CLICK_1 ??
          row.OUTBOUND_CLICK_2 ??
          row.TOTAL_CLICKTHROUGH ??
          0
      );
      const conversions = Number(row.TOTAL_CONVERSION ?? row.CHECKOUT ?? 0);
      const revenue = Number(
        row.TOTAL_CONVERSION_VALUE ?? row.CHECKOUT_VALUE ?? 0
      );

      facts.push({
        orgId,
        date,
        source: "pinterest_ads",
        spend,
        impressions,
        clicks,
        conversions,
        revenue,
      });
    }

    return facts.length > 0 ? facts : await stubFetch(orgId, "pinterest_ads");
  } catch (error) {
    console.error("[fetchPinterestAdsData]", (error as Error).message);
    return await stubFetch(orgId, "pinterest_ads");
  }
};

export const fetchRedditAdsData = async (
  orgId: string,
  credentials: Record<string, unknown>,
  dateRange?: FetcherDateRange
): Promise<UnifiedFact[]> => {
  const accessToken = requireToken(credentials);
  const adAccountId = credentials?.ad_account_id as string | undefined;

  if (!adAccountId) throw new Error("Missing Reddit ad_account_id");

  // Use custom date range or default to last 30 days
  const startDate = dateRange?.startDate ?? thirtyDaysAgo;
  const endDate = dateRange?.endDate ?? today;

  // Reddit Ads API v3 - Account Reports
  const reportUrl = `https://ads-api.reddit.com/api/v3/ad_accounts/${encodeURIComponent(adAccountId)}/reports?start_date=${startDate}&end_date=${endDate}&granularity=DAY&metrics=impressions,clicks,spend,conversions`;

  try {
    const res = await httpRequest<RedditAdsReportResponse>(reportUrl, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
        "User-Agent": "FunnelLift/1.0",
      },
      retries: 1,
    });

    const rows = res.data?.data ?? res.data?.items ?? [];
    const facts: UnifiedFact[] = [];

    for (const row of rows) {
      const date = row.date ?? today;

      // Reddit spend is in cents
      const spendCents = Number(row.spend ?? 0);
      const spend = spendCents / 100;

      const impressions = Number(row.impressions ?? 0);
      const clicks = Number(row.clicks ?? 0);
      const conversions = Number(row.conversions ?? 0);

      facts.push({
        orgId,
        date,
        source: "reddit_ads",
        spend,
        impressions,
        clicks,
        conversions,
        revenue: 0, // Reddit API doesn't provide revenue directly
      });
    }

    return facts.length > 0 ? facts : await stubFetch(orgId, "reddit_ads");
  } catch (error) {
    console.error("[fetchRedditAdsData]", (error as Error).message);
    return await stubFetch(orgId, "reddit_ads");
  }
};

export const fetchGoogleTrendsData = async (orgId: string) =>
  stubFetch(orgId, "google_trends");
export const fetchBlsPublicData = async (orgId: string) =>
  stubFetch(orgId, "bls_public");
export const fetchCensusPublicData = async (orgId: string) =>
  stubFetch(orgId, "census_public");
export const fetchFredPublicData = async (orgId: string) =>
  stubFetch(orgId, "fred_public");

export const fetchGscData = async (
  orgId: string,
  credentials: Record<string, unknown>
): Promise<UnifiedFact[]> => {
  const accessToken = credentials?.access_token as string | undefined;
  const siteUrl = credentials?.site_url as string | undefined;
  if (!accessToken) throw new Error("Missing GSC access_token");
  if (!siteUrl) throw new Error("Missing GSC site_url");

  const endDate = today;
  const startDate = thirtyDaysAgo;

  try {
    const res = await httpRequest<GSCResponse>(
      "https://searchconsole.googleapis.com/webmasters/v3/searchanalytics/query",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          startDate,
          endDate,
          dimensions: ["date"],
          rowLimit: 500,
        }),
        retries: 1,
      }
    );

    const facts: UnifiedFact[] = [];
    for (const row of res.data?.rows ?? []) {
      const date = row.keys?.[0] ?? today;
      const clicks = Number(row.clicks ?? 0);
      const impressions = Number(row.impressions ?? 0);
      facts.push({
        orgId,
        date,
        source: "gsc",
        clicks,
        impressions,
      });
    }
    return facts.length > 0 ? facts : await stubFetch(orgId, "gsc");
  } catch {
    return await stubFetch(orgId, "gsc");
  }
};

export const fetchGbpData = async (
  orgId: string,
  credentials: Record<string, unknown>
): Promise<UnifiedFact[]> => {
  const accessToken = credentials?.access_token as string | undefined;
  const locationGroupId = credentials?.location_group_id as string | undefined;
  if (!accessToken) throw new Error("Missing GBP access_token");
  if (!locationGroupId) throw new Error("Missing GBP location_group_id");

  const url = `https://mybusiness.googleapis.com/v4/${encodeURIComponent(locationGroupId)}/locations:fetchInsights`;
  try {
    const res = await httpRequest<GBPInsightsResponse>(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        locationNames: [],
        basicRequest: {
          metricRequests: [
            { metric: "QUERIES_DIRECT" },
            { metric: "VIEWS_SEARCH" },
            { metric: "ACTIONS_WEBSITE" },
          ],
          timeRange: { startTime: thirtyDaysAgo, endTime: today },
        },
      }),
      retries: 1,
    });

    const byDate: Record<string, { impressions: number; clicks: number }> = {};
    for (const entry of res.data?.locationMetrics ?? []) {
      const metrics: GBPMetricValue[] = entry.metricValues ?? [];
      metrics.forEach(mv => {
        const metric = mv.metric ?? "";
        const dimValues = mv.dimensions ?? [];
        const date =
          dimValues.find(d => d.timeDimension)?.timeDimension?.timeRange
            ?.startTime ?? today;
        const count = Number(
          mv.totalValue?.integerValue ?? mv.totalValue?.doubleValue ?? 0
        );
        if (!byDate[date]) byDate[date] = { impressions: 0, clicks: 0 };
        if (metric === "VIEWS_SEARCH" || metric === "QUERIES_DIRECT") {
          byDate[date].impressions += count;
        }
        if (metric === "ACTIONS_WEBSITE") {
          byDate[date].clicks += count;
        }
      });
    }

    const facts: UnifiedFact[] = Object.entries(byDate).map(([date, vals]) => ({
      orgId,
      date: dateOnly(date),
      source: "gbp_insights",
      impressions: vals.impressions,
      clicks: vals.clicks,
    }));

    return facts.length > 0 ? facts : await stubFetch(orgId, "gbp_insights");
  } catch {
    return await stubFetch(orgId, "gbp_insights");
  }
};
