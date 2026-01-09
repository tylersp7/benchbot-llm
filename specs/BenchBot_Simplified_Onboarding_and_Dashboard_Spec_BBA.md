# **FunnelLift\_Simplified\_Onboarding\_and\_Dashboard\_Spec.md**

## **Objective**

Ship a Simplified FunnelLift experience that delivers trustworthy ad performance insights and forecasting to SMB owners and solopreneurs who do not understand ad metrics, but need clear decisions. This version should reuse the existing BenchBot, now FunnelLift, pipeline (ingest, normalize, forecast, generate report), while presenting a streamlined onboarding, a simplified daily dashboard, and plain-language recommendations.

## **Success Criteria**

* A new user can connect at least one data source and see a working dashboard in under 60 seconds.  
* Forecasting is always enabled, no beta toggles.  
* Users can select 3 core metrics per data source and see simple charts plus plain-language takeaways.  
* The system shows explicit data readiness warnings and confidence cues.  
* Mobile experience is first-class; the dashboard is readable and actionable on a phone.

## **Assumptions**

* Clerk auth is already implemented.  
* Multi-tenant org model exists or is in progress; each user can belong to multiple orgs.  
* Existing reporting and forecasting pipeline exists from BenchBot, including PDF and report DTO patterns.  
* Existing integration list exists, with Google Ads OAuth as the first working integration per the meeting notes.

## **Non Goals**

* No enterprise client management features in this spec (agency client portals, Salesforce, advanced roles).  
* No paid external subscriptions required for V1 simplified. Support user-provided API keys as optional add-ons.  
* No full BI builder. Keep widget selection constrained and opinionated.

---

## **Product Concept for Simplified Version**

### **Primary Message**

Landing page headline: **Forecast your Ad ROI in 60 seconds.**

### **Key Mental Model**

* **Dashboard** is the always-on daily view.  
* **Report** is a shareable summary and deeper narrative, generated from the dashboard state plus forecasting insights.

---

## **UX Flows**

## **Flow A: Landing to First Dashboard**

1. Landing page with value prop.  
2. Sign up or sign in.  
3. One-page onboarding form.  
4. Connect data sources.  
5. Choose simplified dashboard template.  
6. Dashboard renders with initial widgets and forecast cards.

Time target: under 60 seconds for users who only connect one source.

### **Landing Page Requirements**

* Above the fold:  
  * Headline: Forecast your Ad ROI in 60 seconds.  
  * 3 bullet outcomes: understand performance, know where to spend next, see forecasts with confidence warnings.  
  * Primary CTA: Get started.  
* Secondary content:  
  * How it works in 3 steps (connect, choose focus metrics, get forecast and actions).  
  * Trust cues: explain data readiness, confidence scoring, and forecast vs actual tracking.

---

## **Flow B: One Page Onboarding Form**

### **Inputs**

Required

* Organization selection (existing org dropdown, plus create new org inline).  
* Website URL.  
* Business category or industry (short list plus search).  
* Service area scope:  
  * Local, Regional, National, Global.  
* Geography focus:  
  * Default: state plus city, optional multi-state.  
* Primary goal selection:  
  * Leads, Sales, Calls, Store visits, Awareness.  
* Budget range:  
  * Under $500, $500–$2k, $2k–$10k, $10k+.

Optional

* Top services or products (free text).  
* Competitors or comparable brands (2–5 domains).  
* “How do you measure success?” (short free text).  
* Data sources user already uses:  
  * checkboxes: Google Ads, Meta Ads, GA4, Search Console, Shopify, HubSpot, etc.

### **Output**

A saved onboarding profile per org, used to:

* select default dashboard template,  
* choose initial widgets,  
* choose default forecasting horizon,  
* tailor language and recommendations.

### **Constraints**

* Keep it single page.  
* Use progressive disclosure; show advanced fields only when user clicks “More options”.

---

## **Flow C: Data Connection and Parking Lot**

### **Parking Lot Concept**

After onboarding, show a “Data sources” panel with:

* Connected sources.  
* Available sources.  
* Suggested next connections based on the goal and industry.

### **V1 Simplified Integrations**

Support OAuth first; allow API key fallback when OAuth is not available.

Tier 1, must support in simplified V1

* Google Ads OAuth.  
* Google Analytics GA4 OAuth.  
* Google Search Console OAuth.

