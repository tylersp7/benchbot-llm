import { withPgClient } from "@/lib/server/db";
import type { PoolClient } from "pg";
import {
  fetchGoogleAdsData,
  fetchGA4Data,
  fetchMetaAdsData,
  fetchLinkedInAdsData,
  fetchTikTokAdsData,
  fetchShopifyData,
  fetchWooCommerceData,
  fetchBigCommerceData,
  fetchAmazonSellerData,
  fetchSquarePosData,
  fetchCloverPosData,
  fetchHubSpotData,
  fetchSalesforceData,
  fetchZohoCrmData,
  fetchPipedriveData,
  fetchActiveCampaignData,
  fetchMailchimpData,
  fetchConstantContactData,
  fetchSendinblueData,
  fetchQuickBooksData,
  fetchXeroData,
  fetchStripeData,
  fetchPaypalData,
  fetchBingAdsData,
  fetchSnapchatAdsData,
  fetchPinterestAdsData,
  fetchRedditAdsData,
  fetchGoogleTrendsData,
  fetchBlsPublicData,
  fetchCensusPublicData,
  fetchFredPublicData,
  fetchGscData,
  fetchGbpData,
} from "./provider-fetchers";
import { computeDataQualityIssues, type UnifiedFact } from "./etl";
import { persistRawAndNormalizedMetrics } from "./normalization";
import {
  markDataSourceError,
  updateDataSourceCredentials,
} from "./onboarding-config";
import {
  refreshGoogleToken,
  refreshMetaToken,
  refreshLinkedInToken,
  refreshTikTokToken,
} from "./token-refresh";
import { decryptCredentials } from "./crypto-utils";
import { isObject } from "@/lib/type-guards";
import { syncShopifyProducts } from "./product-sync";

export type SyncResult = {
  source: string;
  inserted: number;
  rawInserted?: number;
  normalizedInserted?: number;
  warnings?: string[];
  error?: string;
};

export type SyncSummary = {
  results: SyncResult[];
  qualityWarnings: string[];
};

const SOURCE_FETCHERS: Record<
  string,
  (
    orgId: string,
    credentials: Record<string, unknown>
  ) => Promise<UnifiedFact[]>
> = {
  google_ads: fetchGoogleAdsData,
  ga4: fetchGA4Data,
  meta_ads: fetchMetaAdsData,
  linkedin_ads: fetchLinkedInAdsData,
  tiktok_ads: fetchTikTokAdsData,
  gsc: fetchGscData,
  gbp_insights: fetchGbpData,
  // Ecommerce / POS
  shopify: fetchShopifyData,
  woocommerce: fetchWooCommerceData,
  bigcommerce: fetchBigCommerceData,
  amazon_seller: fetchAmazonSellerData,
  square_pos: fetchSquarePosData,
  clover_pos: fetchCloverPosData,
  // CRM
  hubspot: fetchHubSpotData,
  salesforce: fetchSalesforceData,
  zoho_crm: fetchZohoCrmData,
  pipedrive: fetchPipedriveData,
  activecampaign: fetchActiveCampaignData,
  // Email
  mailchimp: fetchMailchimpData,
  constant_contact: fetchConstantContactData,
  sendinblue: fetchSendinblueData,
  // Payments / accounting
  quickbooks: fetchQuickBooksData,
  xero: fetchXeroData,
  stripe: fetchStripeData,
  paypal: fetchPaypalData,
  // Public signals
  google_trends: fetchGoogleTrendsData,
  bls_public: fetchBlsPublicData,
  census_public: fetchCensusPublicData,
  fred_public: fetchFredPublicData,
  // Additional ads
  bing_ads: fetchBingAdsData,
  snapchat_ads: fetchSnapchatAdsData,
  pinterest_ads: fetchPinterestAdsData,
  reddit_ads: fetchRedditAdsData,
};

const TOKEN_REFRESHERS: Record<
  string,
  | ((
      orgId: string,
      sourceType: string,
      credentials: Record<string, unknown>
    ) => Promise<Record<string, unknown>>)
  | undefined
