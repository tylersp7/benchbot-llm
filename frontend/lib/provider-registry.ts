/**
 * Provider Registry
 *
 * Central registry of all supported data source providers.
 * Used by IntegrationsModal for display and by API routes for validation.
 *
 * Each provider has:
 * - id: Unique identifier matching OAuth handler path
 * - name: Display name for UI
 * - category: Grouping for accordion UI
 * - icon: Emoji or icon identifier
 * - description: Brief description of what data is imported
 * - oauthPath: Path to OAuth authorize endpoint (relative to /api/connect/)
 * - dataSourceType: Type used in data_sources table
 *
 * @module lib/provider-registry
 */

export type ProviderCategory =
  | "advertising"
  | "analytics"
  | "ecommerce"
  | "crm"
  | "email"
  | "accounting"
  | "payments";

export interface ProviderInfo {
  id: string;
  name: string;
  category: ProviderCategory;
  icon: string;
  description: string;
  oauthPath: string;
  dataSourceType: string;
}

export const PROVIDER_REGISTRY: ProviderInfo[] = [
  // Advertising Platforms
  {
    id: "google_ads",
    name: "Google Ads",
    category: "advertising",
    icon: "🔍",
    description: "Import spend, clicks, conversions, and campaign performance",
    oauthPath: "google-ads",
    dataSourceType: "google_ads",
  },
  {
    id: "meta_ads",
    name: "Meta Ads",
    category: "advertising",
    icon: "📘",
    description: "Import Facebook and Instagram ad performance",
    oauthPath: "meta",
    dataSourceType: "meta_ads",
  },
  {
    id: "linkedin_ads",
    name: "LinkedIn Ads",
    category: "advertising",
    icon: "💼",
    description: "Import LinkedIn campaign metrics and conversions",
    oauthPath: "linkedin",
    dataSourceType: "linkedin_ads",
  },
  {
    id: "tiktok_ads",
    name: "TikTok Ads",
    category: "advertising",
    icon: "🎵",
    description: "Import TikTok ad spend and engagement metrics",
    oauthPath: "tiktok",
    dataSourceType: "tiktok_ads",
  },
  {
    id: "bing_ads",
    name: "Microsoft Ads",
    category: "advertising",
    icon: "🪟",
    description: "Import Bing/Microsoft advertising data",
    oauthPath: "bing",
    dataSourceType: "bing_ads",
  },
  {
    id: "pinterest_ads",
    name: "Pinterest Ads",
    category: "advertising",
    icon: "📌",
    description: "Import Pinterest promoted pins performance",
    oauthPath: "pinterest",
    dataSourceType: "pinterest_ads",
  },
  {
    id: "snapchat_ads",
    name: "Snapchat Ads",
    category: "advertising",
    icon: "👻",
    description: "Import Snapchat ad campaign metrics",
    oauthPath: "snapchat",
    dataSourceType: "snapchat_ads",
  },
  {
    id: "reddit_ads",
    name: "Reddit Ads",
    category: "advertising",
    icon: "🤖",
    description: "Import Reddit advertising performance",
    oauthPath: "reddit",
    dataSourceType: "reddit_ads",
  },
  {
    id: "amazon_ads",
    name: "Amazon Ads",
    category: "advertising",
    icon: "📦",
    description: "Import Amazon sponsored products data",
    oauthPath: "amazon-ads",
    dataSourceType: "amazon_ads",
  },

  // Analytics Platforms
  {
    id: "ga4",
    name: "Google Analytics",
    category: "analytics",
    icon: "📊",
    description: "Import website traffic and user behavior data",
    oauthPath: "google",
    dataSourceType: "ga4",
  },
  {
    id: "gsc",
    name: "Search Console",
    category: "analytics",
    icon: "🔎",
    description: "Import search performance and keyword data",
    oauthPath: "google",
    dataSourceType: "gsc",
  },
  {
    id: "gbp",
    name: "Business Profile",
    category: "analytics",
    icon: "📍",
    description: "Import Google Business Profile insights",
    oauthPath: "google",
    dataSourceType: "gbp_insights",
  },

  // Ecommerce Platforms
  {
    id: "shopify",
    name: "Shopify",
    category: "ecommerce",
    icon: "🛒",
    description: "Import orders, revenue, and product data",
    oauthPath: "shopify",
    dataSourceType: "shopify",
  },
  {
    id: "woocommerce",
    name: "WooCommerce",
    category: "ecommerce",
    icon: "🛍️",
    description: "Import WooCommerce store orders and revenue",
    oauthPath: "shopify", // Uses API key, not OAuth - placeholder
    dataSourceType: "woocommerce",
  },
  {
    id: "bigcommerce",
    name: "BigCommerce",
    category: "ecommerce",
    icon: "🏪",
    description: "Import BigCommerce orders and sales data",
    oauthPath: "bigcommerce",
    dataSourceType: "bigcommerce",
  },

  // CRM Platforms
  {
    id: "hubspot",
    name: "HubSpot",
    category: "crm",
    icon: "🧡",
    description: "Import deals, contacts, and pipeline data",
    oauthPath: "hubspot",
    dataSourceType: "hubspot",
  },
  {
    id: "salesforce",
    name: "Salesforce",
    category: "crm",
    icon: "☁️",
    description: "Import opportunities and sales data",
    oauthPath: "salesforce",
    dataSourceType: "salesforce",
  },
  {
    id: "zoho",
    name: "Zoho CRM",
    category: "crm",
    icon: "🔷",
    description: "Import Zoho deals and contact data",
    oauthPath: "zoho",
    dataSourceType: "zoho_crm",
  },
  {
    id: "pipedrive",
    name: "Pipedrive",
    category: "crm",
    icon: "🎯",
    description: "Import pipeline deals and activities",
    oauthPath: "pipedrive",
    dataSourceType: "pipedrive",
  },
  {
    id: "activecampaign",
    name: "ActiveCampaign",
    category: "crm",
    icon: "⚡",
    description: "Import deals and automation data",
    oauthPath: "activecampaign",
    dataSourceType: "activecampaign",
  },

  // Email Marketing
  {
    id: "mailchimp",
    name: "Mailchimp",
    category: "email",
    icon: "🐵",
    description: "Import email campaign performance",
    oauthPath: "mailchimp",
    dataSourceType: "mailchimp",
  },
  {
    id: "constantcontact",
    name: "Constant Contact",
    category: "email",
    icon: "✉️",
    description: "Import email marketing metrics",
    oauthPath: "constantcontact",
    dataSourceType: "constant_contact",
  },

  // Accounting
  {
    id: "quickbooks",
    name: "QuickBooks",
    category: "accounting",
    icon: "📗",
    description: "Import financial reports and revenue data",
    oauthPath: "quickbooks",
    dataSourceType: "quickbooks",
  },
  {
    id: "xero",
    name: "Xero",
    category: "accounting",
    icon: "💙",
    description: "Import accounting and financial data",
    oauthPath: "xero",
    dataSourceType: "xero",
  },

  // Payments
  {
    id: "stripe",
    name: "Stripe",
    category: "payments",
    icon: "💳",
    description: "Import payment transactions and revenue",
    oauthPath: "stripe",
    dataSourceType: "stripe",
  },
  {
    id: "paypal",
    name: "PayPal",
    category: "payments",
    icon: "🅿️",
    description: "Import PayPal transaction history",
    oauthPath: "paypal",
    dataSourceType: "paypal",
  },
];

