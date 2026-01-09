I cannot directly edit your Google Doc, but I have reviewed the content and consolidated the specifications, removing redundant sections and integrating the most detailed information from the multiple drafts.

The document appears to contain several versions of the same specification. I have prioritized the most recent and detailed structures (e.g., the **Call A/B/C/D** breakdown) over the earlier numbered lists and older call catalogs.

Below is the consolidated and cleaned-up specification for you to use:-----Consolidated FunnelLift Multi-LLM SpecificationI. Core Design Principles

FunnelLift must treat the LLM as a **decision synthesis layer**, not as the primary analytics engine. The LLM's role is to **interpret**, **prioritize**, and **present** results for humans.LLM Guardrails & Contracts

* **Deterministic First:** All numeric truth (forecasts, metrics, benchmarks) must be computed by deterministic code. The LLM handles selection, rationale, copy, and prioritization.  
* **Data Safety:** **No raw CSV sent**. Only aggregated, sanitized Data Transfer Objects (DTOs) are passed to the LLM. Strip PII (names, emails, addresses). Never send raw rows.  
* **Output Structure:** **Every LLM response must be strict JSON** validated by a type guard (e.g., Zod). If invalid, a repair prompt may be attempted once, then fall back to deterministic defaults.  
* **Traceability:** Store prompt inputs hash, model version, response JSON, and a short explanation for every LLM run.  
* **Source Labeling:** All user-facing explanations must clearly cite the source: `user_data`, `industry_benchmark`, or `mixed`.  
* **Confidence:** Every recommendation requires a `confidence_score` (0 to 1), `confidence_level` (low, medium, high), and `insufficient_data_reasons` when applicable.  
  II. LLM Call Inventory and Contracts  
    
  The system implements **four primary LLM calls**, each designed for a specific stage of the user journey, plus optional follow-ups.

| Call Name | Trigger | Purpose | Output Contract |
| ----- | ----- | ----- | ----- |
| **Call A: Onboarding Strategy** | After onboarding questionnaire submission. | Decide initial dashboard intent, primary KPIs, and suggested first data connections. | `initial_kpis[]`, `recommended_data_sources[]`, `dashboard_layout_plan`. |
| **Call B: Data Prioritization** | After first data connection/upload succeeds. | Determine data readiness, which KPIs are trustworthy, and what to collect next. | `readiness_status`, `readiness_warnings[]`, `kpi_enablement[]`. |
| **Call C: Forecast Explanation** | After deterministic forecasts/scores are computed. | Convert model outputs into understandable recommendations, rationale, and budget suggestions. | `top_recommendations[]`, `global_disclaimer`, `budget_split_suggestion[]`. |
| **Call D: Dashboard Layout** | After Call B or when major data/goals change. | Finalize widget set, layout structure, and widget configuration based on business profile and data quality. | `layout_version`, `sections[]`, `widget_configs[]`. |

  III. LLM Call Sequencing and Workflow


  The calls are **event-driven**, not continuous.Workflow 1: New User, No Data Yet

1. User completes onboarding questionnaire.  
2. Run **Call A (Onboarding Strategy)**.  
3. UI shows recommended connections and a starter dashboard skeleton.  
   Workflow 2: First Data Upload/Connection  
1. Upload/Ingest data; run deterministic readiness checks.  
2. Run **Call B (Data Prioritization)** for readiness changes and warnings.  
3. Run deterministic forecasts and platform scores.  
4. Run **Call C (Forecast Explanation)** for recommendations.  
5. Run **Call D (Dashboard Layout)** to finalize widget set.  
   Workflow 3: Periodic Refresh  
* On a cron/scheduled job: Ingest; recompute forecasts.  
* Call **Call C** for updated narrative **only if changes exceed thresholds**.  
* Call **Call D** only if major data availability changes or user goal changes.  
  Trigger E: Significant Change Detected  
* Example: CPA moves \> 25%, conversions drop to zero, forecast error spikes.  
* **Calls made:** `LLM_CALL_09_ANOMALY_EXPLANATION` (Optional, as a separate dedicated call).  
  IV. Caching and Implementation Details  
* **API Endpoints:** Define server-only endpoints (e.g., `POST /api/llm/onboarding-strategy`) for each primary call.  
* **Caching Strategy:** Cache responses keyed by `(org_id, call_type, inputs_hash)`.  
  * Call A: 30 days (invalidate on profile change).  
  * Call B: 24 hours (invalidate on new upload/connection).  
  * Call C: 6 hours (invalidate on forecast input change).  
  * Call D: 7 days (invalidate on KPI enablement change).  
* **Cost Control:** Hard cap max 2 LLM calls per user action; queue the rest if needed.  
* **Fallback Behavior:** If any LLM call fails, use deterministic defaults (baseline layout, templates) and log the failure. Surface minimal UI notice: "Some insights are temporarily unavailable."  
* 

Short answer: **yes, that is both appropriate and recommended**, and it fits FunnelLift’s architecture very well. But there is an important nuance in *how* the LLM should be used.

Below is a clear, implementation-oriented breakdown.

---

## **The Right Mental Model**

FunnelLift should treat the LLM as a **decision synthesis layer**, not as the primary analytics engine.

That means:

* Deterministic systems compute metrics, forecasts, benchmarks.  
* The LLM is called to **interpret**, **prioritize**, and **present** those results for humans.

This leads naturally to **multiple targeted LLM calls**, each with a narrow responsibility.

---

## **Where Multiple LLM Calls Make Sense**

### **1\. Forecast Interpretation and Recommendations**

**Already aligned with your design**

Inputs:

* Forecast outputs (per platform)  
* Confidence scores  
* Industry benchmarks  
* Geo and business metadata

LLM responsibilities:

* Rank platforms  
* Explain why  
* Phrase guidance appropriately (SMB vs enterprise)  
* Add disclaimers when data is weak

This should be **one call per report refresh**, not per metric.

---

### **2\. Initial Dashboard and Widget Selection (Very Strong Use Case)**

This is an ideal LLM task.

Inputs:

* Business type  
* Industry  
* Geo scope  
* Declared goals (leads, revenue, brand, local reach)  
* Connected data sources  
* Available metrics

LLM outputs:

* Recommended default dashboard layout  
* Which widgets to show first  
* Which metrics to hide initially  
* Suggested time ranges

Example output (structured JSON):

{  
  "recommendedWidgets": \[  
    "lead\_volume\_trend",  
    "cost\_per\_lead",  
    "platform\_comparison",  
    "geo\_performance\_map"  
  \],  
  "hiddenByDefault": \[  
    "impression\_share",  
    "advanced\_attribution"  
  \],  
  "rationale": "Local service businesses benefit most from lead volume and geo visibility early on."  
}

This avoids overwhelming SMB users while keeping power users unblocked.

---

### **3\. Data Value Prioritization (What Matters *First*)**

This is distinct from layout and very valuable.

Inputs:

* Connected vs unconnected data sources  
* Business maturity (new advertiser vs established)  
* Budget size  
* Data sparsity indicators

LLM responsibilities:

* Identify which data streams are most valuable now  
* Recommend next integrations  
* Defer low-signal data until later

Example guidance:

“Based on your spend and goals, Google Ads \+ call tracking will provide the highest signal right now. Social platform benchmarks can be added later.”

This directly improves onboarding success and trust.

---

### **4\. Ongoing Adaptive Adjustments (Optional, Phase 2\)**

As the system observes:

* User behavior  
* Widget interaction  
* Forecast accuracy

