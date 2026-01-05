/**
 * Metric Mapping Registry
 *
 * Centralized configuration for provider-specific metric field mappings.
 * Maps raw provider fields to the normalized UnifiedFact schema.
 *
 * @module lib/server/metric-mappings
 */

/**
 * Defines how a provider's raw fields map to normalized metric names.
 * Each entry specifies candidate field names in priority order.
 */
export interface ProviderMetricMapping {
  /** Provider code (e.g., 'google_ads', 'meta_ads') */
  provider: string;

  /** Field candidates for each normalized metric (first match wins) */
  fields: {
    date: string[];
    spend: string[];
    impressions: string[];
    clicks: string[];
    leads: string[];
    conversions: string[];
    revenue: string[];
    // Dimension fields
    accountId: string[];
    campaignId: string[];
    adGroupId: string[];
    geoCode: string[];
    device: string[];
  };

  /** Special transformations needed */
  transforms?: {
    /** Divide spend by this factor (e.g., 1_000_000 for micros) */
    spendDivisor?: number;
    /** Revenue field name when nested in actions array */
    revenueActionType?: string;
    /** Conversion field name when nested in actions array */
    conversionActionType?: string;
  };
}

/**
 * Registry of all provider metric mappings
 */
export const METRIC_MAPPINGS: ProviderMetricMapping[] = [
  // Google Ads
  {
    provider: "google_ads",
    fields: {
      date: ["date", "segments.date", "Day", "day"],
      spend: ["cost_micros", "metrics.cost_micros", "cost", "spend"],
      impressions: ["impressions", "metrics.impressions"],
      clicks: ["clicks", "metrics.clicks"],
      leads: ["leads", "metrics.leads"],
      conversions: ["conversions", "metrics.conversions", "all_conversions"],
      revenue: ["conversion_value", "metrics.conversions_value", "revenue"],
      accountId: ["customer_id", "customer.id", "account_id"],
      campaignId: ["campaign_id", "campaign.id"],
      adGroupId: ["ad_group_id", "ad_group.id"],
      geoCode: [
        "geo_target_constant",
        "geographic_view.country_criterion_id",
        "geo_code",
      ],
      device: ["device", "segments.device"],
    },
    transforms: {
      spendDivisor: 1_000_000,
    },
  },

  // Google Analytics 4
  {
    provider: "ga4",
    fields: {
      date: ["date", "dateRange.startDate", "Day", "day"],
      spend: ["cost", "adCost"],
      impressions: ["impressions", "screenPageViews"],
      clicks: ["clicks", "sessions"],
      leads: ["leads", "eventCount"],
      conversions: ["conversions", "transactions", "purchaseRevenue"],
      revenue: ["revenue", "totalRevenue", "purchaseRevenue"],
      accountId: ["property_id", "propertyId"],
      campaignId: ["campaign_id", "sessionCampaignId"],
      adGroupId: ["adGroup"],
      geoCode: ["country", "city", "region", "geo"],
      device: ["deviceCategory", "device"],
    },
  },

  // Meta/Facebook Ads
  {
    provider: "meta_ads",
    fields: {
      date: ["date_start", "date", "reporting_date", "day"],
      spend: ["spend"],
      impressions: ["impressions"],
      clicks: ["clicks", "link_clicks", "outbound_clicks"],
      leads: ["leads"],
      conversions: ["conversions", "actions"],
      revenue: ["purchase_value", "action_values", "website_purchase_roas"],
      accountId: ["account_id"],
      campaignId: ["campaign_id"],
      adGroupId: ["adset_id"],
      geoCode: ["country", "region"],
      device: ["device_platform", "impression_device"],
    },
    transforms: {
      revenueActionType: "omni_purchase",
      conversionActionType: "purchase",
    },
  },

  // LinkedIn Ads
  {
    provider: "linkedin_ads",
    fields: {
      date: ["dateRange.start.day", "date", "day"],
      spend: ["costInLocalCurrency", "cost", "spend"],
      impressions: ["impressions"],
      clicks: ["clicks"],
      leads: ["leadGenerationFormOpens", "leads"],
      conversions: ["conversions", "externalWebsiteConversions"],
      revenue: ["conversionValueInLocalCurrency", "revenue"],
      accountId: ["account"],
      campaignId: ["campaign"],
      adGroupId: ["creativeId"],
      geoCode: ["country", "region"],
      device: ["device"],
    },
  },

  // TikTok Ads
  {
    provider: "tiktok_ads",
    fields: {
      date: ["stat_time_day", "date", "day"],
      spend: ["spend", "cost"],
      impressions: ["impressions", "show_cnt"],
      clicks: ["clicks", "click_cnt"],
      leads: ["leads"],
      conversions: ["conversions", "convert_cnt", "complete_payment"],
      revenue: ["total_purchase_value", "revenue"],
      accountId: ["advertiser_id"],
      campaignId: ["campaign_id"],
      adGroupId: ["adgroup_id"],
      geoCode: ["country_code", "country"],
      device: ["device", "device_type"],
    },
  },

  // Shopify
  {
    provider: "shopify",
    fields: {
      date: ["created_at", "processed_at", "date"],
      spend: [], // Shopify doesn't track ad spend
      impressions: [],
      clicks: [],
      leads: [],
      conversions: ["line_items_count", "order_count"],
      revenue: ["total_price", "subtotal_price", "current_total_price"],
      accountId: ["shop_id"],
      campaignId: ["source_name", "referring_site"],
      adGroupId: [],
      geoCode: [
        "billing_address.country_code",
        "shipping_address.country_code",
      ],
      device: [],
    },
  },

  // HubSpot
  {
    provider: "hubspot",
    fields: {
      date: ["createdate", "hs_lastmodifieddate", "date"],
      spend: [],
      impressions: [],
      clicks: [],
      leads: ["hs_lifecyclestage_lead_date", "leads"],
      conversions: ["hs_lifecyclestage_customer_date", "deals_count"],
      revenue: ["amount", "deal_value", "hs_deal_amount"],
      accountId: ["portalId"],
      campaignId: ["hs_analytics_source", "utm_campaign"],
      adGroupId: ["utm_content"],
      geoCode: ["country", "state", "city"],
      device: [],
    },
  },

  // Salesforce
  {
    provider: "salesforce",
    fields: {
      date: ["CreatedDate", "CloseDate", "date"],
      spend: [],
      impressions: [],
      clicks: [],
      leads: ["IsConverted", "leads"],
      conversions: ["IsWon", "deals_won"],
      revenue: ["Amount", "ExpectedRevenue"],
      accountId: ["AccountId"],
      campaignId: ["CampaignId", "Campaign.Name"],
      adGroupId: [],
      geoCode: ["BillingCountry", "MailingCountry", "Country"],
      device: [],
    },
  },

  // Mailchimp
  {
    provider: "mailchimp",
    fields: {
      date: ["send_time", "create_time", "date"],
      spend: [],
      impressions: ["emails_sent", "impressions"],
      clicks: ["clicks", "unique_clicks"],
      leads: ["subscriber_clicks"],
      conversions: ["orders"],
      revenue: ["revenue", "order_total"],
      accountId: ["list_id"],
      campaignId: ["campaign_id", "id"],
      adGroupId: [],
      geoCode: [],
      device: [],
    },
  },

  // Stripe
  {
    provider: "stripe",
    fields: {
      date: ["created", "date"],
      spend: [],
      impressions: [],
      clicks: [],
      leads: [],
      conversions: ["successful_charges", "transactions"],
      revenue: ["amount", "amount_received", "net"],
      accountId: ["account"],
      campaignId: ["metadata.campaign", "metadata.utm_campaign"],
      adGroupId: [],
      geoCode: ["billing_details.address.country", "card.country"],
      device: [],
    },
    transforms: {
      spendDivisor: 100, // Stripe uses cents
    },
  },

  // Generic fallback
  {
    provider: "_default",
    fields: {
      date: ["date", "Date", "day", "Day", "created_at", "timestamp"],
      spend: ["spend", "cost", "Spend", "Cost", "ad_spend", "amount_spent"],
      impressions: ["impressions", "Impressions", "imps", "views"],
      clicks: ["clicks", "Clicks", "click_count"],
      leads: ["leads", "Leads", "lead_count"],
      conversions: [
        "conversions",
        "Conversions",
        "sales",
        "transactions",
        "orders",
      ],
      revenue: [
        "revenue",
        "Revenue",
        "total",
        "amount",
        "value",
        "sales_amount",
      ],
      accountId: ["account_id", "accountId", "account"],
      campaignId: ["campaign_id", "campaignId", "campaign", "Campaign"],
      adGroupId: ["ad_group_id", "adGroupId", "ad_group", "adset_id"],
      geoCode: ["geo", "country", "region", "state", "geo_code", "location"],
      device: ["device", "Device", "device_type", "platform"],
    },
  },
];

