**FunnelLift Simplified Version \- Codex Implementation Specs**

This document outlines key implementation specs based on research and prior BenchBot architecture, restructured and enhanced for the FunnelLift Simplified Edition aimed at solopreneurs and small business owners.

---

### **1\. Simplified Dashboard UI Spec**

**Goal:** Display clear, non-technical summaries of ad performance, platform comparisons, and projected results.

**Features:**

* Key Metrics Only: impressions, clicks, conversions, CPA, ROAS.

* Platform Summary Cards: e.g. Facebook, Instagram, Google.

* Trend Highlights: Up/down arrows with % change WoW.

* Forecast Module: Display forecasted leads/spend for next 30 days using friendly language.

* Plain-Language Narratives: Auto-generated summaries for performance and next steps.

**Data Source:** Shared forecasting and reporting engine from BenchBot.

**Constraints:** No granular chart toggling or advanced filters. Prioritize clarity.

---

### **2\. AI Onboarding Questionnaire & Personalization**

**Goal:** Use a short onboarding survey to configure platform and display logic.

**Flow:**

* Question Set: Business type, ad platform(s), analytics comfort level, goal (leads/sales/etc).

* Output: JSON config (platforms to highlight, language mode: basic/technical, industry profile).

* Use GPT API to:

  * Interpret answers.

  * Select dashboard view template.

  * Adjust summaries/readouts tone.

**Integration:** Store config in `user_profile` table with industry tags.

---

### **3\. Simplified Report Generator Spec**

**Goal:** Generate personalized, easy-to-understand PDF reports from ad data.

**Changes:**

* Adapt existing BenchBot Report Builder.

* Replace detailed charts with simplified bar/line charts.

* Add TL;DR summary (GPT-generated).

* Use platform icons, emojis, or callouts for scannability.

**Template Toggle:** Add a `report_mode: "simplified" | "advanced"` flag.

---

### **4\. Dual Version Handling via Feature Flags**

**Goal:** Maintain one codebase with bifurcated UX based on user plan.

**Method:**

* Add `user_tier: 'agency' | 'solo'` in org settings.

* Use conditional UI component rendering.

* FeatureFlags: `show_detailed_metrics`, `enable_multi-org`, `expose_filters`, etc.

**Deployment Note:** Build toggles into CI tests for full regression.

---

### **5\. Component Audit and Reuse Spec**

**Goal:** Repurpose components from BenchBot wherever possible.

**Review Required:**

* Dashboard Cards: retain, simplify props.

* Forecast Chart: reuse with trimmed config.

* PDF Blocks: simplify chart wrappers.

* Remove: multi-org dropdowns, complex filters.

**Add:**

* `SimpleNarrative` component (LLM-generated).

* `TrendArrow` badge (up/down with coloring).

---

### **6\. New Mobile-Friendly Layout**

**Goal:** Ensure simplified UX adapts well to phones.

**Steps:**

* Responsive grid with mobile-first priority.

* Collapse nav drawer on mobile.

* Primary dashboard metrics stack vertically.

---

### **7\. API Usage and Security**

**Goal:** Extend BenchBot API endpoints to support simplified config.

**Updates:**

* Add `/api/onboarding-profile` (POST) → stores answers, GPT summary config.

* Add `mode=simplified` to `/api/report` and `/api/forecast`.

* Add `x-user-tier` header for API middleware filters.

**Security:** Reuse existing Clerk auth \+ scoped org access.

---

### **8\. Progressive Disclosure for Advanced Users**

**Goal:** Let curious users see more without overwhelming.

**Options:**

* UI toggles: "Show More Details" → reveal confidence intervals.

* Tabs: Basic vs. Advanced view (state saved in localStorage).

* Support copy in UX: "Advanced mode available when you’re ready."

---

### **9\. User Education and Guidance**

**Goal:** Coach users to trust and understand their data.

**Features:**

* Tooltips: plain language definitions.

* Chat Assistant: "What does this mean?" integrated GPT endpoint.

* Weekly Tips Banner: "Try increasing your Instagram budget by 10%."

---

### **10\. Data Layer and Schema Additions**

**Goal:** Tie user behavior and org config into simplified experience.

**Tables:**

* `user_profile` (org\_id, experience\_level, platforms\_used, industry)

* `report_render_mode` (user\_id, simplified | advanced)

* `onboarding_answers` (raw and GPT-interpreted)

**Reuses:** Existing tables for forecast, metrics, report queue.

---

This spec serves as a blueprint for adapting BenchBot's engine into the FunnelLift Simplified edition, delivering a fast-to-market, accessible, and friendly analytics tool for business owners with no ad tech background.