The LLM can be re-invoked periodically to:

* Suggest dashboard refinements  
* Promote or demote widgets  
* Adjust explanations

This should be **event-driven**, not continuous.

---

## **What the LLM Should NOT Do**

To keep quality high:

* Do not calculate forecasts  
* Do not compute metrics  
* Do not directly ingest raw CSVs  
* Do not make absolute claims

Those remain deterministic and auditable.

---

## **Recommended Call Pattern**

For the simplified version:

1. **Onboarding LLM call**  
   * Dashboard defaults  
   * Data priorities  
   * Initial platform suitability  
2. **Report generation LLM call**  
   * Forecast interpretation  
   * Platform recommendations  
   * Plain-language explanations  
3. **Periodic refinement call (optional)**  
   * UX adjustments  
   * Next-step suggestions

This is efficient, explainable, and scalable.

---

## **Bottom Line**

Yes, FunnelLift should:

* Make **multiple focused LLM calls**  
* Each call should solve a *human decision problem*  
* All numeric truth comes from deterministic systems  
* The LLM adds prioritization, clarity, and trust

You are designing this exactly the right way for both SMB and enterprise users.

If you want next:

* I can turn this into a **Codex-ready LLM services spec**  
* Or define **exact prompt contracts and JSON schemas**  
* Or map this into your existing API and report pipeline

Yes. The “companion file” you asked for was the **call flow documentation**, and I provided it above as:

* `FunnelLift_LLM_CallFlow.md`

Then I provided the requested **contracts file** as:

* `contracts.ts`

If you want, I can also add a third file that Codex can implement directly:

* `llm-orchestrator.ts` (single entry point that runs calls A–E with caching, validation, and fallbacks).

Below are the three deliverables:

1. `LLM_Call_Flow.md`  
2. `llm.contracts.ts`  
3. `llm.orchestrator.ts`

---

## **`LLM_Call_Flow.md`**

\# FunnelLift LLM Call Flow

\#\# Goals

FunnelLift uses multiple LLM calls to:  
1\. Recommend initial dashboard widgets and layout for a new org based on business context.  
2\. Recommend which data sources and metrics are most valuable to connect first.  
3\. Generate narrative explanations for forecasts and platform recommendations (trust layer).  
4\. Optionally refine recommendations after deterministic scoring, as a sanity check.

Key principle: deterministic analytics and scoring are the source of truth; the LLM is used for explanation, prioritization, personalization, and UX decisions.

\---

\#\# Inputs Available to the Orchestrator

\#\#\# Business Context  
\- org\_id, user\_id, role  
\- industry tags, geo, service area scope (local, national, global)  
\- business goals (lead gen, ecommerce sales, booked calls, brand awareness)  
\- target customers (B2B, B2C, deal size band)  
\- budget range, timeline expectations  
\- constraints (no tracking, limited data, limited time)

\#\#\# Data Inventory  
\- connected sources list (Google Ads, Meta, GA4, GSC, Shopify, HubSpot, etc.)  
\- available historical depth per source (days of data, conversion volume)  
\- metric readiness flags (has\_cost, has\_conversions, has\_revenue, has\_leads)

\#\#\# Deterministic Analytics  
\- platform forecasts  
\- platform recommendation scores (rank, confidence, deltas vs industry)  
\- data sufficiency checks (clicks, conversions, spend thresholds)  
\- suppression readiness and warnings  
\- forecast accuracy tracking (forecast vs actual deltas when available)

\---

\#\# Call Sequence

\#\#\# Phase A: Onboarding, before dashboard exists

\#\#\#\# Call A1: Widget and dashboard blueprint selection  
When:  
\- After onboarding questionnaire is submitted  
\- Before first dashboard render

Purpose:  
\- Choose a small set of widgets that match goals and sophistication level  
\- Propose a layout template for simplified or enterprise UX  
\- Decide which sections should be collapsed, expanded, or hidden initially

Inputs:  
\- Business Context (required)  
\- Data Inventory (optional if no connections yet)  
\- Feature tier (simplified or enterprise)

Output:  
\- Widget blueprint (widget types, default filters)  
\- Layout template id, section ordering  
\- Copy tone style for the org (simple, detailed)

\#\#\#\# Call A2: Data source and metric priority plan  
When:  
\- Immediately after A1  
\- Also when user has no connections or only one connection

Purpose:  
\- Recommend what to connect next and why  
\- Identify the minimum viable data needed for reliable forecasts  
\- Produce an ordered checklist of connections

Inputs:  
\- Business Context  
\- Current connections and readiness flags  
\- Any known tool limitations (budget, privacy)

Output:  
\- Prioritized connection plan  
\- Explanation text that sets expectations  
\- Suggested metrics to track first (for each connected source)

\---

\#\#\# Phase B: After data upload or API ingestion, before generating recommendations

\#\#\#\# Deterministic step B0: Compute analytics  
When:  
\- After ingestion completes successfully  
\- Before any LLM call that references numeric outputs

Purpose:  
\- Generate factual forecast inputs and scoring artifacts  
\- Produce warnings and confidence signals

Outputs:  
\- Forecast artifacts per platform  
\- Cross-platform scores and ranks  
\- Data sufficiency and suppression flags

No LLM call here.

\---

\#\#\# Phase C: Recommendations and report generation

\#\#\#\# Call C1: Recommendation narrative and trust explanations  
When:  
\- After B0 completes  
\- When user views report, downloads PDF, or opens the dashboard insights

Purpose:  
\- Translate deterministic outputs into plain language  
\- Explain why platform A is recommended over platform B  
\- Explicitly label what is based on user data vs industry benchmarks  
\- Provide warnings when data is insufficient

Inputs:  
\- Deterministic analytics artifacts (required)  
\- Business Context (required)  
\- Output audience style (SMB simplified or enterprise)

Output:  
\- Recommendation summaries per platform  
\- Confidence explanation (what drove confidence up or down)  
\- Warnings and next steps  
\- Disclaimers about projections

\#\#\#\# Optional Call C2: Recommendation sanity check and refinement  
When:  
\- Only if enabled by feature flag (LLM\_SANITY\_CHECK=true)  
\- After C1, before final display  
\- Also useful for enterprise mode or analyst workflow

Purpose:  
\- Ask the LLM to spot inconsistencies or missing caveats in the narrative  
\- Suggest a better ordering of recommendations for user clarity  
\- Never change numeric scores; only adjust explanation, warnings, and presentation

Inputs:  
\- Same as C1 plus the drafted narrative from C1

Output:  
\- Revised narrative, revised warnings, improved phrasing  
\- A list of suggested UI callouts (non-numeric)

Guardrail:  
\- If C2 conflicts with deterministic ranking, keep ranking unchanged and only update language.

\---

\#\#\# Phase D: Ongoing model adaptability

\#\#\#\# Deterministic step D0: Forecast vs actual tracking  
When:  
\- On scheduled job, nightly or weekly  
\- When new period actuals are available

Purpose:  
\- Compute error metrics per platform and per KPI  
\- Adjust future confidence scores deterministically

Outputs:  
\- accuracy metrics, trend deltas  
\- confidence adjustment factors

\#\#\#\# Call D1: Optional “What changed?” insight note  
When:  
\- After D0  
\- Shown as a small dashboard note or emailed summary

Purpose:  
\- Summarize forecast performance and suggest adjustments  
\- Provide a plain-language explanation of confidence movement

Inputs:  
\- accuracy artifacts  
\- updated deterministic confidence