Tier 2, optional if easy

* Meta Ads OAuth.  
* Shopify OAuth.

Tier 3, park until later

* HubSpot, Salesforce, LinkedIn Ads, TikTok Ads, other external paid signals.

### **Connection UX**

* A “Connect” button per source.  
* Clear status: Connected, Needs attention, Limited data, Not connected.  
* If data is missing or delayed, show “Gathering data, check back in 24 hours.”

---

## **Dashboard Design for Simplified Version**

## **Dashboard Principles**

* Default view is daily actionable.  
* Show only what matters.  
* Every widget has a “So what” line.  
* Every forecast has a confidence and readiness explanation.

### **Dashboard Structure**

Top bar

* Dashboard title editable.  
* Time range selector: 7d, 30d, 90d, custom.  
* Source tabs: Google Ads, Meta, Website, Sales.

Main body

* 3 to 6 default widgets, depending on sources connected.  
* Widgets are rearrangeable, but simplified defaults should be strong.

Right rail or bottom section on mobile

* Recommendations.  
* Analyst notes, prompt scaffolding.

### **Widget Types**

Keep the set constrained:

Core chart widgets

* Line chart: trend over time.  
* Bar chart: channel comparison.  
* KPI tile: one metric plus delta.  
* Forecast card: projected metric with interval and confidence.  
* Map widget: optional in V1, see below.

### **Metric Selection UX**

For each connected source:

* Show a list of recommended metrics with plain labels.  
* User selects up to 3 core metrics per source.  
* System auto-creates widgets for those metrics.

Examples

* Google Ads: Spend, Clicks, Conversions, Cost per conversion.  
* GA4: Sessions, Leads, Conversion rate.  
* Shopify: Orders, Revenue, AOV.

---

## **Forecasting Always On**

### **Forecast Display**

For any metric that is forecastable:

* Show historical trend line.  
* Show forecast line and band.  
* Show confidence score with a short explanation.  
* Show “Data readiness” label.

### **Default Forecast Horizons**

* 7-day forecast always present.  
* 30-day forecast available if data volume meets readiness thresholds.

### **Data Readiness Warnings**

Hard-coded rules, with industry adjustments later:

* If clicks \< 200 in the period, warn: “Low volume; conversion rate is unstable. Wait for 200+ clicks for reliable signals.”  
* If conversions \< 15, warn: “Not enough conversions to forecast reliably.”  
* If spend is sporadic, warn: “Irregular spend pattern; forecast uncertainty is higher.”

These warnings must appear in both dashboard and report views.

### **Forecast vs Actual Tracking**

* Store weekly forecast snapshots.  
* When actuals arrive, compute forecast error.  
* Adjust confidence down if recent error is high.  
* Display a simple “Accuracy trend” in the dashboard:  
  * “Last 4 weeks forecast accuracy: Good, Mixed, Poor”  
  * Provide a numeric measure in tooltips.

---

## **Recommendations and Plain Language Explanations**

### **Recommendation Objects**

Each recommendation must include:

* Title.  
* What to do.  
* Why, with supporting signals.  
* Confidence.  
* Data limitations, if any.  
* Expected impact range.

### **Explainability Rules**

* No weird symbols.  
* Avoid abbreviations unless expanded.  
* Provide “Based on” bullets:  
  * “Based on spend trend, conversion trend, and seasonality signal.”

### **Analyst Notes Prompt Helper**

A panel that:

* suggests prompt starters based on the current data view,  
* suggests KPIs to include in a report,  
* provides a structured template:  
  * “Summarize performance, then explain what changed, then list 3 actions.”

This is also used to feed the LLM with better context while keeping the UI simple.

---

## **Geography and Map Widget**

### **Goals**

Support businesses like plumbers who care about local performance.

### **V1 Map Widget Modes**

* State map.  
* National map.

Data sources for geo in V1:

* If available from ad platforms: geo segmented metrics.  
* If not available: use GA4 location approximations.

Map interactions

* Tap region to drill down to a table view.  
* Show top regions by leads, cost per lead, or ROAS.

V2 map ideas, out of scope now

* County drill-down.  
* Google Maps overlay.

---

## **Public Data and Industry Signals**

### **Principle**

Use free or low-cost public data first to reduce dependency on expensive subscriptions.

### **V1 Signals**