\# FunnelLift AI: Simplified Version Implementation Spec

\#\# Overview  
The Simplified version of FunnelLift AI is designed for small business owners, solopreneurs, and non-technical users who need marketing and advertising insights in a clear, supportive, and actionable format. While powered by the same backend forecasting and analytics systems as the original BenchBot, this version focuses on usability, visual clarity, and tailored recommendations through adaptive onboarding and minimal jargon.

\#\# Objectives  
\- Deliver accurate forecasting, performance analysis, and platform recommendations.  
\- Minimize cognitive load via simplified charts, clear labels, and guided summaries.  
\- Offer dynamic onboarding and interface customization based on user type and ad goals.  
\- Reuse core services from FunnelLift Enterprise for data processing, analytics, and reporting.

\---

\#\# Feature Spec

\#\#\# 1\. \*\*Guided Onboarding with AI-Driven Customization\*\*  
\- \*\*Input:\*\* Onboarding form with 5–8 simple questions  
    \- Business type (dropdown \+ short answer)  
    \- Industry  
    \- Primary goal (leads, sales, brand visibility)  
    \- Ad budget size  
    \- Platforms used (Facebook, Instagram, Google, TikTok, etc.)  
    \- Comfort level with marketing terms (slider or button set)  
\- \*\*Output:\*\*  
    \- Segment user into 1 of 3 personas: Beginner, Intermediate, Experienced  
    \- Customize UI views and terminology for chosen profile  
    \- Select appropriate visualizations and forecast complexity  
    \- Set default metrics of interest (e.g., CTR, ROAS, CPM)

\#\#\# 2\. \*\*Simplified Report Views\*\*  
\- \*\*Card-based dashboard layout\*\*  
    \- Each card highlights 1–2 key takeaways (performance, recommendation, forecast)  
    \- Charts simplified: bar/line/sparkline only, no heatmaps or dense tables  
    \- Each insight paired with a sentence explanation (e.g., "Your Facebook ads are outperforming Google Ads this week by 32%.")

\- \*\*Metrics explained in plain English\*\*  
    \- Tooltips and expandable cards for deeper views if needed  
    \- “What does this mean?” hover boxes for each metric

\#\#\# 3\. \*\*Forecast and Recommendation Engine (Shared Core)\*\*  
\- Inherits backend modules from FunnelLift Enterprise (BenchBot core):  
    \- Forecasting models  
    \- Platform-specific performance comparison  
    \- Conversion scoring by media type and ad strategy

\- \*\*Front-End Adaptation\*\*  
    \- Forecasts shown as: "We expect a 15–20% increase in clicks next week if current trends hold."  
    \- Use confidence ranges, not raw confidence scores  
    \- Only 1–2 lines per recommendation with highlight emphasis (e.g., “💡 Try increasing budget for Instagram by $50 this week.”)

\#\#\# 4\. \*\*Platform Recommendation System\*\*  
\- Based on:  
    \- Industry benchmarks  
    \- Business goals (e.g., local reach → Facebook; high-volume sales → Google Shopping)  
    \- Past ad performance

\- Displayed as:  
    \- "Top platform for your business: Facebook (High ROI, strong engagement)"  
    \- Include basic comparison view ("Why Facebook over Google?")

\#\#\# 5\. \*\*Shared Services and Architecture Notes\*\*  
\- Core services shared across versions:  
    \- Upload ingestion (CSV, Excel, PDF)  
    \- Forecasting API  
    \- Supabase DB for multi-tenant org tracking  
    \- Auth and org membership models  
\- Simplified version uses scoped subset of routes \+ custom front-end views.  
\- Reports use same generation API but summarized layout with fewer metrics.

\---

\#\# UI/UX Recommendations  
\- \*\*Tone:\*\* Friendly, coaching voice; short, clear language  
\- \*\*Color palette:\*\* High-contrast, reassuring (e.g., greens/blues)  
\- \*\*Responsiveness:\*\* Mobile-first layout for small business users on the go  
\- \*\*Progress bar:\*\* For onboarding and goal tracking  
\- \*\*Switch View Mode:\*\* Toggle between Simple and Advanced view for advanced users

\---

\#\# Next Steps  
1\. Finalize onboarding questionnaire wording and scoring logic  
2\. Wireframe new report and dashboard views (Simple version)  
3\. Split layout logic from core report builder to enable view-mode-based rendering  
4\. Add persona scoring and user profile mode in Supabase  
5\. A/B test comprehension and engagement for 2–3 core metrics (CTR, ROAS, CPM)