/**
 * Get metric mapping for a specific provider
 */
export function getProviderMapping(provider: string): ProviderMetricMapping {
  const mapping = METRIC_MAPPINGS.find(m => m.provider === provider);
  if (mapping) return mapping;
  // Fall back to default mapping
  return METRIC_MAPPINGS.find(m => m.provider === "_default")!;
}

/**
 * Extract a field value from a row using candidate field names
 */
export function extractField<T>(
  row: Record<string, unknown>,
  candidates: string[],
  transform?: (value: unknown) => T
): T | null {
  for (const candidate of candidates) {
    // Handle nested field paths like "segments.date"
    const parts = candidate.split(".");
    let value: unknown = row;

    for (const part of parts) {
      if (value === null || value === undefined) break;
      if (typeof value !== "object") break;
      value = (value as Record<string, unknown>)[part];
    }

    if (value !== null && value !== undefined) {
      return transform ? transform(value) : (value as T);
    }
  }
  return null;
}

/**
 * Extract numeric value with optional divisor
 */
export function extractNumeric(
  row: Record<string, unknown>,
  candidates: string[],
  divisor?: number
): number | null {
  const value = extractField<number | string>(row, candidates);
  if (value === null) return null;

  const num = typeof value === "number" ? value : parseFloat(String(value));
  if (!Number.isFinite(num)) return null;

  return divisor ? num / divisor : num;
}