> = {
  google_ads: refreshGoogleToken,
  ga4: refreshGoogleToken,
  meta_ads: refreshMetaToken,
  linkedin_ads: refreshLinkedInToken,
  tiktok_ads: refreshTikTokToken,
};

const isExpired = (credentials: Record<string, unknown>): boolean => {
  const expiresAt = credentials?.expires_at as string | undefined;
  if (!expiresAt) return false;
  return new Date(expiresAt).getTime() <= Date.now();
};

const REQUIRED_FIELDS: Record<string, string[]> = {
  google_ads: ["customer_id", "access_token"],
  ga4: ["property_id", "access_token"],
  meta_ads: ["ad_account_id", "access_token"],
  linkedin_ads: ["account_id", "access_token"],
  tiktok_ads: ["advertiser_id", "access_token"],
  shopify: ["shop_domain", "access_token"],
  woocommerce: ["store_url", "consumer_key", "consumer_secret"],
  bigcommerce: ["store_hash", "access_token"],
  hubspot: ["access_token"],
  mailchimp: ["server_prefix", "api_key"],
  salesforce: ["instance_url", "access_token"],
  gsc: ["site_url", "access_token"],
  gbp_insights: ["location_group_id", "access_token"],
  sendinblue: ["api_key"],
  zoho_crm: ["access_token"],
  pipedrive: ["access_token"],
  activecampaign: ["api_url", "access_token"],
  constant_contact: ["access_token"],
  quickbooks: ["realm_id", "access_token"],
  xero: ["tenant_id", "access_token"],
  stripe: ["api_key"],
  paypal: ["access_token"],
  bing_ads: ["customer_id", "access_token"],
  snapchat_ads: ["advertiser_id", "access_token"],
  pinterest_ads: ["advertiser_id", "access_token"],
  reddit_ads: ["ad_account_id", "access_token"],
};

export const getRequiredFields = (sourceType: string): string[] =>
  REQUIRED_FIELDS[sourceType] ?? [];

function ensureRequiredCreds(
  sourceType: string,
  creds: Record<string, unknown>
) {
  const required = getRequiredFields(sourceType);
  if (!required) return;
  const missing = required.filter(key => !creds?.[key]);
  if (missing.length) {
    throw new Error(
      `Missing credentials for ${sourceType}: ${missing.join(", ")}`
    );
  }
}

async function getProviderConnectionId(
  client: PoolClient,
  orgId: string,
  sourceType: string
): Promise<string | null> {
  const result = await client.query<{ id: string }>(
    `SELECT opc.id
       FROM org_provider_connections opc
       JOIN providers p ON p.id = opc.provider_id
      WHERE opc.org_id = $1
        AND p.code = $2
      LIMIT 1`,
    [orgId, sourceType]
  );
  return result.rows[0]?.id ?? null;
}

async function logProviderSync(
  client: PoolClient,
  orgId: string,
  sourceType: string,
  event: "sync_start" | "sync_success" | "sync_error",
  details: Record<string, unknown> = {}
): Promise<void> {
  const connId = await getProviderConnectionId(client, orgId, sourceType);
  if (!connId) return;

  await client.query(
    `INSERT INTO provider_sync_logs (org_provider_connection_id, event_type, details)
     VALUES ($1, $2, $3::jsonb)`,
    [connId, event, JSON.stringify(details)]
  );

  if (event === "sync_success") {
    await client.query(
      `UPDATE org_provider_connections SET last_sync_at = now(), status = 'active', updated_at = now() WHERE id = $1`,
      [connId]
    );
    // Also update data_sources status to keep them in sync
    await client.query(
      `UPDATE data_sources SET status = 'connected', updated_at = now() WHERE org_id = $1 AND source_type = $2`,
      [orgId, sourceType]
    );
  } else if (event === "sync_error") {
    await client.query(
      `UPDATE org_provider_connections SET status = 'error', updated_at = now() WHERE id = $1`,
      [connId]
    );
    // Also update data_sources status to keep them in sync
    await client.query(
      `UPDATE data_sources SET status = 'error', updated_at = now() WHERE org_id = $1 AND source_type = $2`,
      [orgId, sourceType]
    );
  }
}

