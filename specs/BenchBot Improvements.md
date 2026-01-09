Absolutely. Here’s a **spec pack of recommendations** based on your former partner’s feedback, organized by **severity**, with **clear acceptance criteria** and **implementation notes** that map cleanly to Codex tickets.

---

# **1\. Critical Bugs and Data Entry Friction**

## **1.1 Fix Profile Setup Error: “Failed to save answers”**

**Problem**: After primary and secondary goals, save fails; blocks onboarding.

**Likely causes**

* API validation mismatch between client and server  
* Required field missing but UI allows next  
* Supabase row-level security or permissions  
* Race condition between multi-step writes  
* Payload includes invalid enum value (industry mismatch)

**Spec**

* Convert onboarding save to a **single atomic upsert** (one payload) OR robust step-save with transaction-like behavior.  
* Add server-side structured error responses:  
  * `error_code`, `field`, `message_safe`  
* Add UI retry and draft recovery:  
  * auto-save locally and re-submit on retry

**Acceptance criteria**

* User can complete onboarding form without failure on lagraphia.com test org  
* If server rejects, user sees a specific message and the field highlighted  
* Retry succeeds without losing previous answers

**Instrumentation**

* `onboarding_save_attempted`  
* `onboarding_save_failed` with `error_code` and `field`  
* `onboarding_save_succeeded`

---

## **1.2 URL Normalization and Validation**

**Problem**: Touchy input, requires exact URL including protocol; friction.

**Spec**

* Accept:  
  * `lagraphia.com`  
  * `www.lagraphia.com`  
  * `https://lagraphia.com/`  
* Normalize to canonical:  
  * `https://lagraphia.com`  
* Add live validation:  
  * basic format check  
  * optional HEAD request (server) to confirm reachable  
* Store:  
  * `website_url_raw`  
  * `website_url_canonical`  
  * `website_domain`

**Acceptance criteria**

* User can enter domain-only and proceed  
* System stores canonical URL and domain  
* If site unreachable, show warning but allow proceed (do not hard block)

**UI copy**

Enter your website, like lagraphia.com. We will handle the rest.

---

## **1.3 Domain Reachability Hint and Redirect Support**

**Problem**: “site can be reached using simply lagraphia.com” suggests redirect and canonicalization.

**Spec**

* Provide helper note and test:  
  * if user enters domain without scheme, assume `https`  
* Optional: detect if redirects to `www` and store final destination  
* For forecasting and crawling later, prefer canonical.

**Acceptance criteria**

* lagraphia.com input yields usable canonical URL  
* No user-blocking errors for missing protocol

---

# **2\. Onboarding Flow Redesign**

## **2.1 Gate Dashboard Until Data Is Ready**

**Problem**: Dashboard shows alerts and incomplete UI before any data is linked.

**Spec**  
Introduce explicit states:

* `onboarding_incomplete`  
* `sources_unlinked`  
* `sync_in_progress`  
* `ready`

Routing rules:

* If onboarding incomplete → always route to `/onboarding`  
* If sources unlinked → route to `/connect`  
* If syncing → route to `/syncing`  
* Only show dashboard when `ready`

**Acceptance criteria**

* New user never sees empty dashboard with alerts  
* Dashboard only appears after onboarding \+ at least one data source connected OR a demo dataset applied

---

## **2.2 New Onboarding Step 1: Organization Setup Form**

**Problem**: Needs more details upfront; website field missing; industry too generic.

**Spec**  
Create `/onboarding` wizard with a single-page form first, then optional steps.

**Form fields**  
Required:

* Organization name  
* Website URL (with normalization)  
* Business type (dropdown)  
* Primary goal  
* Secondary goal

Optional but recommended:

* Monthly ad spend range  
* Primary channels (Google, Meta, Email, SEO)  
* Target geography  
* Offer type (services, subscriptions, ecommerce)

**Acceptance criteria**

* Wizard can be completed in under 2 minutes  
* No dashboard shown until form saved successfully

---

# **3\. Industry Taxonomy Improvements**

## **3.1 Add “Marketing Agency” and Better Industry Options**

**Problem**: Industry list does not include marketing; user forced to choose generic.

**Spec**

* Replace single “industry” dropdown with:  
  1. **Industry** (high-level)  
  2. **Business model / subcategory** (more specific)