/**
 * Extract date and normalize to ISO format
 */
export function extractDate(
  row: Record<string, unknown>,
  candidates: string[]
): string | null {
  const value = extractField<string | Date>(row, candidates);
  if (value === null) return null;

  // Handle Date objects
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }

  // Handle string dates
  const str = String(value);

  // Already ISO format
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;

  // Parse and convert
  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }

  return null;
}

/**
 * Extract geo code and normalize
 */
export function extractGeoCode(
  row: Record<string, unknown>,
  candidates: string[]
): string | null {
  const value = extractField<string>(row, candidates);
  if (!value) return null;

  // Normalize country codes to uppercase
  const normalized = String(value).trim().toUpperCase();

  // Validate it looks like a geo code (2-letter country, 2-5 char state, 5-digit ZIP, etc.)
  if (/^[A-Z]{2}$/.test(normalized)) return normalized; // Country code
  if (/^[A-Z]{2}-[A-Z0-9]{1,3}$/.test(normalized)) return normalized; // State/region code
  if (/^\d{5}(-\d{4})?$/.test(normalized)) return normalized; // US ZIP
  if (/^[A-Z0-9]{2,10}$/.test(normalized)) return normalized; // Other postal codes

  return value; // Return original if no match
}

/**
 * Extract device type and normalize
 */
export function extractDevice(
  row: Record<string, unknown>,
  candidates: string[]
): string | null {
  const value = extractField<string>(row, candidates);
  if (!value) return null;

  const normalized = String(value).toLowerCase().trim();

  // Normalize to standard device types
  if (normalized.includes("mobile") || normalized.includes("phone"))
    return "mobile";
  if (normalized.includes("tablet") || normalized.includes("ipad"))
    return "tablet";
  if (normalized.includes("desktop") || normalized.includes("computer"))
    return "desktop";
  if (normalized.includes("tv") || normalized.includes("connected"))
    return "connected_tv";

  return normalized;
}