Let me know if you’d like a visual mockup, onboarding script examples, or to scope a dev sprint\!

**FunnelLift AI Simplified Version \- Product Specification**

---

### **Overview**

The Simplified Version of FunnelLift AI is a user-friendly analytics and forecasting platform tailored to solopreneurs and small business owners who lack technical advertising expertise. It leverages existing BenchBot infrastructure for forecasting and reporting but repackages the insights with greater accessibility, personalized onboarding, and guided recommendations.

This spec defines features to:

* Simplify ad performance data for non-technical users

* Preserve forecasting and reporting accuracy

* Guide users through onboarding to customize their experience

* Provide clear, visually intuitive reports with simplified recommendations

---

### **1\. User Personas**

**Primary User:**

* Business owner or solopreneur

* May be running ads personally or with minimal help

* Unfamiliar with ad metrics like CPC, ROAS, CTR, etc.

* Needs insights that translate directly into action

**Secondary User:**

* Freelance marketers or assistants managing client ads

* Interested in quick takeaways and easy exports

---

### **2\. Key Features**

#### **A. Simplified Forecast Report UI**

* Replace complex metrics with 3-5 key questions:

  * "Will my ad bring in more customers next week?"

  * "How much can I expect to spend to get one sale?"

  * "Which platform is performing best?"

* Traffic light system for forecasting:

  * Green \= healthy trend

  * Yellow \= stable but worth monitoring

  * Red \= underperforming, needs action

* Trend arrows \+ short text explanations (e.g. "Instagram reach is increasing this week")

* Weekly email summary with bullet points and call-to-action ("Pause low ROAS campaigns")

#### **B. Smart Onboarding Questionnaire**

* 5-7 question dynamic form using GPT API

* Inputs:

  * Business industry

  * Ad platforms used

  * Goals (sales, leads, awareness)

  * Comfort level with ads/data

  * Preferred communication style (textual, charts, audio?)

* Output:

  * Personalized dashboard template

  * Forecast settings

  * Recommendation display mode

#### **C. AI-Driven Simplification Engine**

* GPT analyzes raw BenchBot reports

* Converts:

  * Technical insights → Layman-friendly summary

  * Ad recommendations → Business-level advice

* Example:

  * From: "Your CPC has increased 12.7% on Facebook"

  * To: "Facebook ads are costing a bit more per click this week. Consider reviewing your audience or pausing low-converting ones."

#### **D. Guided Actions**

* Auto-suggest 2-3 weekly improvements:

  * "Swap image on Instagram Ad \#2"

  * "Shift $20 budget from TikTok to Meta"

* Optional explainer tooltips: "Why?"

#### **E. Industry Template Packs**

* Prebuilt dashboard and copy per industry:

  * Local Services

  * E-commerce

  * Coaching/Consulting

  * Events

* Sets benchmarks and translates key KPIs for each domain

---

### **3\. Integration and Architecture**

#### **Platform Compatibility**

* Reuse core BenchBot forecasting modules (serverless, Vercel)

* Connect to existing Supabase org/user schema

* Segment data display and GPT analysis by org-level feature toggle ("simplified\_mode")

#### **Feature Flag System**

* Add feature flag `isSimplifiedUser`

  * Used to conditionally render simplified onboarding, reporting, and recommendations

#### **Report Generation Pipeline**

* Run shared forecast engine

* Branch pipeline:

  * Enterprise mode → full metrics and CSV/PDF export

  * Simplified mode → GPT-layer transforms output, then renders it in simplified report component

#### **Questionnaire Logic Flow**

* On submit:

  * Store inputs to user/org profile

  * GPT generates display setting profile

  * Apply templates \+ save to user config

---

### **4\. Design and UX Guidelines**

#### **Visuals**

* Clean, card-based layout

* Font scaling and contrast for accessibility

* Avoid jargon in tooltips, titles, headers

* Emoji icons to support traffic light signals and statuses

#### **Reports**

* Hide chart legends by default

* Always accompany charts with a written takeaway

* Use natural language \+ visuals:

  * "Your Google Ads are doing well 🌟"

  * "Click-through rate dropped slightly ↓"

#### **Navigation**

* Dashboard → Forecast → Weekly Plan

* Profile section to retake onboarding questionnaire

* Share/export simplified summaries (PDF, Email, GPT message summary)

---

### **5\. Future Enhancements**

* Audio summaries (GPT-to-voice)

* Chatbot-style planner ("What should I do next?")

* A/B test simplified vs enterprise UX for cross-market adoption

---

