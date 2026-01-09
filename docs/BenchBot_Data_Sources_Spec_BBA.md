Absolutely — here is a **clean, implementation-ready specification** for integrating the full list of SMB-relevant data sources into FunnelLift AI, including **onboarding workflow updates**, **data model updates**, **API connection flows**, and **forecasting/reporting integration**.

This spec is designed for Codex/engineering to implement in phases without ambiguity.

---

# **FunnelLift Data Source Integration Specification**

### ***(Integrating SMB-Relevant Ad, Analytics, CRM, Ecommerce, Email, and Public Data Sources)***

---

# **1\. Objectives**

FunnelLift must support a wide range of commonly used SMB data sources across industries, including:

* **Advertising platforms** (Google Ads, Meta Ads, TikTok Ads, etc.)

* **Website & SEO analytics** (GA4, Search Console, GBP Insights)

* **Ecommerce platforms** (Shopify, WooCommerce, Amazon Seller)

* **CRM systems** (HubSpot, Salesforce, Zoho, Pipedrive)

* **Email marketing systems** (Mailchimp, Constant Contact, etc.)

* **Financial/Accounting** (QuickBooks Online, Xero)

* **Transaction/payment processors** (Stripe, PayPal)

* **Publicly available data** (BLS, Census, Google Trends, FRED)

* **Social/organic insights** (Facebook Insights, Instagram Insights, LinkedIn Page Analytics)

This integration must support:

* OAuth where possible

* API key fallback when OAuth unavailable

* Multi-org per user (agencies serve multiple client accounts)

* Selective widget/Dashboard auto-generation based on onboarding selection

* Unified metric models for forecasting \+ recommendations

---

# **2\. Updated Onboarding Workflow**

## **2.1 Step-by-Step Flow**

### **Step 1 — Business Identification**

User provides:

* Business name

* Website

* Industry (dropdown or AI-detected)

* Primary goals *(Leads / Sales / Calls / Store Visits / Brand Awareness)*

* Region of operation *(Local ZIP, County, State, National)*

**Engine uses:**

* Industry → Map recommended data sources

* Region → Set defaults for geo widgets

---

### **Step 2 — “Connect Your Data Sources” Screen**

Show dynamically generated list:

### **Primary Categories**

1. **Advertising Platforms**

   * Google Ads (OAuth)

   * Meta Ads (OAuth)

   * LinkedIn Ads (OAuth)

   * TikTok Ads (OAuth)

   * Snapchat Ads (OAuth)

   * Pinterest Ads (OAuth)

   * Reddit Ads (OAuth)

   * Microsoft/Bing Ads (OAuth)

2. **Website & Traffic Analytics**

   * Google Analytics (OAuth)

   * Google Search Console (OAuth)

   * Google Business Profile Insights (OAuth)

3. **Ecommerce / Sales**

   * Shopify (OAuth)

   * WooCommerce (API key)

   * BigCommerce (OAuth)

   * Amazon Seller Central (OAuth)

   * Square / Clover POS (OAuth)

4. **CRM & Customer Data**

   * HubSpot (OAuth)

   * Salesforce (OAuth)

   * Zoho CRM (OAuth)

   * Pipedrive (OAuth)

   * ActiveCampaign (OAuth)

5. **Email Marketing**

   * Mailchimp (OAuth)

   * Constant Contact (OAuth)

   * SendinBlue (OAuth)

6. **Financial / ROI Attribution**

   * QuickBooks Online (OAuth)

   * Xero (OAuth)

   * Stripe (OAuth)

   * PayPal (OAuth)

7. **Optional External Signals Integration**

   * Google Trends (public/free)

   * Census household data (public/free)

   * BLS (public/free)

   * FRED (public/free)

   * Public Economic Indicators (public/free)

Each integration tile shows:

* Provider logo

* What data is collected

* Why it matters

* “Connect” (OAuth) or “Enter API key”

---

### **Step 3 — Auto-Generated Dashboard Layout**

After connection(s), FunnelLift builds a custom dashboard:

**If Google Ads connected:**  
 → Add Spend, CPC, CTR, Conversions widgets  
 → Add ROI calculator widget if ecommerce or accounting connected

