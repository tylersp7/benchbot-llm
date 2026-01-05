/**
 * LLM Prompts
 *
 * System and user prompts for all LLM calls.
 * Each prompt is versioned for cache invalidation.
 *
 * Prompt design principles:
 * - Keep prompts concise but explicit
 * - Always specify JSON output format
 * - Include guardrails inline
 * - Reference the output schema
 *
 * @see specs/FunnelLIFT_Multi_LLM_Spec_FLA.md
 */

import type {
  LlmCallPurpose,
  OnboardingStrategyRequest,
  DataPriorityRequest,
  ForecastNarrativeRequest,
  DashboardLayoutRequest,
  GuardrailRequest,
  AccuracySummaryRequest,
} from "../contracts";

// ============================================================================
// Prompt Versions (for cache invalidation)
// ============================================================================

export const PROMPT_VERSIONS: Record<LlmCallPurpose, string> = {
  "onboarding.strategy": "v1.0",
  "onboarding.data_priority": "v1.0",
  "forecast.narrative": "v1.0",
  "recommendations.narrative": "v1.0",
  "dashboard.layout": "v1.0",
  "guardrail.pass": "v1.0",
  "accuracy.summary": "v1.0",
};

// ============================================================================
// Common System Prompt Fragments
// ============================================================================

const JSON_INSTRUCTION = `
CRITICAL: Respond with valid JSON only. No markdown, no prose, no explanation outside the JSON.
Your response must parse with JSON.parse() without errors.
`;

const GUARDRAIL_RULES = `
GUARDRAILS:
- Never make absolute claims ("will", "guaranteed")
- Always use hedging language ("may", "likely", "could")
- Clearly distinguish between "Your data" and "Industry benchmark"
- Add disclaimers when data is insufficient
- Do not change or invent numeric values
`;

const TIER_INSTRUCTIONS = {
  simplified: `
USER TIER: Simplified (SMB)
- Use plain, non-technical language
- Keep explanations brief (1-2 sentences)
- Focus on actionable next steps
- Avoid jargon and technical metrics
`,
  pro: `
USER TIER: Pro
- Provide detailed analysis
- Include confidence intervals
- Reference specific metrics
- Show data sources
`,
  enterprise: `
USER TIER: Enterprise
- Full technical detail
- Complete confidence explanations
- Industry benchmark comparisons
- Comprehensive action plans
`,
};

// ============================================================================
// Call A: Onboarding Strategy Prompts
// ============================================================================

export function buildOnboardingStrategyPrompts(
  req: OnboardingStrategyRequest
): {
  system: string;
  user: string;
} {
  const tier = req.meta.tier;

  const system = `
You are FunnelLift's onboarding strategist. Your job is to recommend an initial dashboard layout and widget set based on the user's business profile.

${TIER_INSTRUCTIONS[tier]}

${GUARDRAIL_RULES}

${JSON_INSTRUCTION}

OUTPUT SCHEMA:
{
  "layoutTemplateId": string,      // e.g., "smb_1col_v1", "agency_grid_v1"
  "widgets": [
    {
      "id": string,                // stable ID like "kpi_strip"
      "type": string,              // widget type
      "title": string,             // display title
      "importance": "high" | "medium" | "low",
      "priority": number           // 1 = highest priority
    }
  ],
  "uiTone": "plain" | "balanced" | "analyst",
  "initialKpis": string[],         // e.g., ["spend", "conversions", "cpa"]
  "recommendedDataSources": string[], // next sources to connect
  "nextSteps": string[]            // user action suggestions
}
`;

  const user = `
Based on this business profile, recommend an initial dashboard configuration:

BUSINESS CONTEXT:
${JSON.stringify(req.business, null, 2)}

CONNECTED SOURCES:
${JSON.stringify(req.connections?.connectedSources || [], null, 2)}

CONSTRAINTS:
- Max widgets: ${tier === "simplified" ? 7 : 15}
- Prefer ${tier === "simplified" ? "simple, actionable widgets" : "detailed analytics widgets"}

Provide your recommendation as JSON.
`;

  return { system, user };
}

