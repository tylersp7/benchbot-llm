/**
 * Meta Ad Library API Adapter
 *
 * Fetches competitor ad creatives from Facebook/Instagram Ad Library.
 * Uses the official Meta Ad Library API which requires:
 * - A Facebook App with Ad Library API access
 * - Approved access to the Ad Library API
 *
 * API Docs: https://www.facebook.com/ads/library/api/
 *
 * COST: Free (rate limited to 200 calls/hour per access token)
 *
 * @module lib/external/ad-libraries/meta-ad-library
 */

export interface MetaAdLibraryConfig {
  accessToken: string;
  appId?: string;
}

export interface MetaAdCreative {
  id: string;
  adArchiveId: string;
  pageId: string;
  pageName: string;
  adCreativeBody?: string;
  adCreativeLinkCaption?: string;
  adCreativeLinkDescription?: string;
  adCreativeLinkTitle?: string;
  adDeliveryStartTime: string;
  adDeliveryStopTime?: string;
  currency?: string;
  fundingEntity?: string;
  impressionsLowerBound?: number;
  impressionsUpperBound?: number;
  spendLowerBound?: number;
  spendUpperBound?: number;
  languages?: string[];
  publisherPlatforms?: string[];
  adSnapshotUrl?: string;
  bylines?: string;
}

export interface MetaAdLibrarySearchParams {
  searchTerms?: string;
  searchPageIds?: string[];
  adActiveStatus?: "ALL" | "ACTIVE" | "INACTIVE";
  adDeliveryDateMin?: string;
  adDeliveryDateMax?: string;
  adReachedCountries?: string[];
  adType?:
    | "ALL"
    | "POLITICAL_AND_ISSUE_ADS"
    | "HOUSING_ADS"
    | "EMPLOYMENT_ADS"
    | "CREDIT_ADS";
  bylines?: string;
  publisherPlatforms?: (
    | "facebook"
    | "instagram"
    | "messenger"
    | "audience_network"
  )[];
  mediaType?: "ALL" | "IMAGE" | "VIDEO" | "MEME" | "NONE";
  limit?: number;
}

export interface MetaAdLibraryResponse {
  data: MetaAdCreative[];
  paging?: {
    cursors?: {
      before?: string;
      after?: string;
    };
    next?: string;
    previous?: string;
  };
}

const META_AD_LIBRARY_BASE = "https://graph.facebook.com/v18.0/ads_archive";

/**
 * Search the Meta Ad Library for ads
 *
 * NOTE: Requires approved access to the Ad Library API
 * Apply at: https://www.facebook.com/business/help/2224055127782833
 */