**If Shopify connected:**  
 → Add Sales Trends, Product Performance widgets  
 → Enable acquisition-to-purchase flow

**If GA4 connected:**  
 → Add Web Traffic Overview  
 → Bounce rate, top pages, funnel insights

**If HubSpot connected:**  
 → Add Lead Stage Funnel  
 → Connect marketing touchpoints via attribution

**If Mailchimp connected:**  
 → Add Email Performance widget

**If QuickBooks connected:**  
 → Add “True ROI” widget using revenue / ad spend

**If multiple ad platforms connected:**  
 → Add Cross-Channel Comparison

**If region provided:**  
 → Auto-load Geo Map widget (ZIP-level, county-level, or state)

**If no integrations connected:**  
 → Essentials Mode with public data \+ questionnaire-based insights only

---

# **3\. Data Model Updates**

## **3.1 New Tables**

### **providers**

id (uuid)  
name (string)  
type (ads / analytics / ecommerce / crm / email / payments / public)  
auth\_type (oauth/api\_key/public)  
created\_at

### **org\_provider\_connections**

id  
org\_id  
provider\_id  
auth\_payload (encrypted)  
refresh\_token  
expires\_at  
status (active/error/disconnected)  
last\_sync\_at

### **provider\_sync\_logs**

id  
org\_provider\_connection\_id  
event\_type (sync\_start, sync\_success, sync\_error)  
details (json)  
timestamp

### **raw\_imported\_metrics**

Generic catch-all structure for each provider:

id  
org\_id  
provider\_id  
source\_metric (string)  
date  
value (numeric/string)  
raw\_payload (jsonb)

### **normalized\_metrics\_unified**

Unified final structure used for forecasting:

org\_id  
date  
metric\_type (spend, clicks, conversions, revenue, cpc, cpm, etc.)  
channel (meta, google\_ads, shopify, crm, email)  
value (numeric)

---

# **4\. Sync & Normalization Pipeline**

## **4.1 Pipeline Steps**

1. Fetch raw data from connected sources

2. Store in `raw_imported_metrics`

3. Normalize into FunnelLift’s unified schema

4. Derive secondary metrics (CPA, ROAS, CVR)

5. Aggregate by day, channel, product, region

6. Feed forecasting engine

7. Push results into Dashboard \+ Reports

---

# **5\. Integration With Forecasting**

### **Forecasting engine receives:**

* Spend

* Conversions

* CPA/CVR trends

* Website KPIs (traffic, bounce, session depth)

* CRM lead progression

* Ecommerce purchase conversion

* Email engagement trends

* Public macroeconomic signals

Forecasting automatically chooses model based on available data volume per metric.

### **Output:**

* 7-day forecast

* 30-day forecast

* Confidence intervals

* Revenue prediction

* Cross-channel budget shift suggestions

* Geo-based recommendations (“Boost spend in Maricopa County”)

---

# **6\. Recommendations Engine Enhancements**

Use unified dataset \+ public signals to produce suggestions:

Examples:

* “Google CPC rising due to seasonal competition; consider shifting 12 percent to Meta this week.”

* “Your Shopify conversion rate is 30 percent above regional benchmark — increase traffic to capitalize.”

* “Email engagement falling; refresh subject lines for your top segment.”

Essentials Mode:

* Simplified explanations (“Try putting more budget into Facebook this week — your ads performed better there.”)

Pro Mode:

* Detailed statistical justifications

---

# **7\. Security & Permissions**

Each user can belong to multiple orgs.

### **Access Rules:**

* User must have “admin” or “integrator” role to connect providers

* OAuth tokens encrypted at rest in Supabase

* Sync operations run via backend cron workers

* User sees only org-level data

---

# **8\. Acceptance Criteria**

* Onboarding suggests relevant integrations based on business type

* OAuth \+ API key support working for all providers

* Dashboard layout dynamically personalized

* Forecasts incorporate new data without manual mapping

* Recommendations reflect multi-source insights

* All integrations operate asynchronously and safely on Vercel serverless

---

# **9\. Future Enhancements**

* Auto-discovery of provider use from website scan (e.g. detect Shopify script)

* AI “Data Quality Index” flagging missing/insufficient data

* Competitive intelligence integrations (SEMrush, Similarweb) once subscription allows