Output:  
\- short summary note with action steps

\---

\#\# Failure and Retry Rules

\- If onboarding calls fail: fall back to default widget template and default connection plan.  
\- If C1 fails: show deterministic recommendations without narrative; display a brief message.  
\- If any call returns invalid schema: retry once with a stricter prompt; then fall back.  
\- Log all call attempts with request\_id, org\_id, purpose, model name, tokens, latency.

\---

\#\# Cost Controls

\- Cache A1 and A2 per org until questionnaire changes.  
\- Cache C1 per report snapshot\_id.  
\- Keep prompts small by referencing only summarized artifacts.  
\- For enterprise mode, allow longer narrative only on export or “Explain more” click.

\---

\#\# Security and Privacy

\- Never send raw CSV rows to the LLM.  
\- Send only aggregated metrics and truncated examples of text fields.  
\- Redact emails, phone numbers, and URLs unless explicitly needed.  
\- Use allowlisted fields for all LLM payloads.

---

## **`llm.contracts.ts`**

/\* llm.contracts.ts  
   Contracts for all FunnelLift LLM calls.  
   Keep these payloads small; do not send raw row-level data.  
\*/

export type AudienceTier \= "simplified" | "enterprise";

export type LlmCallPurpose \=  
  | "onboarding.widgets"  
  | "onboarding.data\_priority"  
  | "recommendations.narrative"  
  | "recommendations.sanity\_check"  
  | "accuracy.summary\_note";

export interface LlmCallMeta {  
  request\_id: string;        // uuid  
  org\_id: string;  
  user\_id?: string;  
  tier: AudienceTier;  
  purpose: LlmCallPurpose;  
  created\_at\_iso: string;    // ISO timestamp  
}

export interface BusinessContextInput {  
  org\_display\_name?: string;  
  industry\_tags?: string\[\];  
  geo?: {  
    country?: string;  
    region?: string;  
    city?: string;  
    service\_scope?: "local" | "state" | "national" | "global";  
  };  
  goals?: Array\<  
    | "lead\_generation"  
    | "ecommerce\_sales"  
    | "booked\_calls"  
    | "brand\_awareness"  
    | "store\_visits"  
    | "pipeline\_growth"  
  \>;  
  target\_customer?: {  
    segment?: "b2b" | "b2c" | "mixed";  
    avg\_deal\_size\_usd?: number;  
  };  
  constraints?: {  
    budget\_band?: "low" | "medium" | "high";  
    time\_horizon\_days?: number;  
    privacy\_limitations?: boolean;  
    limited\_data?: boolean;  
  };  
  preferences?: {  
    wants\_simple\_explanations?: boolean;  
    primary\_kpis?: string\[\];  
  };  
}

export interface ConnectionInventoryInput {  
  connected\_sources: Array\<{  
    source:  
      | "google\_ads"  
      | "meta\_ads"  
      | "linkedin\_ads"  
      | "tiktok\_ads"  
      | "ga4"  
      | "gsc"  
      | "shopify"  
      | "hubspot"  
      | "salesforce"  
      | "stripe"  
      | "google\_business\_profile"  
      | "other";  
    connected: boolean;  
    days\_of\_history?: number;  
    readiness?: {  
      has\_cost?: boolean;  
      has\_clicks?: boolean;  
      has\_conversions?: boolean;  
      has\_revenue?: boolean;  
      has\_leads?: boolean;  
    };  
  }\>;  
}

export interface DeterministicForecastArtifact {  
  platform: string; // "Meta", "Google", etc  
  kpis: {  
    spend: number;  
    impressions?: number;  
    clicks?: number;  
    conversions: number;  
    cpa?: number;  
    roas?: number;  
  };  
  horizon\_days: number;  
  confidence: number; // 0 to 1, deterministic  
  confidence\_band?: {  
    low: number;   // optional generic band indicator, can represent conversions low  
    high: number;  // optional  
  };  
}

export interface DeterministicRecommendationArtifact {  
  platform: string;  
  rank: number;  
  score: number; // 0 to 1, deterministic  
  confidence: number; // 0 to 1  
  basis: "user\_data" | "industry\_benchmark" | "mixed";  
  deltas?: {  
    cpa\_vs\_industry\_pct?: number;  // negative is better  
    roas\_vs\_industry\_pct?: number; // positive is better  
  };  
  warnings?: string\[\];  
}

export interface LlmWidgetBlueprintRequest {  
  meta: LlmCallMeta;  
  business: BusinessContextInput;  
  connections?: ConnectionInventoryInput;  
}

export interface WidgetSpec {  
  id: string; // stable id, slug-like  
  type:  
    | "kpi\_strip"  
    | "trend\_line"  
    | "platform\_recs"  
    | "geo\_map"  
    | "funnel\_overview"  
    | "top\_campaigns"  
    | "audience\_insights"  
    | "forecast\_card"  
    | "warnings\_panel"  
    | "analyst\_notes"  
    | "custom";  
  title: string;  
  description?: string;  
  default\_filters?: Record\<string, string | number | boolean\>;  
  importance: "high" | "medium" | "low";  
}

export interface LlmWidgetBlueprintResponse {  
  layout\_template\_id: string; // e.g. "smb\_1col\_v1"  
  widgets: WidgetSpec\[\];  
  ui\_tone: "plain" | "balanced" | "analyst";  
  next\_steps?: string\[\];  
}

export interface LlmDataPriorityRequest {  
  meta: LlmCallMeta;  
  business: BusinessContextInput;  
  connections: ConnectionInventoryInput;  
}

export interface DataPriorityItem {  
  source: string;  
  priority: number; // 1..N  
  why: string;  
  minimum\_data\_needed?: {  
    days?: number;  
    clicks?: number;  
    conversions?: number;  
    spend\_usd?: number;  
  };  
  setup\_steps?: string\[\];  
}

export interface LlmDataPriorityResponse {  
  priorities: DataPriorityItem\[\];  
  notes\_for\_user: string\[\];  
}

export interface LlmRecommendationNarrativeRequest {  
  meta: LlmCallMeta;  
  business: BusinessContextInput;  
  forecasts: DeterministicForecastArtifact\[\];  
  recommendations: DeterministicRecommendationArtifact\[\];  
  global\_warnings?: string\[\];  
}

export interface RecommendationNarrativeItem {  
  platform: string;  
  headline: string;  
  summary: string;  
  why: string\[\];  
  confidence\_explanation: string;  
  disclaimers: string\[\];  
  suggested\_actions: string\[\];  
  badges: Array\<"your\_data" | "industry\_informed" | "low\_confidence" | "recommended" | "caution"\>;  
}

export interface LlmRecommendationNarrativeResponse {  
  intro: string;  
  items: RecommendationNarrativeItem\[\];  
  closing: string;  
}

export interface LlmSanityCheckRequest {  
  meta: LlmCallMeta;  
  drafted\_narrative: LlmRecommendationNarrativeResponse;  
  recommendations: DeterministicRecommendationArtifact\[\];  
}

export interface LlmSanityCheckResponse {  
  revised\_narrative: LlmRecommendationNarrativeResponse;  
  issues\_found: string\[\];  
  ui\_callouts?: string\[\];  
}

export interface LlmAccuracySummaryRequest {  
  meta: LlmCallMeta;  
  business: BusinessContextInput;  
  accuracy: {  
    platform: string;  
    horizon\_days: number;  
    mape?: number;  
    mae?: number;  
    rmse?: number;  
    bias\_pct?: number;  
  }\[\];  
}