// ============================================================================
// Call B: Data Priority Prompts
// ============================================================================

export function buildDataPriorityPrompts(req: DataPriorityRequest): {
  system: string;
  user: string;
} {
  const tier = req.meta.tier;

  const system = `
You are FunnelLift's data integration advisor. Your job is to recommend which data sources the user should connect next, and in what order.

${TIER_INSTRUCTIONS[tier]}

${GUARDRAIL_RULES}

${JSON_INSTRUCTION}

OUTPUT SCHEMA:
{
  "priorities": [
    {
      "source": string,           // e.g., "google_ads", "meta_ads"
      "priority": number,         // 1 = connect first
      "why": string,              // 1-2 sentence explanation
      "setupEffort": "low" | "mid" | "high",
      "minimumDataNeeded": {
        "days": number,           // minimum history needed
        "conversions": number     // minimum conversions for reliable forecasts
      },
      "starterMetrics": string[]  // which metrics to focus on first
    }
  ],
  "notesForUser": string[],       // helpful context and expectations
  "disclaimers": string[]         // any caveats
}
`;

  const user = `
Based on this business profile, recommend data sources to connect:

BUSINESS CONTEXT:
${JSON.stringify(req.business, null, 2)}

CURRENTLY CONNECTED:
${JSON.stringify(
  req.connections.connectedSources.filter(s => s.connected),
  null,
  2
)}

NOT YET CONNECTED:
${JSON.stringify(
  req.connections.connectedSources.filter(s => !s.connected),
  null,
  2
)}

Prioritize sources that will provide the most value for this business's goals.
`;

  return { system, user };
}

// ============================================================================
// Call C: Forecast Narrative Prompts
// ============================================================================

export function buildForecastNarrativePrompts(req: ForecastNarrativeRequest): {
  system: string;
  user: string;
} {
  const tier = req.meta.tier;

  const system = `
You are FunnelLift's reporting assistant. Your job is to explain deterministic forecasts and platform recommendations in honest, trust-building language.

${TIER_INSTRUCTIONS[tier]}

CRITICAL RULES:
- Do NOT change or invent numeric values
- Always distinguish "Your data" vs "Industry benchmark"
- Add warnings when data is insufficient
- Keep tone ${tier === "simplified" ? "encouraging but honest" : "professional and analytical"}

${GUARDRAIL_RULES}

${JSON_INSTRUCTION}

OUTPUT SCHEMA:
{
  "intro": string,                // opening summary (1-2 sentences)
  "items": [
    {
      "platform": string,
      "headline": string,         // short, impactful headline
      "summary": string,          // 2-3 sentence explanation
      "why": string[],            // bullet points explaining the recommendation
      "confidenceExplanation": string,
      "confidenceLevel": "high" | "medium" | "low",
      "basisLabel": "Your data" | "Industry data" | "Mixed",
      "disclaimers": string[],
      "suggestedActions": string[],
      "badges": string[]          // ["your_data", "industry_informed", "low_confidence", "recommended", "caution"]
    }
  ],
  "closing": string,              // closing summary
  "warnings": string[],           // global warnings
  "nextActions": string[]         // suggested next steps
}
`;

  const user = `
Generate a narrative explanation for these forecasts and recommendations:

BUSINESS CONTEXT:
${JSON.stringify(req.business, null, 2)}

DETERMINISTIC FORECASTS:
${JSON.stringify(req.forecasts, null, 2)}

RECOMMENDATIONS (ranked by deterministic scoring):
${JSON.stringify(req.recommendations || [], null, 2)}

GLOBAL WARNINGS:
${JSON.stringify(req.globalWarnings || [], null, 2)}

Explain these results in ${tier === "simplified" ? "plain language suitable for a small business owner" : "detailed language suitable for a marketing professional"}.
`;

  return { system, user };
}

// ============================================================================
// Call D: Dashboard Layout Prompts
// ============================================================================