* Automatic budget reallocation simulations

---

If you want, I can now generate:

### **✔ A Codex-ready implementation order**

### **✔ A UI/UX wireframe spec for the onboarding with integration tiles**

### **✔ A database migration script for Supabase**

### **✔ A forecasting integration test plan**

Which would you like next?

Got you. Let’s start with the **Codex-ready implementation order** first. After this, I can move on to the UI/UX wireframe spec.

---

# **Implementation Order: FunnelLift Data Source \+ Forecast Integration**

## **Phase 0: Foundations and Safety**

1. **Add Provider Registry and Connection Tables**

   * Add `providers`, `org_provider_connections`, `provider_sync_logs`, and `normalized_metrics_unified` tables.

   * Wire them into your existing Supabase client and RLS patterns.

   * Create type definitions in `types/db.ts` or equivalent.

2. **Feature flags**

   * Add an app level flag: `ENABLE_MULTI_SOURCE_INTEGRATIONS`.

   * Optional per org: `org_settings.integrations_enabled`.

---

## **Phase 1: Minimal End to End slice (Google Ads \+ GA4 \+ Shopify)**

Target: One small but complete vertical. From OAuth to dashboard and forecast.

1. **Provider Registry Seed**

   * Seed `providers` with:

     * `google_ads` (type: ads, auth\_type: oauth)

     * `ga4` (type: analytics, auth\_type: oauth)

     * `shopify` (type: ecommerce, auth\_type: oauth)

   * Add a small script or migration seeding these values.

2. **Auth Connector Layer**

   * Implement backend helpers:

     * `startOAuth(provider_id, org_id, user_id)`

     * `handleOAuthCallback(provider_id, params)`

   * Store tokens in `org_provider_connections.auth_payload` (encrypted).

   * Expose routes:

     * `GET /api/integrations/providers` (list available providers for org)

     * `POST /api/integrations/connect` (start OAuth redirect)

     * `GET /api/integrations/callback/[provider]` (finish OAuth)

3. **Onboarding UI: Connect Data Sources**

   * Extend onboarding page:

     * Render tiles for Google Ads, GA4, Shopify.

     * Each tile calls `/api/integrations/connect`.

   * Show connection status from `org_provider_connections`.

4. **Sync Workers (MVP)**

   * Implement server side functions:

     * `syncGoogleAds(connection_id, date_range)`

     * `syncGA4(connection_id, date_range)`

     * `syncShopify(connection_id, date_range)`

   * For now, call them:

     * On onboarding completion.

     * From a manual “Sync now” button in an admin or debug view.

   * Insert rows into `raw_imported_metrics`.

5. **Normalization Pipeline v1**

   * Implement `normalizeRawMetrics(org_id, date_range)`:

     * Map provider metrics into `normalized_metrics_unified`:

       * Google Ads: spend, clicks, impressions, conversions, cpc, cpm, cpa.

       * GA4: sessions, users, conversions.

       * Shopify: orders, revenue, refunds.

   * Run normalization after each sync.

6. **Dashboard Auto Generation Hooked to Normalized Data**

   * Update dashboard config generator to:

     * Detect connected providers.

     * Choose widgets based on `normalized_metrics_unified` availability.

   * Map:

     * Channel level charts for Google Ads and Shopify.

     * Topline traffic chart from GA4.

7. **Forecasting Integration**

   * Update existing forecasting service:

     * Read from `normalized_metrics_unified` rather than CSV only.

     * Support per metric per channel series.

   * Run forecast job once normalization is complete.

   * Render forecast widget from the new series.

---

## **Phase 2: Expand Supported Providers**

1. **Ads Expansion**

   * Add Meta Ads, TikTok, LinkedIn, Microsoft Advertising, Pinterest, Snapchat, Reddit.

   * For each:

     * Add provider seed row.

     * Implement OAuth or API key flow.

     * Add `syncX` function and metric mapping.

2. **Analytics and SEO Expansion**

   * Add Search Console, Google Business Profile.

   * Map:

     * Impressions, clicks, position, actions to normalized metrics.

   * Use them primarily for:

     * Organic vs paid comparisons.

     * Benchmark widgets.

