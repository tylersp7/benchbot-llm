export type ProviderCategory =
  | "ads"
  | "analytics"
  | "ecommerce"
  | "crm"
  | "email"
  | "payments"
  | "public"
  | "social";

export type ProviderDescriptor = {
  code: string;
  name: string;
  category: ProviderCategory;
  auth: "oauth" | "api_key" | "public";
  href?: string; // authorize URL if available
  comingSoon?: boolean;
};

export const PROVIDERS: ProviderDescriptor[] = [
  // Ads
  { code: "google_ads", name: "Google Ads", category: "ads", auth: "oauth", href: "/api/connect/google/authorize?source=google_ads" },
  { code: "meta_ads", name: "Meta Ads", category: "ads", auth: "oauth", href: "/api/connect/meta/authorize" },
  { code: "linkedin_ads", name: "LinkedIn Ads", category: "ads", auth: "oauth", href: "/api/connect/linkedin/authorize" },
  { code: "tiktok_ads", name: "TikTok Ads", category: "ads", auth: "oauth", href: "/api/connect/tiktok/authorize" },
  { code: "bing_ads", name: "Microsoft/Bing Ads", category: "ads", auth: "oauth", comingSoon: true },
  { code: "snapchat_ads", name: "Snapchat Ads", category: "ads", auth: "oauth", comingSoon: true },
  { code: "pinterest_ads", name: "Pinterest Ads", category: "ads", auth: "oauth", comingSoon: true },
  { code: "reddit_ads", name: "Reddit Ads", category: "ads", auth: "oauth", comingSoon: true },
  // Analytics
  { code: "ga4", name: "Google Analytics 4", category: "analytics", auth: "oauth", href: "/api/connect/google/authorize?source=ga4" },
  { code: "gsc", name: "Google Search Console", category: "analytics", auth: "oauth", comingSoon: true },
  { code: "gbp_insights", name: "Google Business Profile", category: "analytics", auth: "oauth", comingSoon: true },
  // Ecommerce
  { code: "shopify", name: "Shopify", category: "ecommerce", auth: "oauth", comingSoon: true },
  { code: "woocommerce", name: "WooCommerce", category: "ecommerce", auth: "api_key", comingSoon: true },
  { code: "bigcommerce", name: "BigCommerce", category: "ecommerce", auth: "oauth", comingSoon: true },
  { code: "amazon_seller", name: "Amazon Seller", category: "ecommerce", auth: "oauth", comingSoon: true },
  { code: "square_pos", name: "Square POS", category: "ecommerce", auth: "oauth", comingSoon: true },
  { code: "clover_pos", name: "Clover POS", category: "ecommerce", auth: "oauth", comingSoon: true },
  // CRM
  { code: "hubspot", name: "HubSpot", category: "crm", auth: "oauth", comingSoon: true },
  { code: "salesforce", name: "Salesforce", category: "crm", auth: "oauth", comingSoon: true },
  { code: "zoho_crm", name: "Zoho CRM", category: "crm", auth: "oauth", comingSoon: true },
  { code: "pipedrive", name: "Pipedrive", category: "crm", auth: "oauth", comingSoon: true },
  { code: "activecampaign", name: "ActiveCampaign", category: "crm", auth: "oauth", comingSoon: true },
  // Email
  { code: "mailchimp", name: "Mailchimp", category: "email", auth: "oauth", comingSoon: true },
  { code: "constant_contact", name: "Constant Contact", category: "email", auth: "oauth", comingSoon: true },
  { code: "sendinblue", name: "SendinBlue", category: "email", auth: "oauth", comingSoon: true },
  // Payments / accounting
  { code: "quickbooks", name: "QuickBooks Online", category: "payments", auth: "oauth", comingSoon: true },
  { code: "xero", name: "Xero", category: "payments", auth: "oauth", comingSoon: true },
  { code: "stripe", name: "Stripe", category: "payments", auth: "oauth", comingSoon: true },
  { code: "paypal", name: "PayPal", category: "payments", auth: "oauth", comingSoon: true },
  // Public / signals
  { code: "google_trends", name: "Google Trends", category: "public", auth: "public" },
  { code: "bls_public", name: "BLS", category: "public", auth: "public" },
  { code: "census_public", name: "Census", category: "public", auth: "public" },
  { code: "fred_public", name: "FRED", category: "public", auth: "public" },
];

export const PROVIDER_CATEGORIES: { key: ProviderCategory; label: string }[] = [
  { key: "ads", label: "Advertising" },
  { key: "analytics", label: "Analytics & SEO" },
  { key: "ecommerce", label: "Ecommerce / POS" },
  { key: "crm", label: "CRM & Customer Data" },
  { key: "email", label: "Email Marketing" },
  { key: "payments", label: "Payments / Accounting" },
  { key: "public", label: "Public Data" },
  { key: "social", label: "Social / Organic" },
];