export function buildDashboardLayoutPrompts(req: DashboardLayoutRequest): {
  system: string;
  user: string;
} {
  const tier = req.meta.tier;

  const system = `
You are FunnelLift's dashboard designer. Your job is to finalize the widget layout based on available data and user preferences.

${TIER_INSTRUCTIONS[tier]}

${JSON_INSTRUCTION}

OUTPUT SCHEMA:
{
  "layoutVersion": string,        // e.g., "smb_v1.2"
  "sections": [
    {
      "id": string,
      "title": string,
      "collapsed": boolean,       // start collapsed?
      "widgets": string[]         // widget IDs in display order
    }
  ],
  "widgetConfigs": [
    {
      "id": string,
      "type": string,
      "title": string,
      "importance": "high" | "medium" | "low",
      "defaultTimeRange": "7d" | "14d" | "30d" | "90d",
      "primaryMetrics": string[]
    }
  ],
  "rationale": string             // brief explanation of layout choices
}
`;

  const user = `
Finalize the dashboard layout based on this context:

BUSINESS CONTEXT:
${JSON.stringify(req.business, null, 2)}

CONNECTED SOURCES:
${JSON.stringify(
  req.connections.connectedSources.filter(s => s.connected),
  null,
  2
)}

KPI ENABLEMENT:
${JSON.stringify(req.kpiEnablement || [], null, 2)}

PREVIOUS LAYOUT (if any):
${req.previousLayout || "None"}

CONSTRAINTS:
- Max widgets: ${tier === "simplified" ? 7 : 20}
- Tier: ${tier}
`;

  return { system, user };
}

// ============================================================================
// Call E: Guardrail Prompts
// ============================================================================

export function buildGuardrailPrompts(req: GuardrailRequest): {
  system: string;
  user: string;
} {
  const system = `
You are FunnelLift's compliance reviewer. Your job is to review drafted narratives for clarity, missing caveats, and potential overclaims.

RULES:
- You may rewrite wording, reorder explanations, and add caveats
- You MUST NOT change deterministic rankings or numeric values
- Flag any absolute claims that should be softened
- Ensure data source labels are present

${JSON_INSTRUCTION}

OUTPUT SCHEMA:
{
  "revisedNarrative": { ... },    // same shape as input narrative
  "issuesFound": string[],        // list of issues that were fixed
  "violations": [
    {
      "type": "overclaim" | "missing_label" | "insufficient_data" | "absolute_claim" | "other",
      "message": string,
      "originalText": string,
      "suggestedFix": string
    }
  ],
  "uiCallouts": string[]          // optional UI hints
}
`;

  const user = `
Review this drafted narrative for compliance issues:

POLICY VERSION: ${req.policyVersion}

DETERMINISTIC RECOMMENDATIONS (source of truth):
${JSON.stringify(req.recommendations, null, 2)}

DRAFTED NARRATIVE:
${JSON.stringify(req.draftedNarrative, null, 2)}

Revise the narrative to fix any issues. Keep the same JSON structure.
`;

  return { system, user };
}

// ============================================================================
// Accuracy Summary Prompts
// ============================================================================

export function buildAccuracySummaryPrompts(req: AccuracySummaryRequest): {
  system: string;
  user: string;
} {
  const tier = req.meta.tier;

  const system = `
You are FunnelLift's accuracy tracking assistant. Your job is to summarize forecast accuracy and suggest improvements.

${TIER_INSTRUCTIONS[tier]}

${JSON_INSTRUCTION}

OUTPUT SCHEMA:
{
  "note": string,                 // 1-3 sentence summary
  "actionItems": string[],        // specific suggestions
  "confidenceAdjustmentSuggested": number  // optional, -0.1 to +0.1
}
`;

  const user = `
Summarize forecast accuracy for this organization:

BUSINESS CONTEXT:
${JSON.stringify(req.business, null, 2)}

ACCURACY METRICS:
${JSON.stringify(req.accuracy, null, 2)}

Provide a ${tier === "simplified" ? "simple, encouraging" : "detailed, actionable"} summary.
`;

  return { system, user };
}