export interface LlmAccuracySummaryResponse {  
  note: string;  
  action\_items: string\[\];  
}

export type LlmRequest \=  
  | LlmWidgetBlueprintRequest  
  | LlmDataPriorityRequest  
  | LlmRecommendationNarrativeRequest  
  | LlmSanityCheckRequest  
  | LlmAccuracySummaryRequest;

export type LlmResponse \=  
  | LlmWidgetBlueprintResponse  
  | LlmDataPriorityResponse  
  | LlmRecommendationNarrativeResponse  
  | LlmSanityCheckResponse  
  | LlmAccuracySummaryResponse;

---

## **`llm.orchestrator.ts`**

/\* llm.orchestrator.ts  
   Central orchestrator for FunnelLift LLM calls.  
   This file assumes you have an LLM client already, or you can stub callModel().  
\*/

import {  
  AudienceTier,  
  BusinessContextInput,  
  ConnectionInventoryInput,  
  DeterministicForecastArtifact,  
  DeterministicRecommendationArtifact,  
  LlmCallMeta,  
  LlmRecommendationNarrativeRequest,  
  LlmRecommendationNarrativeResponse,  
  LlmSanityCheckRequest,  
  LlmSanityCheckResponse,  
  LlmWidgetBlueprintRequest,  
  LlmWidgetBlueprintResponse,  
  LlmDataPriorityRequest,  
  LlmDataPriorityResponse,  
  LlmAccuracySummaryRequest,  
  LlmAccuracySummaryResponse,  
} from "./llm.contracts";

export interface OrchestratorConfig {  
  enableSanityCheck: boolean;  
  model: string; // e.g. "gpt-4.1-mini" or your chosen model id  
  maxRetries: number; // typically 1  
}

export interface LlmClient {  
  callModel\<TResponse\>(args: {  
    model: string;  
    purpose: string;  
    prompt: string;  
    jsonSchemaHint?: unknown;  
  }): Promise\<TResponse\>;  
}

export interface LlmOrchestratorDeps {  
  llm: LlmClient;  
  nowIso(): string;  
  makeRequestId(): string;  
  log(event: Record\<string, unknown\>): void;  
}

/\* \----------------------------  
   Prompt builders  
\----------------------------- \*/

function buildWidgetBlueprintPrompt(req: LlmWidgetBlueprintRequest): string {  
  return \[  
    "You are a product analyst designing a dashboard widget blueprint for FunnelLift.",  
    "Return JSON only, matching the expected response shape.",  
    "",  
    "Constraints:",  
    "- Choose a small set of widgets that match goals and sophistication.",  
    "- Keep simplified output very plain language.",  
    "- Do not invent integrations; only use connected\_sources if provided.",  
    "",  
    "Business context:",  
    JSON.stringify(req.business),  
    "",  
    "Connections (optional):",  
    JSON.stringify(req.connections ?? {}),  
    "",  
    "Output requirements:",  
    "- layout\_template\_id",  
    "- widgets: \[{id,type,title,description,default\_filters,importance}\]",  
    "- ui\_tone",  
    "- next\_steps (optional)",  
  \].join("\\n");  
}

function buildDataPriorityPrompt(req: LlmDataPriorityRequest): string {  
  return \[  
    "You are a data integration advisor for FunnelLift.",  
    "Return JSON only, matching the expected response shape.",  
    "",  
    "Goal:",  
    "Recommend what data sources and metrics the org should connect first to improve forecasting and recommendations.",  
    "",  
    "Business context:",  
    JSON.stringify(req.business),  
    "",  
    "Current connections:",  
    JSON.stringify(req.connections),  
    "",  
    "Rules:",  
    "- Provide an ordered list of priorities.",  
    "- Include minimum\_data\_needed thresholds (days, clicks, conversions, spend) when useful.",  
    "- Provide user-facing notes that set expectations for limited data.",  
  \].join("\\n");  
}

function buildRecommendationNarrativePrompt(req: LlmRecommendationNarrativeRequest): string {  
  return \[  
    "You are FunnelLift’s reporting assistant.",  
    "Return JSON only, matching the expected response shape.",  
    "",  
    "Purpose:",  
    "Explain deterministic forecasts and platform recommendations in an honest, trust-building way.",  
    "",  
    "Hard rules:",  
    "- Do not change ranking or numeric values.",  
    "- Always distinguish user data vs industry benchmarks.",  
    "- Add warnings when data is insufficient.",  
    "- Keep simplified tier plain language; enterprise tier can be detailed.",  
    "",  
    "Business context:",  
    JSON.stringify(req.business),  
    "",  
    "Forecast artifacts (deterministic):",  
    JSON.stringify(req.forecasts),  
    "",  
    "Recommendation artifacts (deterministic):",  
    JSON.stringify(req.recommendations),  
    "",  
    "Global warnings (optional):",  
    JSON.stringify(req.global\_warnings ?? \[\]),  
    "",  
    "Output format:",  
    "- intro",  
    "- items: \[{platform,headline,summary,why\[\],confidence\_explanation,disclaimers\[\],suggested\_actions\[\],badges\[\]}\]",  
    "- closing",  
  \].join("\\n");  
}

function buildSanityCheckPrompt(req: LlmSanityCheckRequest): string {  
  return \[  
    "You are reviewing a drafted FunnelLift narrative for clarity, missing caveats, and contradictions.",  
    "Return JSON only, matching the expected response shape.",  
    "",  
    "Rules:",  
    "- You may rewrite wording, reorder explanations, and add caveats.",  
    "- You must not change deterministic ranking or numeric scores.",  
    "- If you find conflicts, keep deterministic ranking and add clarifying text.",  
    "",  
    "Deterministic recommendations:",  
    JSON.stringify(req.recommendations),  
    "",  
    "Drafted narrative:",  
    JSON.stringify(req.drafted\_narrative),  
    "",  
    "Output:",  
    "- revised\_narrative (same shape as input narrative)",  
    "- issues\_found\[\]",  
    "- ui\_callouts\[\] (optional)",  
  \].join("\\n");  
}

function buildAccuracySummaryPrompt(req: LlmAccuracySummaryRequest): string {  
  return \[  
    "You are FunnelLift’s accuracy tracking assistant.",  
    "Return JSON only, matching the expected response shape.",  
    "",  
    "Task:",  
    "Summarize forecast accuracy and suggest next actions. Keep it short and clear.",  
    "",  
    "Business context:",  
    JSON.stringify(req.business),  
    "",  
    "Accuracy metrics:",  
    JSON.stringify(req.accuracy),  
    "",  
    "Output:",  
    "- note",  
    "- action\_items\[\]",  
  \].join("\\n");  
}

/\* \----------------------------  
   Orchestrator  
\----------------------------- \*/

export class LlmOrchestrator {  
  private cfg: OrchestratorConfig;  
  private deps: LlmOrchestratorDeps;

  constructor(cfg: OrchestratorConfig, deps: LlmOrchestratorDeps) {  
    this.cfg \= cfg;  
    this.deps \= deps;  
  }

  private makeMeta(args: {  
    org\_id: string;  
    user\_id?: string;  
    tier: AudienceTier;  
    purpose: LlmCallMeta\["purpose"\];  
  }): LlmCallMeta {  
    return {  
      request\_id: this.deps.makeRequestId(),  
      org\_id: args.org\_id,  
      user\_id: args.user\_id,  
      tier: args.tier,  
      purpose: args.purpose,  
      created\_at\_iso: this.deps.nowIso(),  
    };  
  }

