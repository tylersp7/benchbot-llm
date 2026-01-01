/**
 * Type definitions for external provider API responses
 * Replaces `any` types with properly structured interfaces
 */

// ============ Google APIs ============

export interface GoogleAdsRow {
  segments?: { date?: string };
  metrics?: {
    costMicros?: string | number;
    cost_micros?: string | number;
    impressions?: string | number;
    clicks?: string | number;
    conversions?: string | number;
    conversions_value?: string | number;
  };
}

export interface GoogleAdsChunk {
  results?: GoogleAdsRow[];
}

export interface GA4Row {
  dimensionValues?: Array<{ value?: string }>;
  metricValues?: Array<{ value?: string }>;
}

export interface GA4Response {
  rows?: GA4Row[];
}

export interface GSCRow {
  keys?: string[];
  clicks?: number;
  impressions?: number;
}

export interface GSCResponse {
  rows?: GSCRow[];
}

// ============ Meta (Facebook) APIs ============

export interface MetaAction {
  action_type?: string;
  value?: string | number;
}

export interface MetaInsightsRow {
  date_stop?: string;
  date_start?: string;
  spend?: string | number;
  impressions?: string | number;
  clicks?: string | number;
  actions?: MetaAction[];
  action_values?: MetaAction[];
}

export interface MetaAdsResponse {
  data?: MetaInsightsRow[];
}

// ============ LinkedIn APIs ============

export interface LinkedInAnalyticsElement {
  costInLocalCurrency?: number;
  impressions?: number;
  clicks?: number;
  conversions?: number;
}

export interface LinkedInAdsResponse {
  elements?: LinkedInAnalyticsElement[];
}

// ============ TikTok APIs ============

export interface TikTokReportRow {
  stat_time_day?: string;
  spend?: string | number;
  impressions?: string | number;
  clicks?: string | number;
  conversions?: string | number;
  total_complete_payment_rate?: string | number;
}

export interface TikTokReportResponse {
  data?: {
    list?: TikTokReportRow[];
  };
}

// ============ Shopify APIs ============

export interface ShopifyLineItem {
  id?: number;
  product_id?: number;
  variant_id?: number;
  title?: string;
  name?: string;  // Full variant name (e.g., "T-Shirt - Large / Blue")
  sku?: string;
  quantity?: number;
  price?: string | number;
  total_discount?: string | number;
}

export interface ShopifyOrder {
  created_at?: string;
  total_price?: string | number;
  currency?: string;
  order_number?: number;
  line_items?: ShopifyLineItem[];
}

export interface ShopifyOrdersResponse {
  orders?: ShopifyOrder[];
}

// ============ WooCommerce APIs ============

export interface WooCommerceOrder {
  date_created?: string;
  date_created_gmt?: string;
  total?: string | number;
  total_price?: string | number;
}

export interface WooCommerceResponse {
  data?: WooCommerceOrder[];
  orders?: WooCommerceOrder[];
}

// ============ BigCommerce APIs ============

export interface BigCommerceOrder {
  date_created?: string;
  created_date?: string;
  total_inc_tax?: string | number;
  total?: string | number;
}

export interface BigCommercePagination {
  total_pages?: number;
  current_page?: number;
}

export interface BigCommerceResponse {
  data?: BigCommerceOrder[];
  meta?: {
    pagination?: BigCommercePagination;
  };
}

// ============ Salesforce APIs ============

export interface SalesforceOpportunity {
  CloseDate?: string;
  Amount?: number;
  IsWon?: boolean;
}

export interface SalesforceQueryResponse {
  records?: SalesforceOpportunity[];
  nextRecordsUrl?: string;
}

// ============ Mailchimp APIs ============

export interface MailchimpReport {
  send_time?: string;
  emails_sent?: number;
  clicks?: { unique_clicks?: number };
  opens?: { unique_opens?: number };
}

export interface MailchimpReportsResponse {
  reports?: MailchimpReport[];
  total_items?: number;
}

// ============ CRM APIs (Zoho, Pipedrive, ActiveCampaign) ============

export interface GenericDeal {
  Closing_Date?: string;
  closing_date?: string;
  Amount?: string | number;
  amount?: string | number;
  value?: string | number;
}

export interface ZohoCrmResponse {
  data?: GenericDeal[];
}

export interface PipedriveResponse {
  data?: GenericDeal[];
}

export interface ActiveCampaignResponse {
  deals?: GenericDeal[];
}

export interface ConstantContactResponse {
  campaigns?: GenericDeal[];
}

// ============ Payment APIs (Stripe, PayPal) ============

export interface StripeBalanceTransaction {
  created?: number;
  amount?: number;
  type?: string;
}

export interface StripeResponse {
  data?: StripeBalanceTransaction[];
}

export interface PayPalTransactionDetail {
  transaction_info?: {
    transaction_initiation_date?: string;
    transaction_amount?: {
      value?: string | number;
    };
  };
}

export interface PayPalResponse {
  transaction_details?: PayPalTransactionDetail[];
}

// ============ Google Business Profile APIs ============

export interface GBPDimension {
  timeDimension?: {
    timeRange?: {
      startTime?: string;
      endTime?: string;
    };
  };
}

export interface GBPMetricValue {
  metric?: string;
  dimensions?: GBPDimension[];
  totalValue?: {
    integerValue?: number;
    doubleValue?: number;
  };
}

export interface GBPLocationMetric {
  metricValues?: GBPMetricValue[];
}

export interface GBPInsightsResponse {
  locationMetrics?: GBPLocationMetric[];
}