Example structure:

* Professional Services  
  * Marketing agency  
  * Accounting  
  * Legal  
  * Consulting  
* Ecommerce  
  * DTC brands  
  * Marketplaces  
* SaaS  
  * B2B SaaS  
  * Consumer apps

Also add search within dropdown.

**Acceptance criteria**

* “Marketing agency” selectable  
* Stored taxonomy uses stable IDs  
* Forecasting uses both levels for better priors

---

## **3.2 Use Industry-Specific Assumptions in Forecasting**

**Problem**: Current categories too broad, forecasts will be weak.

**Spec**

* Map industry \+ model → default benchmark ranges for CPA, CTR, CVR, ROAS by platform  
* Use these as priors when data is missing

**Acceptance criteria**

* Forecasting shows higher confidence when detailed industry selected  
* User can override assumptions later

---

# **4\. Data Source Connection UX Fixes**

## **4.1 Rebuild “Connect Data Sources” Page for Clarity**

**Problem**: Not clear how to add Google Ads or Google Analytics. Errors occur when connecting.

**Spec**  
Create `/connect` with clear card layout:

Cards:

* Google Ads  
  * Button: Connect  
  * What you get: Spend, conversions, CPA, ROAS  
* Google Analytics  
  * Button: Connect  
  * What you get: Landing page performance, conversion paths  
* Meta Ads (if supported)  
  * Button: Connect

Each card includes:

* Connection status  
* Last sync time  
* Troubleshoot link

**Acceptance criteria**

* User can connect first source within 60 seconds  
* Errors show exact cause and next step (permissions, missing access, popup blocked)

---

## **4.2 Connection Error Handling**

**Problem**: Generic error message; dashboard not functional.

**Spec**

* Standardize connection error codes:  
  * `oauth_popup_blocked`  
  * `missing_permissions`  
  * `no_accounts_found`  
  * `invalid_refresh_token`  
  * `api_quota`  
* Display a friendly message with “Try again” and “Contact support” options.

**Acceptance criteria**

* Connection errors are actionable and non-blocking where possible  
* Retry works without needing to restart onboarding

---

# **5\. Mobile and Autofill Improvements**

## **5.1 Mobile UX Improvements**

**Problem**: Looks ok but could be more phone friendly.

**Spec**

* Use one-column layout for forms  
* Increase tap targets  
* Sticky bottom CTA for wizard steps  
* Avoid multi-select chips that wrap awkwardly

**Acceptance criteria**

* Onboarding is usable with one hand on mobile  
* No horizontal scroll on iPhone width

---

## **5.2 Autofill and Smart Defaults**

**Problem**: Setup could be faster with autofill.

**Spec**

* Autofill from website domain:  
  * organization name guess from domain (optional)  
* Remember last selected industry in session  
* Preselect “Marketing agency” if user’s domain or org name contains marketing signals (optional)

**Acceptance criteria**

* User can complete first page with minimal typing  
* Form supports browser autofill without breaking layout

---

# **6\. Landing Page Improvements**

## **6.1 Add “How It Works” and Screenshots**

**Problem**: Landing page needs more information and visuals; user should understand in 30 seconds.

**Spec**  
Landing page sections:

1. Hero: one-line outcome \+ primary CTA  
2. How it works: Monitor → Detect → Recommend  
3. Screenshot strip:  
   * Dashboard overview  
   * Recommendations view  
   * Forecast view  
     Each screenshot has a 1-sentence caption.

**Acceptance criteria**

* A user can understand value proposition within 30 seconds  
* Clear CTA remains visible through scroll

---

## **6.2 Copy Editing for Compelling Messaging**

**Spec**  
Replace vague copy with outcome-driven:

* “Find wasted ad spend”  
* “Forecast outcomes before you change budgets”  
* “Plain-English recommendations”

---

# **7\. Suggested Execution Order (Fastest Wins First)**

1. Fix “failed to save answers” with better error reporting and upsert  
2. URL normalization and website field added to onboarding  
3. Gate dashboard behind onboarding and connection states  
4. Rebuild Connect Sources page with clearer cards and error handling  
5. Add marketing agency taxonomy and subcategories  
6. Mobile polish and autofill  
7. Landing page screenshots and copy refresh

---