// Category display metadata
export const CATEGORY_INFO: Record<
  ProviderCategory,
  { label: string; order: number }
> = {
  advertising: { label: "Advertising", order: 1 },
  analytics: { label: "Analytics", order: 2 },
  ecommerce: { label: "Ecommerce", order: 3 },
  crm: { label: "CRM", order: 4 },
  email: { label: "Email Marketing", order: 5 },
  accounting: { label: "Accounting", order: 6 },
  payments: { label: "Payments", order: 7 },
};

// Helper functions
export function getProviderById(id: string): ProviderInfo | undefined {
  return PROVIDER_REGISTRY.find(p => p.id === id);
}

export function getProviderByDataSourceType(
  type: string
): ProviderInfo | undefined {
  return PROVIDER_REGISTRY.find(p => p.dataSourceType === type);
}

export function getProvidersByCategory(
  category: ProviderCategory
): ProviderInfo[] {
  return PROVIDER_REGISTRY.filter(p => p.category === category);
}

export function getGroupedProviders(): Record<
  ProviderCategory,
  ProviderInfo[]
> {
  const grouped: Record<ProviderCategory, ProviderInfo[]> = {
    advertising: [],
    analytics: [],
    ecommerce: [],
    crm: [],
    email: [],
    accounting: [],
    payments: [],
  };

  for (const provider of PROVIDER_REGISTRY) {
    grouped[provider.category].push(provider);
  }

  return grouped;
}

export function getSortedCategories(): ProviderCategory[] {
  return (Object.keys(CATEGORY_INFO) as ProviderCategory[]).sort(
    (a, b) => CATEGORY_INFO[a].order - CATEGORY_INFO[b].order
  );
}