  private async withRetry\<T\>(fn: () \=\> Promise\<T\>, purpose: string): Promise\<T\> {  
    const max \= Math.max(0, this.cfg.maxRetries);  
    let attempt \= 0;  
    let lastErr: unknown;

    while (attempt \<= max) {  
      try {  
        return await fn();  
      } catch (err) {  
        lastErr \= err;  
        this.deps.log({ level: "error", purpose, attempt, err: String(err) });  
        attempt \+= 1;  
      }  
    }

    throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));  
  }

  /\* Phase A1 \*/  
  async getWidgetBlueprint(args: {  
    org\_id: string;  
    user\_id?: string;  
    tier: AudienceTier;  
    business: BusinessContextInput;  
    connections?: ConnectionInventoryInput;  
  }): Promise\<LlmWidgetBlueprintResponse\> {  
    const meta \= this.makeMeta({  
      org\_id: args.org\_id,  
      user\_id: args.user\_id,  
      tier: args.tier,  
      purpose: "onboarding.widgets",  
    });

    const req: LlmWidgetBlueprintRequest \= { meta, business: args.business, connections: args.connections };  
    const prompt \= buildWidgetBlueprintPrompt(req);

    return this.withRetry(async () \=\> {  
      this.deps.log({ level: "info", purpose: meta.purpose, request\_id: meta.request\_id });  
      return this.deps.llm.callModel\<LlmWidgetBlueprintResponse\>({  
        model: this.cfg.model,  
        purpose: meta.purpose,  
        prompt,  
      });  
    }, meta.purpose);  
  }

  /\* Phase A2 \*/  
  async getDataPriorityPlan(args: {  
    org\_id: string;  
    user\_id?: string;  
    tier: AudienceTier;  
    business: BusinessContextInput;  
    connections: ConnectionInventoryInput;  
  }): Promise\<LlmDataPriorityResponse\> {  
    const meta \= this.makeMeta({  
      org\_id: args.org\_id,  
      user\_id: args.user\_id,  
      tier: args.tier,  
      purpose: "onboarding.data\_priority",  
    });

    const req: LlmDataPriorityRequest \= { meta, business: args.business, connections: args.connections };  
    const prompt \= buildDataPriorityPrompt(req);

    return this.withRetry(async () \=\> {  
      this.deps.log({ level: "info", purpose: meta.purpose, request\_id: meta.request\_id });  
      return this.deps.llm.callModel\<LlmDataPriorityResponse\>({  
        model: this.cfg.model,  
        purpose: meta.purpose,  
        prompt,  
      });  
    }, meta.purpose);  
  }

  /\* Phase C1 and optional C2 \*/  
  async getRecommendationNarrative(args: {  
    org\_id: string;  
    user\_id?: string;  
    tier: AudienceTier;  
    business: BusinessContextInput;  
    forecasts: DeterministicForecastArtifact\[\];  
    recommendations: DeterministicRecommendationArtifact\[\];  
    global\_warnings?: string\[\];  
  }): Promise\<LlmRecommendationNarrativeResponse\> {  
    const meta \= this.makeMeta({  
      org\_id: args.org\_id,  
      user\_id: args.user\_id,  
      tier: args.tier,  
      purpose: "recommendations.narrative",  
    });

    const req: LlmRecommendationNarrativeRequest \= {  
      meta,  
      business: args.business,  
      forecasts: args.forecasts,  
      recommendations: args.recommendations,  
      global\_warnings: args.global\_warnings,  
    };

    const prompt \= buildRecommendationNarrativePrompt(req);

    const drafted \= await this.withRetry(async () \=\> {  
      this.deps.log({ level: "info", purpose: meta.purpose, request\_id: meta.request\_id });  
      return this.deps.llm.callModel\<LlmRecommendationNarrativeResponse\>({  
        model: this.cfg.model,  
        purpose: meta.purpose,  
        prompt,  
      });  
    }, meta.purpose);

    if (\!this.cfg.enableSanityCheck) return drafted;

    const meta2 \= this.makeMeta({  
      org\_id: args.org\_id,  
      user\_id: args.user\_id,  
      tier: args.tier,  
      purpose: "recommendations.sanity\_check",  
    });

    const sanityReq: LlmSanityCheckRequest \= {  
      meta: meta2,  
      drafted\_narrative: drafted,  
      recommendations: args.recommendations,  
    };

    const sanityPrompt \= buildSanityCheckPrompt(sanityReq);

    const sanity \= await this.withRetry(async () \=\> {  
      this.deps.log({ level: "info", purpose: meta2.purpose, request\_id: meta2.request\_id });  
      return this.deps.llm.callModel\<LlmSanityCheckResponse\>({  
        model: this.cfg.model,  
        purpose: meta2.purpose,  
        prompt: sanityPrompt,  
      });  
    }, meta2.purpose);

    return sanity.revised\_narrative;  
  }

  /\* Phase D1 \*/  
  async getAccuracySummaryNote(args: {  
    org\_id: string;  
    user\_id?: string;  
    tier: AudienceTier;  
    business: BusinessContextInput;  
    accuracy: LlmAccuracySummaryRequest\["accuracy"\];  
  }): Promise\<LlmAccuracySummaryResponse\> {  
    const meta \= this.makeMeta({  
      org\_id: args.org\_id,  
      user\_id: args.user\_id,  
      tier: args.tier,  
      purpose: "accuracy.summary\_note",  
    });

    const req: LlmAccuracySummaryRequest \= { meta, business: args.business, accuracy: args.accuracy };  
    const prompt \= buildAccuracySummaryPrompt(req);

    return this.withRetry(async () \=\> {  
      this.deps.log({ level: "info", purpose: meta.purpose, request\_id: meta.request\_id });  
      return this.deps.llm.callModel\<LlmAccuracySummaryResponse\>({  
        model: this.cfg.model,  
        purpose: meta.purpose,  
        prompt,  
      });  
    }, meta.purpose);  
  }  
}

---

# **Answers to your question about the “companion file”**

Yes. This response includes the companion file you asked for earlier: the **contracts file**, provided as `llm.contracts.ts`.

---

If you want, I can also add:

* a small `llm.schemas.ts` JSON-schema map to validate LLM outputs at runtime  
* a `llm.cache.ts` helper (org questionnaire cache, snapshot cache)  
* an example `callModel` implementation for OpenAI responses that forces JSON mode

No, my last response did **not** include the companion file. Below are the two deliverables you asked for, plus the **orchestrator TS**, and then the **schema map \+ cache helper**.

---

# **`LLM_Call_Flow.md`**

\# FunnelLift LLM Call Flow

\#\# Goals  
Use multiple LLM calls to:  
1\. Recommend an initial dashboard layout and widget set based on onboarding inputs (industry, goals, constraints).  
2\. Recommend which data sources and metrics are most valuable to connect first.  
3\. Produce narrative explanations for forecasts and platform recommendations.  
4\. Run a lightweight guardrail pass to prevent overconfident or misleading claims.

Key rules:  
\- Always distinguish "Your data" vs "Industry data".  
\- Always attach a confidence label and sufficiency warnings.  
\- Prefer deterministic math and rules for scoring; use LLM for explanation, synthesis, and user-facing framing.

\---

\#\# Call Overview

\#\#\# Call A: Onboarding Widget Plan  
\*\*When\*\*  
\- After onboarding questionnaire submission.  
\- When user edits their goals/primary outcomes.  
\- When org changes industry / geo.