3. **CRM and Email**

   * Add HubSpot, Salesforce, Zoho, Mailchimp at minimum.

   * Map:

     * Leads, deals, pipeline stages, email opens and clicks.

   * Use them in:

     * Lead funnel widgets.

     * Attribution hints for forecasting.

4. **Financial and Payments**

   * Add QuickBooks, Xero, Stripe, PayPal.

   * Map:

     * Revenue, refunds, invoice values, net amounts.

   * Use in:

     * ROI widgets.

     * “True ROAS” calculations.

---

## **Phase 3: Public Data and External Signals**

1. **Public Data Cron**

   * Implement `/api/cron/pull-public-data`.

   * Fetch:

     * Google Trends.

     * BLS, Census, FRED based on industry and region.

   * Store in `public_data_categories` and `public_data_points`.

2. **Tie Public Data into Forecasting**

   * Extend forecasting input DTO to include:

     * Local economic index.

     * Seasonal trend factors.

   * Adjust confidence score and narrative explanation accordingly.

3. **Geo Widgets Wiring**

   * Populate `geo_metrics` table using:

     * Ad platform geo breakdowns.

     * Public data overlays.

   * Update map widgets to show both company metrics and public baselines.

---

## **Phase 4: Recommendations and Analyst Notes**

1. **Unified View for AI Context**

   * Implement `buildOrgAnalyticsContext(org_id, date_range)`:

     * Query normalized metrics.

     * Include forecast outputs.

     * Include public data.

     * Include integration status.

2. **Recommendations Engine**

   * Implement rule based starter engine:

     * Basic suggestions per channel.

   * Then add LLM powered analyst notes using the unified context.

3. **Essentials vs Pro Behavior**

   * Add `mode` logic to:

     * Clamp widgets and explanations in Essentials.

     * Show full detail in Pro.

---

## **Phase 5: Observability, Reliability, and Admin**

1. **Logging and Monitoring**

   * Add rich entries to `provider_sync_logs`.

   * Create admin view listing:

     * Last sync per provider.

     * Error reasons.

   * Add alerts for repeated failures.

2. **Backfill Jobs**

   * Add API or worker endpoints to perform:

     * Historical backfill per provider.

     * Re normalization for altered mappings.

3. **Test Coverage**

   * Unit tests:

     * Provider mapping functions.

     * Normalizer.

     * Forecast inputs.

   * Integration tests:

     * From fake provider payload to dashboard.

---

If this order looks good, next I can do:

* **UI/UX wireframe spec for onboarding and data source tiles**, tied to Essentials vs Pro.

Awesome. Here is the **UI/UX wireframe spec** for the new onboarding and data source connection flow, designed for both **FunnelLift Essentials** and **FunnelLift Pro**.

---

# **UI\_UX\_Onboarding\_DataSources\_Spec.md**

## **1\. Goals**

* Make it easy for SMB users and agencies to:

  * Understand what FunnelLift does in simple language.

  * Onboard in under 60 seconds for first value.

  * Connect their most important data sources.

  * Get an auto generated dashboard that feels custom.

* Essentials:

  * Focus on clarity, minimal choices, no jargon.

* Pro:

  * Focus on control, visibility into data sources, and flexibility.

---

## **2\. Overall Flow**

**Entry points**

* New users from landing page CTA: “Forecast your Ad ROI in 60 seconds”

* Existing users:

  * New org created.

  * Click “Re run onboarding” from org settings.

**Screens**

1. Welcome and value proposition

2. Business basics and goals

3. Data sources selection and connection

4. Dashboard preview and confirmation

Each step is a full screen card with progress indicators at the top.

---

## **3\. Screen 1: Welcome and Value Proposition**

### **Layout**

* Full width container centered.

* Left side text; right side simple hero visual (mock dashboard).

**Content**

* Title:

   “Welcome to FunnelLift AI”

* Subtitle (Essentials wording):

   “We help you understand your ads, website, and sales in one place. No spreadsheets or guesswork.”

* Subtitle (Pro wording):

   “Unify ads, analytics, CRM, and revenue data into one forecasting and reporting layer.”

* Primary button:

  * Label: “Start setup”

  * Action: Go to Business Basics screen.

* Secondary link:

  * “Skip and use default settings”

  * Skips to basic default dashboard with sample data.

