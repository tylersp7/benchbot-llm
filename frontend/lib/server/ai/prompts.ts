import type { ForecastSummaryEntry } from "../../forecast-summary";
import type { LLMExternalContext } from "../analytics/types";

export function createSimplifiedGPTPrompt(
  clientName: string,
  kCur: Record<string, number>,
  kPrev: Record<string, number>,
  forecastSummary?: ForecastSummaryEntry[]
): string {
  const spendDelta =
    kPrev.Spend > 0 ? ((kCur.Spend - kPrev.Spend) / kPrev.Spend) * 100 : 0;
  const leadDelta =
    kPrev.Leads > 0 ? ((kCur.Leads - kPrev.Leads) / kPrev.Leads) * 100 : 0;

  return `
Analyze ${clientName}'s marketing performance in simple terms (This Week vs. Last Week).

KEY NUMBERS:
- Spend: $${kCur.Spend.toFixed(0)} (${spendDelta >= 0 ? "up" : "down"} ${Math.abs(spendDelta).toFixed(0)}%)
- Leads: ${kCur.Leads.toFixed(0)} (${leadDelta >= 0 ? "up" : "down"} ${Math.abs(leadDelta).toFixed(0)}%)
- Cost Per Lead: $${kCur.CPL.toFixed(2)} (was $${kPrev.CPL.toFixed(2)})

FORECAST:
${
  forecastSummary && forecastSummary.length > 0
    ? forecastSummary
        .map(
          summary =>
            `- We expect ${summary.metric} to be ${summary.reason.toLowerCase()} over the ${summary.period}.`
        )
        .join("\n")
    : "No forecast projections available."
}

YOUR TASK:
Provide a simple, 3-part summary in JSON format. Use plain English.
The output MUST conform to this JSON structure:
{
  "performanceSummary": {
    "traffic": { "value": "INSERT_VALUE_STRING", "change": "INSERT_CHANGE_STRING", "changeType": "increase|decrease|neutral" },
    "costEfficiency": { "status": "Good|OK|Needs Attention", "details": "INSERT_DETAILS_STRING" },
    "roiForecast": { "value": "INSERT_VALUE_STRING", "period": "next 30 days" },
    "focusToday": "INSERT_FOCUS_STRING"
  },
  "forecastBlock": {
    "sevenDay": { "metric": "Leads", "projection": "INSERT_PROJECTION_STRING", "trend": "up|down|neutral" },
    "thirtyDay": { "metric": "Revenue", "projection": "INSERT_PROJECTION_STRING", "trend": "up|down|neutral" },
    "explanation": "INSERT_EXPLANATION_STRING"
  },
  "recommendations": [
    { "id": 1, "title": "INSERT_TITLE_STRING", "estimatedImpact": "INSERT_IMPACT_STRING", "reason": "INSERT_REASON_STRING" }
  ]
}
`;
}

export function createGPTPrompt(
  clientName: string,
  kCur: Record<string, number>,
  kPrev: Record<string, number>,
  confidenceNarrative?: string,
  externalContext?: LLMExternalContext,
  forecastSummary?: ForecastSummaryEntry[]
): string {
  /**
   * REASONING:
   * Enhanced GPT prompt with comprehensive metrics and structured JSON output
   * Migrated from FastAPI backend with marketing partner feedback integration
   * 95% cost reduction using GPT-4o-mini instead of GPT-4o
   */

  const spendDelta =
    kPrev.Spend > 0 ? ((kCur.Spend - kPrev.Spend) / kPrev.Spend) * 100 : 0;
  const leadDelta =
    kPrev.Leads > 0 ? ((kCur.Leads - kPrev.Leads) / kPrev.Leads) * 100 : 0;

  return `
Analyze ${clientName} marketing performance (This Week vs Prior Week).

METRICS:
Spend: $${kCur.Spend.toFixed(0)} (${spendDelta >= 0 ? "+" : ""}${spendDelta.toFixed(1)}% vs $${kPrev.Spend.toFixed(0)})
Leads: ${kCur.Leads.toFixed(0)} (${leadDelta >= 0 ? "+" : ""}${leadDelta.toFixed(1)}% vs ${kPrev.Leads.toFixed(0)})
CTR: ${(kCur.CTR * 100).toFixed(2)}% (vs ${(kPrev.CTR * 100).toFixed(2)}%)
CVR: ${(kCur.CVR * 100).toFixed(2)}% (vs ${(kPrev.CVR * 100).toFixed(2)}%)
CPL: $${kCur.CPL.toFixed(2)} (vs $${kPrev.CPL.toFixed(2)})
CPC: $${kCur.CPC.toFixed(2)} (vs $${kPrev.CPC.toFixed(2)})
CPM: $${kCur.CPM.toFixed(2)} (vs $${kPrev.CPM.toFixed(2)})

EXTERNAL CONTEXT:
${externalContext ? JSON.stringify(externalContext, null, 2) : "No external context available."}

FORECAST SNAPSHOT:
${
  forecastSummary && forecastSummary.length > 0
    ? forecastSummary
        .map(
          summary =>
            `- ${summary.metric} (${summary.period}, model=${summary.modelUsed}) ${summary.reason}`
        )
        .join("\n")
    : "No forecast projections available."
}

CONFIDENCE CONTEXT:
${confidenceNarrative || "Confidence diagnostics unavailable. Base reasoning on the metric deltas above."}
{
  "executive_summary": {
    "what_happened": ["2-3 key metric changes"],
    "efficiency": "1-2 sentences on efficiency metrics",
    "interpretation": "1 paragraph on performance tradeoffs"
  },
  "recommendations": [
    {"horizon": "immediate", "title": "...", "actions": ["..."], "success_metric": "..."},
    {"horizon": "short_term", "title": "...", "actions": ["..."], "success_metric": "..."},
    {"horizon": "mid_term", "title": "...", "actions": ["..."], "success_metric": "..."}
  ],
  "monitoring_plan": {
    "metrics": ["Spend", "CPL", "CTR", "CVR"],
    "alerts": ["CPL rises >20%", "CVR drops >25%"]
  }
}

Focus on actionable B2B insights. Be concise.
For every recommendation, begin the first action with a confidence call-out citing CVR, CTR, and CPL changes (e.g., "Confidence High – CVR +3.2%, CPL -5.0%, CTR +1.1%").
`;
}