* Google Trends for category terms.  
* Public economic indicators:  
  * BLS and other public sources later, but V1 can start with Trends plus seasonality heuristics.

### **Storage**

Store external signals per org and category with timestamps, so forecasts can reference them.

### **UI Usage**

Signals appear as “context chips”:

* “Search interest rising in your category.”  
* “Typical seasonal dip in January.”

---

## **Data Model Changes**

### **Entities**

* orgs  
* org\_memberships  
* onboarding\_profile  
* data\_connections  
* metric\_definitions  
* dashboard\_layout  
* widgets  
* widget\_metrics  
* forecasts  
* forecast\_snapshots  
* forecast\_accuracy  
* recommendations  
* external\_signals

### **Required Fields**

onboarding\_profile

* org\_id  
* website\_url  
* industry\_id  
* geo\_scope  
* geo\_targets  
* primary\_goal  
* budget\_range  
* created\_at, updated\_at

widgets

* org\_id  
* widget\_type  
* source\_type  
* metric\_keys  
* config\_json  
* position\_json

forecast\_snapshots

* org\_id  
* metric\_key  
* forecast\_horizon\_days  
* generated\_at  
* forecast\_values\_json  
* confidence\_score  
* readiness\_flags\_json

forecast\_accuracy

* org\_id  
* metric\_key  
* horizon\_days  
* forecast\_generated\_at  
* actual\_window\_end  
* error\_metrics\_json

---

## **LLM Usage in Simplified Version**

### **What the app computes without the LLM**

* Metric normalization and rollups.  
* Readiness thresholds and warnings.  
* Forecast generation using your existing forecasting module.  
* Confidence scoring based on data volume and recent accuracy.  
* Recommendation scoring using rule-based signals.

### **What is sent to the LLM**

Only send:

* A compact summary of metrics, trends, and deltas.  
* Explicit readiness flags and confidence explanation.  
* A small set of external signals.  
* The user’s goal and industry label.  
* A request for plain-language explanations and suggested next actions.

Constraints

* Do not send raw row-level CSV data.  
* Redact or aggregate any sensitive identifiers.  
* Use org-scoped data only.

---

## **Implementation Plan**

### **Step 1: Simplified Onboarding Form**

* Build one-page onboarding UI.  
* Save onboarding\_profile per org.  
* Add create-org inline in org dropdown.

### **Step 2: Connection Parking Lot**

* Add data connection panel with statuses.  
* Prioritize Google Ads, GA4, Search Console.

### **Step 3: Dashboard Template Builder**

* Create 2 to 3 templates per industry category:  
  * Local services.  
  * Ecommerce.  
  * Professional services.  
* Generate default widgets from onboarding\_profile and connected sources.

### **Step 4: Forecasting UX**

* Ensure forecasting cards always render.  
* Add readiness warnings and confidence helper.  
* Add forecast snapshot storage and accuracy computation.

### **Step 5: Recommendations and Analyst Notes**

* Build recommendation panel with explainability.  
* Add analyst notes helper with prompt scaffolding.  
* Route the narrative requests to the LLM using the compact payload.

### **Step 6: Mobile First Review**

* Validate widget layout and interactions on phone.  
* Ensure charts remain readable.  
* Ensure the “daily view” fits without endless scrolling.

---

## **Testing Requirements**

Unit tests

* Onboarding profile validation.  
* Widget generation logic from onboarding data.  
* Readiness flag rules.

Integration tests

* Connect source flow mocked.  
* Dashboard renders with template.  
* Forecast snapshot saved and accuracy computed.

E2E smoke

* Signup, create org, connect at least one source, dashboard loads.

---

## **Analytics and Feedback Loop**

Track events

* onboarding\_completed  
* source\_connected  
* dashboard\_rendered  
* forecast\_viewed  
* recommendation\_clicked  
* report\_generated

Add lightweight in-app survey trigger

* After 7 days or after 3 dashboard sessions.

---

## **Open Questions**

* Which 3 industry templates should ship first for V1?  
* What is the exact default metric set per connected source?  
* What confidence scoring scale do we want in UI, 0 to 100, or Low, Medium, High?  
* Do we allow affiliate style “follow through” links in V1, and how do we keep recommendations perceived as unbiased?

---

If you want, paste the current onboarding fields and the current widget types you already have in the codebase, and I will map each of them to the simplified flow above so Codex can implement with minimal guesswork.