---

## **4\. Screen 2: Business Basics and Goals**

### **Layout**

Two column layout on desktop; stacked on mobile.

**Left panel: Form**

Fields:

1. Business name (text)

2. Website url (text)

3. Industry (select)

   * Short list plus “Other”

4. Where do you do business

   * Radio group: Local / Multi region / National / Global

   * If Local: show ZIP and optional city / county fields.

5. Main goals (multi select chips)

   * Get more leads

   * Get more sales

   * Improve return on ad spend

   * Lower ad costs

   * Understand which channels work best

   * Other (text)

6. Experience level with ads and analytics

   * Beginner

   * Comfortable

   * Advanced

Essentials users: default to “Beginner” unless changed. This determines Essentials vs Pro mode suggestion.

**Right panel: Live summary**

* Card titled “We will focus on”

  * Shows selected goals and a short statement such as:

* “We will focus on leads and sales, using your website and ad data.”

* Button: “Continue to connect your data”

---

## **5\. Screen 3: Connect Your Data Sources**

This is the key screen. It uses **category sections** with **tiles** for providers. Essentials hides some advanced providers by default.

### **5.1 Layout**

* Top: Title \+ quick explanation

  * Title: “Connect your data sources”

  * Subtitle (Essentials):

     “Pick what you already use. We will pull your numbers and keep them up to date.”

  * Subtitle (Pro):

     “Connect your ad, analytics, CRM, ecommerce, and finance platforms for unified reporting and forecasting.”

* Underneath:

  * Tabs or anchor links for categories:

    * Ads

    * Website

    * Store and sales

    * CRM

    * Email

    * Finance and payments

    * Public data (info only; no connection)

Each category is a section with a small description and a grid of tiles.

### **5.2 Tile design**

Each tile shows:

* Provider logo and name.

* Short description.

* “What we use from this” list (2 or 3 bullets).

* Status pill: “Not connected” / “Connected” / “Error”.

* Primary action button:

  * If OAuth:

    * Label: “Connect” / “Reconnect”.

  * If API key:

    * Label: “Add API key”

**Tile content examples**

**Google Ads**

* Subtitle: “Search and display ads on Google”

* Uses:

  * Ad spend, clicks, conversions.

  * CPC, CPA, ROAS.

* Button: “Connect with Google”.

**Shopify**

* Subtitle: “Online store orders and revenue”

* Uses:

  * Sales by product and campaign.

  * Revenue for ROI calculations.

* Button: “Connect Shopify”.

**Mailchimp**

* Subtitle: “Email campaigns and engagement”

* Uses:

  * Opens, clicks, unsubscribes.

  * Email revenue attribution (if available).

### **5.3 Essentials vs Pro differences**

#### **Essentials**

* Defaults to showing:

  * Google Ads

  * Facebook and Instagram (Meta Ads)

  * Google Analytics

  * Shopify or WooCommerce (if detected)

  * Mailchimp

* Hide advanced connectors behind “Show more options” link.

* Top helper text:

   “If you are not sure, just connect what you recognize. You can add more later.”

#### **Pro**

* Show all providers by default.

* Add “Agency mode” note:

   “You can connect different sources for each client organization.”

### **5.4 Connection Flow**

**OAuth flow**

1. User clicks “Connect with X”.

2. Backend starts OAuth and redirects.

3. On return, show toast: “X is now connected”.

4. Tile changes to “Connected” with last sync timestamp.

**API key flow**

1. Side panel slides in.

2. Form fields:

   * API key

   * Optional: account id, region

3. “Test and save” button.

4. If test succeeds: mark as Connected.

---

## **6\. Screen 4: Dashboard Preview and Confirmation**

### **Layout**

* Left: Preview cards of what will be created.

* Right: Short explanation plus confirm button.

**Preview section**

Divide into two cards:

1. “Your default dashboard”

   * List of main widgets that will appear:

     * “Ad performance overview”

     * “Sales and revenue trend”

     * “Forecast for next 30 days”

     * “Top channels”

     * “Geo insights” (if geo selected)

2. “What FunnelLift will do for you”

   * Short bullets:

     * “Pull data from your connected platforms every day.”

     * “Forecast results and highlight trends.”

     * “Generate simple explanations and recommendations.”