### **Spec Usage**

Codex/Dev Team:

* Break into components: SimplifiedForecast.tsx, OnboardingForm.tsx, GPTSimplifier.ts

* Design with reuse of existing forecast pipeline logic

* Provide schema diffs for onboarding fields and feature flags

Marketing:

* Prepare funnel for "Simplified AI for Business Owners"

* Show examples of enterprise vs simplified UI in screenshots and walkthroughs

QA:

* Test conditional logic (feature flag, onboarding branches)

* Edge case tests: incomplete onboarding, no platform connected, conflicting goals

---

Let me know if you'd like visuals or task tickets broken out from this spec\!

**FunnelLift AI Simplified vs Enterprise: Component/Task Breakdown & Executive Summary**

---

## **1\. Component/Task Breakdown (for Codex & Dev Planning)**

### **Core Shared Components**

| Component | Description | Complexity | Notes |
| ----- | ----- | ----- | ----- |
| Report Builder Engine | Forecasting \+ insights engine (ads data) | High | Shared logic, different rendering per user type |
| Upload & Parser | CSV/XLS upload & ingestion pipeline | Medium | Reused from BenchBot, minimal edits |
| Platform Detector | Detects ad platform source & structures accordingly | Medium | Shared utility |
| PDF/Excel Exporter | Outputs report results | Medium | Retain export logic; customize visual output |
| Supabase Schema | Shared user/org/data model | Medium | Extend with `user_type`, `report_style` fields |

### **Enterprise Version (Agencies)**

| Component | Description | Complexity | Notes |
| ----- | ----- | ----- | ----- |
| Org/Client Manager | Manage multiple orgs/brands | Medium | Existing BenchBot logic retained |
| Detailed Forecast View | Advanced metrics, confidence scores | High | Multi-chart dashboards |
| Client Sharing Portal | Access reports per client | Medium | Authentication \+ scoped access |
| Admin Dashboard | Upload oversight, feedback flags | Medium | Optional but helpful |

### **Simplified Version (Solopreneurs/SMBs)**

| Component | Description | Complexity | Notes |
| ----- | ----- | ----- | ----- |
| Onboarding Questionnaire | Determines business goals & knowledge level | Medium | Used to select feature depth & explanation level |
| Report Simplifier | Maps full report output to simple terms | High | Custom AI pipeline: tags key takeaways, removes jargon |
| Platform Summary Cards | One card per ad platform: simple insights | Medium | Visual layout \+ trend summarization |
| Recommendations Bot | AI-generated suggestions (platform, timing) | Medium | Uses existing insights \+ prompt template |
| Glossary Tooltips | Inline definitions for key terms | Low | Optional, if 'explainers' turned on |
| User Mode Toggle | Toggles UI views based on user type | Medium | Backend \+ front-end conditionals |

---

## **2\. Enterprise vs Simplified UX Summary Deck (Bullets for Slides)**

**Slide 1: FunnelLift AI Modes**

* Enterprise: For agencies & analysts

* Simplified: For business owners, creators, solopreneurs

**Slide 2: Design Priorities**

* Enterprise: Depth, control, multi-client visibility

* Simplified: Clarity, trust, relevance

**Slide 3: Report Presentation**

* Enterprise: Full metrics, filters, toggle charts

* Simplified: One-liner summaries, emojis/icons, minimal graphs

**Slide 4: Recommendations UI**

* Enterprise: Confidence scores, alternatives

* Simplified: Single action plan with "why it matters"

**Slide 5: Onboarding Flow**

* Enterprise: Account/org setup

* Simplified: Goal-based quiz determines feature tier

**Slide 6: Language & Voice**

* Enterprise: Technical, precise

* Simplified: Conversational, supportive

---

## **3\. Stakeholder Summary**

**Project:** FunnelLift AI Simplified Version

**Goal:** Adapt enterprise-grade ad forecasting/reporting tools for smaller businesses that lack marketing expertise.

**Problem:** Solopreneurs often can’t interpret CTR, ROAS, or trend analysis charts. They need clear, plain-language guidance tailored to their level.

**Solution:**

* Maintain powerful backend analytics

* Auto-generate simplified reports with only relevant highlights

* Personalize UI via onboarding quiz

* Add explainers, glossary, and AI-driven suggestions

**Benefits:**

* Broaden FunnelLift's market reach

* Increase activation & satisfaction for non-technical users

* Position product as "analytics made simple"

**Timeline:** 2–3 week dev phase (UI toggle, onboarding, simplified rendering)

Let me know if you'd like this turned into slides or Notion pages\!