export async function searchMetaAds(
  config: MetaAdLibraryConfig,
  params: MetaAdLibrarySearchParams
): Promise<MetaAdLibraryResponse> {
  const searchParams = new URLSearchParams({
    access_token: config.accessToken,
    ad_reached_countries: JSON.stringify(params.adReachedCountries || ["US"]),
    ad_active_status: params.adActiveStatus || "ACTIVE",
    ad_type: params.adType || "ALL",
    fields: [
      "id",
      "ad_archive_id",
      "page_id",
      "page_name",
      "ad_creative_bodies",
      "ad_creative_link_captions",
      "ad_creative_link_descriptions",
      "ad_creative_link_titles",
      "ad_delivery_start_time",
      "ad_delivery_stop_time",
      "currency",
      "funding_entity",
      "impressions",
      "spend",
      "languages",
      "publisher_platforms",
      "ad_snapshot_url",
      "bylines",
    ].join(","),
    limit: String(params.limit || 25),
  });

  if (params.searchTerms) {
    searchParams.set("search_terms", params.searchTerms);
  }

  if (params.searchPageIds?.length) {
    searchParams.set("search_page_ids", JSON.stringify(params.searchPageIds));
  }

  if (params.adDeliveryDateMin) {
    searchParams.set("ad_delivery_date_min", params.adDeliveryDateMin);
  }

  if (params.adDeliveryDateMax) {
    searchParams.set("ad_delivery_date_max", params.adDeliveryDateMax);
  }

  if (params.publisherPlatforms?.length) {
    searchParams.set(
      "publisher_platforms",
      JSON.stringify(params.publisherPlatforms)
    );
  }

  if (params.mediaType) {
    searchParams.set("media_type", params.mediaType);
  }

  if (params.bylines) {
    searchParams.set("bylines", params.bylines);
  }

  const url = `${META_AD_LIBRARY_BASE}?${searchParams.toString()}`;

  const response = await fetch(url, {
    headers: {
      "User-Agent": "FunnelLift/1.0",
    },
    signal: AbortSignal.timeout(30000),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(
      `Meta Ad Library API error: ${response.status} - ${JSON.stringify(errorData)}`
    );
  }

  const data = await response.json();

  // Transform the response to our normalized format
  return {
    data: (data.data || []).map(transformMetaAd),
    paging: data.paging,
  };
}

/**
 * Get ads for a specific Facebook Page
 */
export async function getPageAds(
  config: MetaAdLibraryConfig,
  pageId: string,
  options?: {
    activeOnly?: boolean;
    limit?: number;
  }
): Promise<MetaAdCreative[]> {
  const result = await searchMetaAds(config, {
    searchPageIds: [pageId],
    adActiveStatus: options?.activeOnly ? "ACTIVE" : "ALL",
    limit: options?.limit || 50,
  });

  return result.data;
}

/**
 * Search ads by competitor brand name
 */
export async function searchCompetitorAds(
  config: MetaAdLibraryConfig,
  brandName: string,
  options?: {
    countries?: string[];
    platforms?: ("facebook" | "instagram")[];
    limit?: number;
  }
): Promise<MetaAdCreative[]> {
  const result = await searchMetaAds(config, {
    searchTerms: brandName,
    adReachedCountries: options?.countries || ["US"],
    publisherPlatforms: options?.platforms,
    adActiveStatus: "ACTIVE",
    limit: options?.limit || 25,
  });

  return result.data;
}

/**
 * Transform Meta API response to our normalized format
 */
function transformMetaAd(ad: Record<string, unknown>): MetaAdCreative {
  // Meta returns arrays for creative bodies/titles, take the first one
  const bodies = ad.ad_creative_bodies as string[] | undefined;
  const linkCaptions = ad.ad_creative_link_captions as string[] | undefined;
  const linkDescriptions = ad.ad_creative_link_descriptions as
    | string[]
    | undefined;
  const linkTitles = ad.ad_creative_link_titles as string[] | undefined;

  // Impressions and spend come as ranges
  const impressions = ad.impressions as
    | { lower_bound?: string; upper_bound?: string }
    | undefined;
  const spend = ad.spend as
    | { lower_bound?: string; upper_bound?: string }
    | undefined;

  return {
    id: String(ad.id || ""),
    adArchiveId: String(ad.ad_archive_id || ""),
    pageId: String(ad.page_id || ""),
    pageName: String(ad.page_name || ""),
    adCreativeBody: bodies?.[0],
    adCreativeLinkCaption: linkCaptions?.[0],
    adCreativeLinkDescription: linkDescriptions?.[0],
    adCreativeLinkTitle: linkTitles?.[0],
    adDeliveryStartTime: String(ad.ad_delivery_start_time || ""),
    adDeliveryStopTime: ad.ad_delivery_stop_time
      ? String(ad.ad_delivery_stop_time)
      : undefined,
    currency: ad.currency ? String(ad.currency) : undefined,
    fundingEntity: ad.funding_entity ? String(ad.funding_entity) : undefined,
    impressionsLowerBound: impressions?.lower_bound
      ? parseInt(impressions.lower_bound, 10)
      : undefined,
    impressionsUpperBound: impressions?.upper_bound
      ? parseInt(impressions.upper_bound, 10)
      : undefined,
    spendLowerBound: spend?.lower_bound
      ? parseInt(spend.lower_bound, 10)
      : undefined,
    spendUpperBound: spend?.upper_bound
      ? parseInt(spend.upper_bound, 10)
      : undefined,
    languages: ad.languages as string[] | undefined,
    publisherPlatforms: ad.publisher_platforms as string[] | undefined,
    adSnapshotUrl: ad.ad_snapshot_url ? String(ad.ad_snapshot_url) : undefined,
    bylines: ad.bylines ? String(ad.bylines) : undefined,
  };
}

/**
 * Check if Meta Ad Library API is configured
 */
export function isMetaAdLibraryConfigured(): boolean {
  return Boolean(process.env.META_AD_LIBRARY_ACCESS_TOKEN);
}

/**
 * Get config from environment
 */
export function getMetaAdLibraryConfig(): MetaAdLibraryConfig | null {
  const accessToken = process.env.META_AD_LIBRARY_ACCESS_TOKEN;
  if (!accessToken) {
    return null;
  }

  return {
    accessToken,
    appId: process.env.META_APP_ID,
  };
}