**Buttons**

* Primary: “Create my dashboard”

* Secondary: “Back to connections”

On click:

* Trigger initial sync job kickoff.

* Route to `/dashboard` and show skeleton loading while data arrives.

---

## **7\. Dashboard First Load States**

### **Essentials first view**

* Show 3 cards in one column on mobile, two columns on desktop:

  1. “Today at a glance”

  2. “This week’s forecast”

  3. “Your key recommendations”

* Placeholder text while first sync runs:

   “We are pulling your data. This usually takes under a minute. You can stay on this page; it will update automatically.”

### **Pro first view**

* Show:

  * KPI summary bar

  * Multi channel chart

  * Forecast section

  * Data source status sidebar

---

## **8\. UI States and Edge Cases**

### **8.1 No data sources connected**

* After onboarding:

  * Create a “demo mode” dashboard with sample data.

  * Show alert at top:

     “You are viewing example data. Connect real sources to see your own numbers.”

* Button in alert: “Connect sources” which opens integrations page.

### **8.2 Partial connections**

* At preview step, show warning icon near missing categories, for example:

   “Website analytics not connected. Some insights may be limited.”

* Allow user to proceed anyway.

### **8.3 Sync failure**

* Connection tile shows status: “Sync error. Click to retry.”

* Toast when sync fails with friendly guidance.

---

## **9\. Implementation Notes for Codex**

* Components to create:

  * `<OnboardingLayout>` with step indicator.

  * `<BusinessBasicsForm>` with validation and local state.

  * `<DataSourceCategorySection>` with list of tiles.

  * `<ProviderTile>` component:

    * Props: provider info, status, onConnect.

  * `<DashboardPreviewCard>` for confirmation screen.

* State handling:

  * Store onboarding answers in a temporary state, then persist via `/api/onboarding/save`.

  * After providers chosen and at least one is connected, call `/api/dashboard/autogenerate`.

* The UI should respect `user_mode` and `org_mode`:

  * Essentials:

    * Fewer options, simplified copy, max 6 widgets.

  * Pro:

    * Show all providers, extra config input where relevant.

---

Next up I can do:

1. **Database migration script outline for Supabase** (matching providers, org\_provider\_connections, normalized metrics etc).

2. **Forecasting integration test plan** (unit and integration).

Which would you like first?

Got you. Let’s start with the **DB migration script outline for Supabase**. Next message I’ll do the **forecasting integration test plan**.

---

## **🗄️ FunnelLift Data Model Migration Spec (Supabase)**

You can use this as a template for SQL migrations (or Prisma schema updates if you prefer).  
 I’ll assume:

* Existing `orgs` table (organizations)

* Existing `users` table

* Existing `org_members` / similar join

### **1\. `providers` — registry of all integrations**

\-- 1\. Providers registry  
create table if not exists public.providers (  
  id uuid primary key default gen\_random\_uuid(),  
  key text not null unique, \-- e.g. 'google\_ads', 'ga4', 'shopify'  
  name text not null,       \-- display name  
  category text not null,   \-- 'ads' | 'analytics' | 'ecommerce' | 'crm' | 'email' | 'finance' | 'public'  
  auth\_type text not null,  \-- 'oauth' | 'api\_key' | 'public'  
  is\_enabled boolean not null default true,  
  created\_at timestamptz not null default now(),  
  updated\_at timestamptz not null default now()  
);

create index if not exists providers\_category\_idx on public.providers (category);

Seed data via a one-time script:  
 `google_ads`, `meta_ads`, `ga4`, `search_console`, `google_business_profile`, `shopify`, `woocommerce`, `hubspot`, `salesforce`, `mailchimp`, `quickbooks`, `stripe`, `public_google_trends`, etc.

---

### **2\. `org_provider_connections` — tokens / auth per org \+ provider**

create table if not exists public.org\_provider\_connections (  
  id uuid primary key default gen\_random\_uuid(),  
  org\_id uuid not null references public.orgs (id) on delete cascade,  
  provider\_id uuid not null references public.providers (id) on delete restrict,

  status text not null default 'pending', \-- 'pending' | 'active' | 'error' | 'disconnected'

  \-- Encrypted JSON payload (access token, refresh token, account\_id, etc.)  
  auth\_payload jsonb,  
  last\_error text,

  \-- When did we last successfully sync?  
  last\_sync\_at timestamptz,  
  last\_sync\_status text, \-- 'success' | 'error' | null

  created\_at timestamptz not null default now(),  
  updated\_at timestamptz not null default now()  
);