async function syncAndSave(
  orgId: string,
  source: { source_type: string; metadata_json: Record<string, unknown> },
  qualityWarnings: Set<string>,
  mappingId?: number | null
): Promise<SyncResult | null> {
  const { source_type, metadata_json } = source;
  const fetcher = SOURCE_FETCHERS[source_type];
  if (!fetcher) {
    return null;
  }

  return withPgClient(async client => {
    try {
      const baseCreds: Record<string, unknown> = (metadata_json?.credentials ??
        {}) as Record<string, unknown>;
      let creds: Record<string, unknown> = baseCreds;

      const refreshFn = TOKEN_REFRESHERS[source_type];
      if (refreshFn && isExpired(baseCreds)) {
        const refreshed = await refreshFn(orgId, source_type, baseCreds);
        creds = { ...baseCreds, ...refreshed };
        await updateDataSourceCredentials(client, orgId, source_type, {
          ...(metadata_json ?? {}),
          credentials: creds,
        });
      }

      ensureRequiredCreds(source_type, creds);
      await logProviderSync(client, orgId, source_type, "sync_start", {
        source: source_type,
      });
      const facts = await fetcher(orgId, creds);
      const issues = computeDataQualityIssues(facts);
      const issueReasons = issues.map(issue => issue.reason).filter(Boolean);
      issueReasons.forEach(reason => qualityWarnings.add(reason));

      const { rawInserted, normalizedInserted } =
        await persistRawAndNormalizedMetrics(client, source_type, facts);

      // Sync product-level data for ecommerce sources (async, non-blocking)
      if (source_type === "shopify") {
        syncShopifyProducts(orgId, creds).catch(err => {
          console.warn(
            "[data-source-sync] Product sync failed (non-blocking):",
            err
          );
        });
      }

      await logProviderSync(client, orgId, source_type, "sync_success", {
        source: source_type,
        rawInserted,
        normalizedInserted,
      });

      return {
        source: source_type,
        inserted: normalizedInserted,
        rawInserted,
        normalizedInserted,
        warnings: issueReasons,
      };
    } catch (error) {
      const msg = (error as Error).message;
      await logProviderSync(client, orgId, source_type, "sync_error", {
        source: source_type,
        error: msg,
      });
      await markDataSourceError(orgId, source_type, msg);
      return { source: source_type, inserted: 0, error: msg };
    }
  });
}

export async function syncDataSources(
  orgId: string,
  mappingId?: number | null
): Promise<SyncSummary> {
  const sources = await loadCredentials(orgId);
  const qualityWarnings = new Set<string>();

  const syncPromises = sources.map(source =>
    syncAndSave(orgId, source, qualityWarnings, mappingId)
  );
  const results = (await Promise.all(syncPromises)).filter(
    (r): r is SyncResult => r !== null
  );

  return { results, qualityWarnings: Array.from(qualityWarnings) };
}

async function loadCredentials(orgId: string) {
  return withPgClient(async client => {
    // Include 'connected' and 'error' status - error sources may have been fixed
    // and need a retry. The ensureRequiredCreds check will skip invalid ones.
    // Exclude 'pending' (incomplete setup) and 'disconnected' (user disabled).
    const res = await client.query<{
      source_type: string;
      metadata_json: Record<string, unknown>;
    }>(
      `SELECT source_type, metadata_json FROM data_sources WHERE org_id = $1 AND status IN ('connected', 'error')`,
      [orgId]
    );
    // Decrypt credentials before returning
    return res.rows.map(row => {
      const metadata = row.metadata_json ?? {};
      if (isObject(metadata.credentials)) {
        return {
          ...row,
          metadata_json: {
            ...metadata,
            credentials: decryptCredentials(metadata.credentials),
          },
        };
      }
      return row;
    });
  });
}