\*\*Inputs\*\*  
\- Onboarding answers (industry, geo, budget range, objective, funnel stage, sales cycle).  
\- Connected data sources list (none yet, partial, or full).  
\- Any existing org profile (if returning user).  
\- UI constraints: "Simplified" vs "Enterprise".

\*\*Outputs\*\*  
\- \`dashboard\_plan\`: widgets, order, titles, default time ranges, primary KPIs.  
\- \`data\_priorities\`: which data sources to connect next and why.  
\- \`disclaimers\`: what is unknown and what to do next.

\*\*Caching\*\*  
\- Cache keyed by \`orgId \+ onboardingHash \+ mode \+ appVersion\`.  
\- TTL: 7 days; invalidate on onboarding edit or new source connection.

\---

\#\#\# Call B: Data Value Prioritization (Connections Guidance)  
\*\*When\*\*  
\- After Call A, if user has \< N connections (e.g., fewer than 2 sources).  
\- When user opens "Connect sources" page.  
\- When external signals available (industry signals, trends).

\*\*Inputs\*\*  
\- Onboarding answers \+ current connections status.  
\- Industry signals availability flag (public sources vs paid).  
\- Feature flags (what integrations exist).

\*\*Outputs\*\*  
\- \`recommended\_connections\`: ordered list with 1–2 sentence reasons each.  
\- \`metric\_focus\`: top 3 metrics per connection to start with (SMB friendly).

\*\*Caching\*\*  
\- Cache keyed by \`orgId \+ connectionsStateHash \+ mode \+ appVersion\`.  
\- TTL: 24 hours; invalidate on successful connect/disconnect.

\---

\#\#\# Call C: Forecast Narrative (Explain the Forecast)  
\*\*When\*\*  
\- After forecasts are computed for any platform.  
\- When user switches time horizon or scenario.

\*\*Inputs\*\*  
\- Forecast outputs (numeric) from deterministic engine.  
\- Confidence score \+ uncertainty bands.  
\- Sufficiency warnings (low clicks, low conversions, short history).  
\- Seasonality notes (if applied).

\*\*Outputs\*\*  
\- \`forecast\_summary\`: plain-language 4–8 bullets.  
\- \`what\_changed\`: drivers compared to last period.  
\- \`warnings\`: explicit "do not trust" notes when thresholds not met.  
\- \`next\_actions\`: 2–3 suggestions tied to data.

\*\*Caching\*\*  
\- Cache keyed by \`orgId \+ forecastRunId \+ mode \+ locale\`.  
\- TTL: 30 minutes (or until new data ingest).

\---

\#\#\# Call D: Platform Recommendation Narrative (Why this platform)  
\*\*When\*\*  
\- After platform comparator ranks platforms.  
\- When user asks "Where should I invest next?"

\*\*Inputs\*\*  
\- Ranked platforms with scores, deltas, reasons (math-derived).  
\- Industry benchmarks and whether used.  
\- Budget constraints and objective.

\*\*Outputs\*\*  
\- \`recommendation\_cards\`: 1–3 SMB cards or enterprise table notes.  
\- \`allocation\_suggestion\`: conservative budget shift guidance (optional).  
\- \`confidence\_labeling\`: show "Your Data", "Industry", "Mixed".

\*\*Caching\*\*  
\- Cache keyed by \`orgId \+ comparatorRunId \+ mode \+ locale\`.  
\- TTL: 30 minutes.

\---

\#\#\# Call E: Guardrail / Compliance Pass (Lightweight)  
\*\*When\*\*  
\- After Call C and Call D, before rendering text to user.  
\- Only if confidence is low, or if zero leads / low volume conditions trigger warnings.

\*\*Inputs\*\*  
\- Draft narrative from Call C and D.  
\- Raw stats and sufficiency flags.  
\- Allowed claim policy (no absolutes, must label projections).

\*\*Outputs\*\*  
\- \`safe\_copy\`: revised narrative with softened language and correct labeling.  
\- \`violations\`: list of any claims that were too strong or unsupported.

\*\*Caching\*\*  
\- Cache keyed by \`orgId \+ contentHash \+ policyVersion\`.  
\- TTL: 5 minutes.

\---

\#\# Suggested Thresholds (Data Sufficiency)  
Used by deterministic pipeline; surfaced in narratives:

\- Clicks \< 200 → warn CVR unstable; limit strong claims.  
\- Conversions \< 15 → forecast interval widens; “low confidence”.  
\- History \< 30 days → “insufficient history”; rely on industry baseline if available.  
\- Zero leads → replace with “Gathering data” and show checklist.

\---

\#\# Failure Modes \+ Fallbacks  
\- LLM timeout: use template-based copy with placeholders.  
\- Missing industry data: omit industry claims; explicitly say unavailable.  
\- Token budget: degrade to 1-card summary for SMB.

\---

\#\# Logging / Telemetry  
Log the following for each call:  
\- \`callType\`, \`orgId\`, \`mode\`, \`latencyMs\`, \`cacheHit\`, \`promptVersion\`, \`model\`, \`tokensIn\`, \`tokensOut\`, \`errorCode\`.  
\- Store only redacted inputs; never log raw PII or API keys.

---

# **`LLM_Contracts.ts`**

/\* LLM\_Contracts.ts  
   Single source of truth for all orchestrated LLM calls.  
\*/

export type AppMode \= "simplified" | "enterprise";

export type LlmCallType \=  
  | "onboarding\_widget\_plan"  
  | "data\_value\_prioritization"  
  | "forecast\_narrative"  
  | "platform\_recommendation\_narrative"  
  | "guardrail\_pass";

export interface OrgContext {  
  orgId: string;  
  mode: AppMode;  
  locale?: string; // e.g. "en-US"  
  timezone?: string; // e.g. "America/Denver"  
  appVersion: string; // for cache invalidation/prompt versions  
}

export interface OnboardingAnswers {  
  industry: string; // e.g. "Home Services"  
  geo?: string; // e.g. "US-CO" or "United States"  
  goals: string\[\]; // e.g. \["lead\_generation", "lower\_cpa"\]  
  budgetRange?: "low" | "mid" | "high" | string;  
  primaryPlatformInterest?: string\[\]; // e.g. \["google", "meta"\]  
  salesCycle?: "short" | "mid" | "long" | string;  
  funnelStage?: "awareness" | "consideration" | "conversion" | string;  
  notes?: string;  
}

export interface ConnectionState {  
  connected: Array\<{  
    source: string; // "google\_ads" | "meta\_ads" | "ga4" | etc.  
    status: "connected" | "error" | "pending";  
    lastSyncAt?: string;  
  }\>;  
}

export interface ForecastMetrics {  
  spend: number;  
  impressions?: number;  
  clicks?: number;  
  conversions?: number;  
  cvr?: number; // 0-1  
  cpa?: number;  
  roas?: number;  
}

export interface ForecastResult {  
  platform: string; // "google" | "meta" | "linkedin" | ...  
  horizonDays: number;  
  forecast: ForecastMetrics;  
  interval?: {  
    // uncertainty bands if available  
    low: Partial\<ForecastMetrics\>;  
    high: Partial\<ForecastMetrics\>;  
  };  
  confidence: number; // 0..1  
  sufficiencyFlags: string\[\]; // e.g. \["LOW\_CLICKS", "SHORT\_HISTORY"\]  
  seasonalityApplied?: boolean;  
}

export interface ComparatorResult {  
  runId: string;  
  ranked: Array\<{  
    platform: string;  
    score: number; // 0..1 normalized  
    rank: number;  
    confidence: number; // 0..1  
    basis: "your\_data" | "industry" | "mixed";  
    forecast: ForecastMetrics;  
    industryDelta?: string; // e.g. "+18% conv/$"  
    reasonCodes: string\[\]; // machine-friendly reasons  
  }\>;  
  warnings: string\[\];  
}

/\* \---------- LLM Outputs \---------- \*/

export interface WidgetPlanOutput {  
  dashboard\_title: string;  
  widgets: Array\<{  
    id: string; // stable identifier e.g. "kpi\_strip", "trend\_line"  
    title: string;  
    description: string;  
    default\_time\_range: "7d" | "14d" | "30d" | "90d";  
    primary\_metrics: string\[\]; // e.g. \["spend", "conversions", "cpa"\]  
    data\_sources\_required: string\[\]; // e.g. \["google\_ads", "ga4"\]  
    priority: number; // 1..N  
  }\>;  
  data\_priorities: Array\<{  
    source: string;  
    why: string;  
    starter\_metrics: string\[\];  
  }\>;  
  disclaimers: string\[\];  
}

export interface DataValuePrioritizationOutput {  
  recommended\_connections: Array\<{  
    source: string;  
    why: string;  
    setup\_effort: "low" | "mid" | "high";  
  }\>;  
  metric\_focus: Array\<{  
    source: string;  
    top\_metrics: string\[\];  
    why: string;  
  }\>;  
  disclaimers: string\[\];  
}

export interface ForecastNarrativeOutput {  
  forecast\_summary\_bullets: string\[\];  
  what\_changed\_bullets: string\[\];  
  warnings: string\[\];  
  next\_actions: string\[\];  
}

export interface RecommendationNarrativeOutput {  
  recommendation\_cards: Array\<{  
    platform: string;  
    headline: string; // SMB-friendly  
    explanation: string; // short paragraph  
    confidence\_label: "high" | "medium" | "low";  
    basis\_label: "Your data" | "Industry data" | "Mixed";  
    warnings?: string\[\];  
  }\>;  
  allocation\_suggestion?: {  
    summary: string;  
    conservative\_shift\_pct?: number; // e.g. 10  
    caveats: string\[\];  
  };  
}

export interface GuardrailOutput {  
  safe\_copy: {  
    forecastNarrative?: ForecastNarrativeOutput;  
    recommendationNarrative?: RecommendationNarrativeOutput;  
  };  
  violations: Array\<{  
    type: "overclaim" | "missing\_label" | "insufficient\_data" | "other";  
    message: string;  
  }\>;  
}

/\* \---------- Orchestrator Call Inputs \---------- \*/

export interface OnboardingWidgetPlanInput {  
  org: OrgContext;  
  onboarding: OnboardingAnswers;  
  connections: ConnectionState;  
}

export interface DataValuePrioritizationInput {  
  org: OrgContext;  
  onboarding: OnboardingAnswers;  
  connections: ConnectionState;  
}

export interface ForecastNarrativeInput {  
  org: OrgContext;  
  forecastResults: ForecastResult\[\];  
}

export interface RecommendationNarrativeInput {  
  org: OrgContext;  
  comparator: ComparatorResult;  
}

export interface GuardrailPassInput {  
  org: OrgContext;  
  forecastNarrative?: ForecastNarrativeOutput;  
  recommendationNarrative?: RecommendationNarrativeOutput;  
  // supporting evidence for guardrails  
  forecastResults?: ForecastResult\[\];  
  comparator?: ComparatorResult;  
  policyVersion: string;  
}

---

# **`LLM_Orchestrator.ts`**

/\* LLM\_Orchestrator.ts  
   Coordinates multiple LLM calls with caching, versioning, and guardrails.  
\*/

import type {  
  OrgContext,  
  OnboardingWidgetPlanInput,  
  DataValuePrioritizationInput,  
  ForecastNarrativeInput,  
  RecommendationNarrativeInput,  
  GuardrailPassInput,  
  WidgetPlanOutput,  
  DataValuePrioritizationOutput,  
  ForecastNarrativeOutput,  
  RecommendationNarrativeOutput,  
  GuardrailOutput  
} from "./LLM\_Contracts";

import { buildPromptPayload } from "./LLM\_SchemaMap";  
import { cacheGetJson, cacheSetJson, stableHash } from "./LLM\_CacheHelper";

export interface LlmClient {  
  generateJson\<T\>(args: {  
    callType: string;  
    promptVersion: string;  
    model: string;  
    payload: unknown;  
    maxTokens?: number;  
  }): Promise\<T\>;  
}

export interface OrchestratorConfig {  
  model: string;  
  promptVersions: Record\<string, string\>; // callType \-\> version  
  policyVersion: string;  
}

export class LlmOrchestrator {  
  constructor(  
    private llm: LlmClient,  
    private cfg: OrchestratorConfig  
  ) {}

  private pv(callType: string) {  
    return this.cfg.promptVersions\[callType\] ?? "v1";  
  }

  async onboardingWidgetPlan(input: OnboardingWidgetPlanInput): Promise\<WidgetPlanOutput\> {  
    const callType \= "onboarding\_widget\_plan";  
    const promptVersion \= this.pv(callType);

    const payload \= buildPromptPayload(callType, input);  
    const cacheKey \= this.makeCacheKey(input.org, callType, promptVersion, payload, 7);

    const hit \= await cacheGetJson\<WidgetPlanOutput\>(cacheKey);  
    if (hit) return hit;

    const out \= await this.llm.generateJson\<WidgetPlanOutput\>({  
      callType,  
      promptVersion,  
      model: this.cfg.model,  
      payload,  
      maxTokens: 1400  
    });

    await cacheSetJson(cacheKey, out, 60 \* 60 \* 24 \* 7);  
    return out;  
  }

  async dataValuePrioritization(input: DataValuePrioritizationInput): Promise\<DataValuePrioritizationOutput\> {  
    const callType \= "data\_value\_prioritization";  
    const promptVersion \= this.pv(callType);

    const payload \= buildPromptPayload(callType, input);  
    const cacheKey \= this.makeCacheKey(input.org, callType, promptVersion, payload, 1);

    const hit \= await cacheGetJson\<DataValuePrioritizationOutput\>(cacheKey);  
    if (hit) return hit;

    const out \= await this.llm.generateJson\<DataValuePrioritizationOutput\>({  
      callType,  
      promptVersion,  
      model: this.cfg.model,  
      payload,  
      maxTokens: 1200  
    });

    await cacheSetJson(cacheKey, out, 60 \* 60 \* 24);  
    return out;  
  }

  async forecastNarrative(input: ForecastNarrativeInput): Promise\<ForecastNarrativeOutput\> {  
    const callType \= "forecast\_narrative";  
    const promptVersion \= this.pv(callType);

    const payload \= buildPromptPayload(callType, input);  
    const cacheKey \= this.makeCacheKey(input.org, callType, promptVersion, payload, 0.02);

    const hit \= await cacheGetJson\<ForecastNarrativeOutput\>(cacheKey);  
    if (hit) return hit;

    const out \= await this.llm.generateJson\<ForecastNarrativeOutput\>({  
      callType,  
      promptVersion,  
      model: this.cfg.model,  
      payload,  
      maxTokens: 900  
    });

    await cacheSetJson(cacheKey, out, 60 \* 30);  
    return out;  
  }

  async platformRecommendationNarrative(  
    input: RecommendationNarrativeInput  
  ): Promise\<RecommendationNarrativeOutput\> {  
    const callType \= "platform\_recommendation\_narrative";  
    const promptVersion \= this.pv(callType);

    const payload \= buildPromptPayload(callType, input);  
    const cacheKey \= this.makeCacheKey(input.org, callType, promptVersion, payload, 0.02);

    const hit \= await cacheGetJson\<RecommendationNarrativeOutput\>(cacheKey);  
    if (hit) return hit;

    const out \= await this.llm.generateJson\<RecommendationNarrativeOutput\>({  
      callType,  
      promptVersion,  
      model: this.cfg.model,  
      payload,  
      maxTokens: 1100  
    });

    await cacheSetJson(cacheKey, out, 60 \* 30);  
    return out;  
  }

  async guardrailPass(input: GuardrailPassInput): Promise\<GuardrailOutput\> {  
    const callType \= "guardrail\_pass";  
    const promptVersion \= this.pv(callType);

    const payload \= buildPromptPayload(callType, input);  
    const cacheKey \= this.makeCacheKey(input.org, callType, promptVersion, payload, 0.01);

    const hit \= await cacheGetJson\<GuardrailOutput\>(cacheKey);  
    if (hit) return hit;

    const out \= await this.llm.generateJson\<GuardrailOutput\>({  
      callType,  
      promptVersion,  
      model: this.cfg.model,  
      payload,  
      maxTokens: 900  
    });

    await cacheSetJson(cacheKey, out, 60 \* 5);  
    return out;  
  }

  /\* \---------- Helpers \---------- \*/

  private makeCacheKey(  
    org: OrgContext,  
    callType: string,  
    promptVersion: string,  
    payload: unknown,  
    ttlDays: number  
  ) {  
    const h \= stableHash(payload);  
    return \[  
      "llm",  
      org.orgId,  
      org.mode,  
      org.locale ?? "en-US",  
      callType,  
      promptVersion,  
      org.appVersion,  
      h,  
      \`ttl${ttlDays}\`  
    \].join(":");  
  }  
}

---

# **`LLM_SchemaMap.ts` and `LLM_CacheHelper.ts`**

## **`LLM_SchemaMap.ts`**

/\* LLM\_SchemaMap.ts  
   Maps orchestrator inputs into prompt payloads.  
   Keep this deterministic and minimal; no raw secrets.  
\*/

import type {  
  OnboardingWidgetPlanInput,  
  DataValuePrioritizationInput,  
  ForecastNarrativeInput,  
  RecommendationNarrativeInput,  
  GuardrailPassInput  
} from "./LLM\_Contracts";

export function buildPromptPayload(callType: string, input: unknown): unknown {  
  switch (callType) {  
    case "onboarding\_widget\_plan":  
      return mapOnboardingWidgetPlan(input as OnboardingWidgetPlanInput);

    case "data\_value\_prioritization":  
      return mapDataValuePrioritization(input as DataValuePrioritizationInput);

    case "forecast\_narrative":  
      return mapForecastNarrative(input as ForecastNarrativeInput);

    case "platform\_recommendation\_narrative":  
      return mapPlatformRecommendationNarrative(input as RecommendationNarrativeInput);

    case "guardrail\_pass":  
      return mapGuardrailPass(input as GuardrailPassInput);

    default:  
      throw new Error(\`Unknown callType: ${callType}\`);  
  }  
}

function mapOnboardingWidgetPlan(i: OnboardingWidgetPlanInput) {  
  return {  
    org: {  
      orgId: i.org.orgId,  
      mode: i.org.mode,  
      locale: i.org.locale ?? "en-US",  
      timezone: i.org.timezone  
    },  
    onboarding: i.onboarding,  
    connections: i.connections,  
    constraints: {  
      keepSimple: i.org.mode \=== "simplified",  
      maxWidgets: i.org.mode \=== "simplified" ? 6 : 12  
    }  
  };  
}

function mapDataValuePrioritization(i: DataValuePrioritizationInput) {  
  return {  
    org: {  
      orgId: i.org.orgId,  
      mode: i.org.mode,  
      locale: i.org.locale ?? "en-US"  
    },  
    onboarding: i.onboarding,  
    connections: i.connections  
  };  
}

function mapForecastNarrative(i: ForecastNarrativeInput) {  
  return {  
    org: {  
      orgId: i.org.orgId,  
      mode: i.org.mode,  
      locale: i.org.locale ?? "en-US"  
    },  
    forecasts: i.forecastResults.map(f \=\> ({  
      platform: f.platform,  
      horizonDays: f.horizonDays,  
      forecast: f.forecast,  
      interval: f.interval,  
      confidence: f.confidence,  
      sufficiencyFlags: f.sufficiencyFlags,  
      seasonalityApplied: f.seasonalityApplied ?? false  
    }))  
  };  
}

function mapPlatformRecommendationNarrative(i: RecommendationNarrativeInput) {  
  return {  
    org: {  
      orgId: i.org.orgId,  
      mode: i.org.mode,  
      locale: i.org.locale ?? "en-US"  
    },  
    ranked: i.comparator.ranked,  
    warnings: i.comparator.warnings  
  };  
}

function mapGuardrailPass(i: GuardrailPassInput) {  
  return {  
    org: {  
      orgId: i.org.orgId,  
      mode: i.org.mode,  
      locale: i.org.locale ?? "en-US"  
    },  
    policyVersion: i.policyVersion,  
    forecastNarrative: i.forecastNarrative,  
    recommendationNarrative: i.recommendationNarrative,  
    evidence: {  
      forecastResults: i.forecastResults,  
      comparator: i.comparator  
    }  
  };  
}

## **`LLM_CacheHelper.ts`**

/\* LLM\_CacheHelper.ts  
   Minimal cache helper with:  
   \- stable hashing for payload keys  
   \- in-memory cache for dev  
   \- pluggable KV for prod (Vercel KV, Upstash, Redis)  
\*/

import crypto from "crypto";

type CacheRecord \= { value: string; expiresAt: number };

const memoryCache \= new Map\<string, CacheRecord\>();

export function stableHash(payload: unknown): string {  
  // Deterministic stringify (simple approach). If you need stronger ordering guarantees,  
  // replace with a canonical JSON serializer.  
  const json \= JSON.stringify(payload, Object.keys(payload as any).sort());  
  return crypto.createHash("sha256").update(json).digest("hex").slice(0, 24);  
}

export async function cacheGetJson\<T\>(key: string): Promise\<T | null\> {  
  const rec \= memoryCache.get(key);  
  if (\!rec) return null;  
  if (Date.now() \> rec.expiresAt) {  
    memoryCache.delete(key);  
    return null;  
  }  
  return JSON.parse(rec.value) as T;  
}

export async function cacheSetJson(key: string, value: unknown, ttlSeconds: number): Promise\<void\> {  
  const expiresAt \= Date.now() \+ ttlSeconds \* 1000;  
  memoryCache.set(key, { value: JSON.stringify(value), expiresAt });  
}

/\*  
  Production KV drop-in:  
  \- Implement cacheGetJson/cacheSetJson using your KV of choice  
  \- Keep the same function signatures so orchestrator stays unchanged  
\*/

---

If you want, I can also add:

* **Prompt templates** (system \+ per-call instructions) with strict JSON schemas  
* A **single `runFullPipeline()`** method that executes Calls A → B → C → D → E based on user state (new user vs returning; low data vs enough data)