create unique index if not exists org\_provider\_unique  
  on public.org\_provider\_connections (org\_id, provider\_id);

create index if not exists org\_provider\_status\_idx  
  on public.org\_provider\_connections (org\_id, status);

Encryption handled at app layer (e.g. KMS or libsodium), storing ciphertext in `auth_payload`.

---

### **3\. `provider_sync_logs` — observability**

create table if not exists public.provider\_sync\_logs (  
  id uuid primary key default gen\_random\_uuid(),

  org\_provider\_connection\_id uuid not null  
    references public.org\_provider\_connections (id) on delete cascade,

  event\_type text not null,      \-- 'sync\_start' | 'sync\_success' | 'sync\_error'  
  details jsonb,                 \-- error messages, counts, durations, etc.  
  created\_at timestamptz not null default now()  
);

create index if not exists sync\_logs\_connection\_idx  
  on public.provider\_sync\_logs (org\_provider\_connection\_id, created\_at desc);

create index if not exists sync\_logs\_event\_type\_idx  
  on public.provider\_sync\_logs (event\_type, created\_at desc);

---

### **4\. `raw_imported_metrics` — provider-native metrics**

This is a flexible “staging” area. You can extend as you learn each provider’s payload shape.

create table if not exists public.raw\_imported\_metrics (  
  id bigserial primary key,

  org\_id uuid not null references public.orgs (id) on delete cascade,  
  provider\_id uuid not null references public.providers (id) on delete restrict,  
  source\_object\_type text not null, \-- 'ad\_campaign' | 'ad\_group' | 'keyword' | 'email\_campaign' | 'order' | etc.  
  source\_object\_id text,            \-- provider-side id / composite key

  metric\_name text not null,        \-- e.g. 'impressions', 'clicks', 'spend', 'sessions', 'orders', 'revenue'  
  metric\_value numeric,             \-- if numeric  
  metric\_text text,                 \-- for string-like values (e.g. status, channel group)  
  metric\_date date not null,        \-- date slice for this metric

  extra jsonb,                      \-- unmodeled extras (geo, device, etc.)  
  created\_at timestamptz not null default now()  
);

create index if not exists raw\_metrics\_org\_date\_idx  
  on public.raw\_imported\_metrics (org\_id, metric\_date);

create index if not exists raw\_metrics\_org\_provider\_idx  
  on public.raw\_imported\_metrics (org\_id, provider\_id);

create index if not exists raw\_metrics\_name\_idx  
  on public.raw\_imported\_metrics (metric\_name);

---

### **5\. `normalized_metrics_unified` — core for dashboards & forecasting**

This is the engine input for FunnelLift.

create table if not exists public.normalized\_metrics\_unified (  
  id bigserial primary key,

  org\_id uuid not null references public.orgs (id) on delete cascade,

  \-- canonical dimension fields  
  date date not null,  
  channel text not null,         \-- 'google\_ads' | 'meta' | 'shopify' | 'email' | 'organic\_search' | etc.  
  metric\_type text not null,     \-- 'spend' | 'clicks' | 'impressions' | 'conversions' | 'revenue' | 'sessions' | ...  
  metric\_value numeric not null,

  \-- optional dims  
  campaign text,  
  ad\_group text,  
  geo\_code text,                 \-- zipcode, state code, country code  
  device text,  
  platform text,                 \-- 'search' | 'display' | 'social' | 'email' | 'pos'  
  source\_provider\_id uuid references public.providers (id),

  \-- provenance  
  raw\_metric\_ids bigint\[\],

  created\_at timestamptz not null default now()  
);

create index if not exists normalized\_org\_date\_idx  
  on public.normalized\_metrics\_unified (org\_id, date);

create index if not exists normalized\_org\_channel\_idx  
  on public.normalized\_metrics\_unified (org\_id, channel, date);

create index if not exists normalized\_metric\_type\_idx  
  on public.normalized\_metrics\_unified (metric\_type);

---

### **6\. `public_data_categories` and `public_data_points`**

To store Google Trends, BLS, Census, FRED, etc.

create table if not exists public.public\_data\_categories (  
  id uuid primary key default gen\_random\_uuid(),  
  key text not null unique,   \-- 'bls\_unemployment', 'census\_household\_income', 'fred\_cpi', 'gtrends\_keyword'  
  name text not null,  
  source text not null,       \-- 'bls' | 'census' | 'fred' | 'google\_trends' | etc.  
  description text,  
  created\_at timestamptz not null default now()  
);

create table if not exists public.public\_data\_points (  
  id bigserial primary key,  
  category\_id uuid not null references public.public\_data\_categories (id) on delete cascade,

  geo\_level text not null,    \-- 'zip' | 'county' | 'state' | 'country'  
  geo\_code text not null,     \-- e.g. '85001', '04013', 'AZ', 'US'

  date date not null,  
  value numeric not null,  
  extra jsonb,

  created\_at timestamptz not null default now()  
);

create index if not exists public\_data\_geo\_idx  
  on public.public\_data\_points (category\_id, geo\_level, geo\_code, date);

---

### **7\. `geo_metrics` — combined performance by region**

You may already have something similar; if not:

create table if not exists public.geo\_metrics (  
  id bigserial primary key,  
  org\_id uuid not null references public.orgs (id) on delete cascade,

  geo\_level text not null,    \-- 'zip' | 'county' | 'state' | 'country'  
  geo\_code text not null,     \-- '85001', 'AZ', 'US'  
  date date not null,

  metric\_type text not null,  \-- 'spend' | 'conversions' | 'revenue' | etc.  
  metric\_value numeric not null,

  source\_channel text,        \-- 'google\_ads' | 'meta' | 'shopify' | 'public'  
  created\_at timestamptz not null default now()  
);

create index if not exists geo\_metrics\_org\_geo\_date\_idx  
  on public.geo\_metrics (org\_id, geo\_level, geo\_code, date);

---

### **8\. `forecast_series` and `forecast_runs` (if not already present)**

You mentioned forecast tables earlier; if not defined, here is a simple spec:

create table if not exists public.forecast\_runs (  
  id uuid primary key default gen\_random\_uuid(),  
  org\_id uuid not null references public.orgs (id) on delete cascade,  
  started\_at timestamptz not null default now(),  
  completed\_at timestamptz,  
  status text not null default 'running', \-- 'running' | 'success' | 'error'  
  horizon text not null,                  \-- '7d' | '30d' | '90d'  
  context jsonb,                          \-- details about inputs  
  error\_message text  
);

create table if not exists public.forecast\_series (  
  id bigserial primary key,  
  forecast\_run\_id uuid not null references public.forecast\_runs (id) on delete cascade,

  org\_id uuid not null references public.orgs (id) on delete cascade,  
  date date not null,

  channel text,  
  metric\_type text not null,      \-- 'revenue', 'conversions', etc.

  actual numeric,                 \-- can be null  
  forecast numeric not null,  
  lower\_ci numeric,  
  upper\_ci numeric,

  model\_used text,  
  confidence numeric,             \-- 0–100  
  notes text,

  created\_at timestamptz not null default now()  
);

create index if not exists forecast\_series\_org\_date\_idx  
  on public.forecast\_series (org\_id, date, metric\_type);

---

### **9\. RLS & Permissions Sketch**

You can adapt to your existing patterns, but roughly:

\-- Example: only members of org can see org data  
alter table public.org\_provider\_connections enable row level security;  
create policy "org members can see org providers"  
  on public.org\_provider\_connections  
  for select using (  
    auth.uid() in (  
      select user\_id from public.org\_members where org\_id \= org\_provider\_connections.org\_id  
    )  
  );

\-- Similar RLS for:  
\-- raw\_imported\_metrics  
\-- normalized\_metrics\_unified  
\-- geo\_metrics  
\-- forecast\_series

---

If you’d like, I can also translate this into a **Prisma schema fragment** for your `schema.prisma`.

Next message: I’ll give you the **forecasting integration test plan** (unit \+ integration, including multi-source and low-data edge cases).

