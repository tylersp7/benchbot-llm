/**
 * LLM Contracts - Type definitions and Zod schemas for all LLM calls
 *
 * Core principle: LLM is a decision synthesis layer, not an analytics engine.
 * All numeric truth comes from deterministic code. LLM handles interpretation,
 * prioritization, and presentation.
 *
 * @see specs/FunnelLIFT_Multi_LLM_Spec_FLA.md
 */

import { z } from "zod";

// ============================================================================
// Core Types
// ============================================================================

export type AudienceTier = "simplified" | "pro" | "enterprise";

export type LlmCallPurpose =
  | "onboarding.strategy"
  | "onboarding.data_priority"
  | "forecast.narrative"
  | "recommendations.narrative"
  | "dashboard.layout"
  | "guardrail.pass"
  | "accuracy.summary";

export type DataBasis = "user_data" | "industry_benchmark" | "mixed";

export type ConfidenceLevel = "high" | "medium" | "low";

// ============================================================================
// Zod Schemas - Request/Response Validation
// ============================================================================

// --- Shared Schemas ---

export const OrgContextSchema = z.object({
  orgId: z.string(),
  userId: z.string().optional(),
  tier: z.enum(["simplified", "pro", "enterprise"]),
  locale: z.string().default("en-US"),
  timezone: z.string().optional(),
  appVersion: z.string(),
});

export const LlmCallMetaSchema = z.object({
  requestId: z.string().uuid(),
  orgId: z.string(),
  userId: z.string().optional(),
  tier: z.enum(["simplified", "pro", "enterprise"]),
  purpose: z.string(),
  createdAtIso: z.string().datetime(),
});

export const BusinessContextSchema = z.object({
  orgDisplayName: z.string().optional(),
  industryTags: z.array(z.string()).optional(),
  geo: z
    .object({
      country: z.string().optional(),
      region: z.string().optional(),
      city: z.string().optional(),
      serviceScope: z.enum(["local", "state", "national", "global"]).optional(),
    })
    .optional(),
  goals: z
    .array(
      z.enum([
        "lead_generation",
        "ecommerce_sales",
        "booked_calls",
        "brand_awareness",
        "store_visits",
        "pipeline_growth",
        "lower_cpa",
        "higher_roas",
      ])
    )
    .optional(),
  targetCustomer: z
    .object({
      segment: z.enum(["b2b", "b2c", "mixed"]).optional(),
      avgDealSizeUsd: z.number().optional(),
    })
    .optional(),
  constraints: z
    .object({
      budgetBand: z.enum(["low", "medium", "high"]).optional(),
      timeHorizonDays: z.number().optional(),
      privacyLimitations: z.boolean().optional(),
      limitedData: z.boolean().optional(),
    })
    .optional(),
  preferences: z
    .object({
      wantsSimpleExplanations: z.boolean().optional(),
      primaryKpis: z.array(z.string()).optional(),
    })
    .optional(),
});

export const ConnectionInventorySchema = z.object({
  connectedSources: z.array(
    z.object({
      source: z.enum([
        "google_ads",
        "meta_ads",
        "linkedin_ads",
        "tiktok_ads",
        "amazon_ads",
        "microsoft_ads",
        "pinterest_ads",
        "snapchat_ads",
        "ga4",
        "gsc",
        "shopify",
        "hubspot",
        "salesforce",
        "stripe",
        "google_business_profile",
        "csv_upload",
        "other",
      ]),
      connected: z.boolean(),
      status: z
        .enum(["connected", "error", "pending", "not_connected"])
        .optional(),
      daysOfHistory: z.number().optional(),
      lastSyncAt: z.string().datetime().optional(),
      readiness: z
        .object({
          hasCost: z.boolean().optional(),
          hasClicks: z.boolean().optional(),
          hasConversions: z.boolean().optional(),
          hasRevenue: z.boolean().optional(),
          hasLeads: z.boolean().optional(),
        })
        .optional(),
    })
  ),
});

// --- Call A: Onboarding Strategy ---

export const WidgetSpecSchema = z.object({
  id: z.string(),
  type: z.enum([
    "kpi_strip",
    "trend_line",
    "platform_recs",
    "geo_map",
    "funnel_overview",
    "top_campaigns",
    "audience_insights",
    "forecast_card",
    "warnings_panel",
    "analyst_notes",
    "turbo_recommendation",
    "weekly_tips",
    "external_signals",
    "custom",
  ]),
  title: z.string(),
  description: z.string().optional(),
  defaultFilters: z
    .record(z.string(), z.union([z.string(), z.number(), z.boolean()]))
    .optional(),
  defaultTimeRange: z.enum(["7d", "14d", "30d", "90d"]).optional(),
  primaryMetrics: z.array(z.string()).optional(),
  dataSourcesRequired: z.array(z.string()).optional(),
  importance: z.enum(["high", "medium", "low"]),
  priority: z.number().optional(),
});

export const OnboardingStrategyRequestSchema = z.object({
  meta: LlmCallMetaSchema,
  business: BusinessContextSchema,
  connections: ConnectionInventorySchema.optional(),
});

export const OnboardingStrategyResponseSchema = z.object({
  layoutTemplateId: z.string(),
  widgets: z.array(WidgetSpecSchema),
  uiTone: z.enum(["plain", "balanced", "analyst"]),
  initialKpis: z.array(z.string()),
  recommendedDataSources: z.array(z.string()),
  dashboardLayoutPlan: z.string().optional(),
  nextSteps: z.array(z.string()).optional(),
});

// --- Accuracy Context Schema (for guidance integration) ---

export const GuidanceAccuracyContextSchema = z.object({
  metric: z.enum(["leads", "conversions", "revenue"]),
  smapeBadge: z.enum(["good", "fair", "poor", "unknown"]),
  currentSmape: z.number(),
  avgCoverage: z.number(),
  trend: z.enum(["improving", "stable", "declining"]),
  confidenceLevel: z.enum(["high", "medium", "low", "unknown"]),
  sampleCount: z.number(),
  windowDays: z.number(),
  computedAt: z.string().datetime(),
});

// --- Call B: Data Prioritization ---

export const DataPriorityItemSchema = z.object({
  source: z.string(),
  priority: z.number().min(1),
  why: z.string(),
  setupEffort: z.enum(["low", "mid", "high"]).optional(),
  minimumDataNeeded: z
    .object({
      days: z.number().optional(),
      clicks: z.number().optional(),
      conversions: z.number().optional(),
      spendUsd: z.number().optional(),
    })
    .optional(),
  setupSteps: z.array(z.string()).optional(),
  starterMetrics: z.array(z.string()).optional(),
});

export const DataPriorityRequestSchema = z.object({
  meta: LlmCallMetaSchema,
  business: BusinessContextSchema,
  connections: ConnectionInventorySchema,
  accuracyContext: GuidanceAccuracyContextSchema.optional(),
});

export const DataPriorityResponseSchema = z.object({
  priorities: z.array(DataPriorityItemSchema),
  notesForUser: z.array(z.string()),
  disclaimers: z.array(z.string()).optional(),
  accuracyAdjusted: z.boolean().optional(),
});

// --- Call C: Forecast Narrative ---

export const DeterministicForecastSchema = z.object({
  platform: z.string(),
  horizonDays: z.number(),
  kpis: z.object({
    spend: z.number(),
    impressions: z.number().optional(),
    clicks: z.number().optional(),
    conversions: z.number().optional(),
    cpa: z.number().optional(),
    roas: z.number().optional(),
    cvr: z.number().optional(),
  }),
  confidence: z.number().min(0).max(1),
  confidenceBand: z
    .object({
      low: z.number(),
      high: z.number(),
    })
    .optional(),
  sufficiencyFlags: z.array(z.string()).optional(),
  seasonalityApplied: z.boolean().optional(),
});

export const DeterministicRecommendationSchema = z.object({
  platform: z.string(),
  rank: z.number(),
  score: z.number().min(0).max(1),
  confidence: z.number().min(0).max(1),
  basis: z.enum(["user_data", "industry_benchmark", "mixed"]),
  deltas: z
    .object({
      cpaVsIndustryPct: z.number().optional(),
      roasVsIndustryPct: z.number().optional(),
    })
    .optional(),
  warnings: z.array(z.string()).optional(),
  reasonCodes: z.array(z.string()).optional(),
});

export const ForecastNarrativeRequestSchema = z.object({
  meta: LlmCallMetaSchema,
  business: BusinessContextSchema,
  forecasts: z.array(DeterministicForecastSchema),
  recommendations: z.array(DeterministicRecommendationSchema).optional(),
  globalWarnings: z.array(z.string()).optional(),
});

export const RecommendationNarrativeItemSchema = z.object({
  platform: z.string(),
  headline: z.string(),
  summary: z.string(),
  why: z.array(z.string()),
  confidenceExplanation: z.string(),
  confidenceLevel: z.enum(["high", "medium", "low"]),
  basisLabel: z.enum(["Your data", "Industry data", "Mixed"]),
  disclaimers: z.array(z.string()),
  suggestedActions: z.array(z.string()),
  badges: z.array(
    z.enum([
      "your_data",
      "industry_informed",
      "low_confidence",
      "recommended",
      "caution",
    ])
  ),
});

export const ForecastNarrativeResponseSchema = z.object({
  intro: z.string(),
  items: z.array(RecommendationNarrativeItemSchema),
  closing: z.string(),
  forecastSummaryBullets: z.array(z.string()).optional(),
  whatChangedBullets: z.array(z.string()).optional(),
  warnings: z.array(z.string()).optional(),
  nextActions: z.array(z.string()).optional(),
});

// --- Call D: Dashboard Layout ---

export const DashboardLayoutRequestSchema = z.object({
  meta: LlmCallMetaSchema,
  business: BusinessContextSchema,
  connections: ConnectionInventorySchema,
  kpiEnablement: z
    .array(
      z.object({
        kpi: z.string(),
        enabled: z.boolean(),
        confidence: z.number().optional(),
      })
    )
    .optional(),
  previousLayout: z.string().optional(),
});

export const DashboardSectionSchema = z.object({
  id: z.string(),
  title: z.string(),
  collapsed: z.boolean().optional(),
  widgets: z.array(z.string()), // widget IDs
});

export const DashboardLayoutResponseSchema = z.object({
  layoutVersion: z.string(),
  sections: z.array(DashboardSectionSchema),
  widgetConfigs: z.array(WidgetSpecSchema),
  rationale: z.string().optional(),
});

// --- Call E: Guardrail Pass ---

export const GuardrailRequestSchema = z.object({
  meta: LlmCallMetaSchema,
  draftedNarrative: ForecastNarrativeResponseSchema,
  recommendations: z.array(DeterministicRecommendationSchema),
  policyVersion: z.string(),
});

export const GuardrailViolationSchema = z.object({
  type: z.enum([
    "overclaim",
    "missing_label",
    "insufficient_data",
    "absolute_claim",
    "other",
  ]),
  message: z.string(),
  originalText: z.string().optional(),
  suggestedFix: z.string().optional(),
});

export const GuardrailResponseSchema = z.object({
  revisedNarrative: ForecastNarrativeResponseSchema,
  issuesFound: z.array(z.string()),
  violations: z.array(GuardrailViolationSchema).optional(),
  uiCallouts: z.array(z.string()).optional(),
});

// --- Call: Accuracy Summary ---

export const AccuracyMetricSchema = z.object({
  platform: z.string(),
  horizonDays: z.number(),
  mape: z.number().optional(),
  mae: z.number().optional(),
  rmse: z.number().optional(),
  biasPct: z.number().optional(),
  coverage: z.number().optional(),
});

export const AccuracySummaryRequestSchema = z.object({
  meta: LlmCallMetaSchema,
  business: BusinessContextSchema,
  accuracy: z.array(AccuracyMetricSchema),
});

export const AccuracySummaryResponseSchema = z.object({
  note: z.string(),
  actionItems: z.array(z.string()),
  confidenceAdjustmentSuggested: z.number().optional(),
});

// ============================================================================
// Type Exports (inferred from Zod schemas)
// ============================================================================

export type OrgContext = z.infer<typeof OrgContextSchema>;
export type LlmCallMeta = z.infer<typeof LlmCallMetaSchema>;
export type BusinessContext = z.infer<typeof BusinessContextSchema>;
export type ConnectionInventory = z.infer<typeof ConnectionInventorySchema>;
export type WidgetSpec = z.infer<typeof WidgetSpecSchema>;
export type GuidanceAccuracyContext = z.infer<
  typeof GuidanceAccuracyContextSchema
>;

export type OnboardingStrategyRequest = z.infer<
  typeof OnboardingStrategyRequestSchema
>;
export type OnboardingStrategyResponse = z.infer<
  typeof OnboardingStrategyResponseSchema
>;

export type DataPriorityRequest = z.infer<typeof DataPriorityRequestSchema>;
export type DataPriorityResponse = z.infer<typeof DataPriorityResponseSchema>;
export type DataPriorityItem = z.infer<typeof DataPriorityItemSchema>;

export type DeterministicForecast = z.infer<typeof DeterministicForecastSchema>;
export type DeterministicRecommendation = z.infer<
  typeof DeterministicRecommendationSchema
>;
export type ForecastNarrativeRequest = z.infer<
  typeof ForecastNarrativeRequestSchema
>;
export type ForecastNarrativeResponse = z.infer<
  typeof ForecastNarrativeResponseSchema
>;
export type RecommendationNarrativeItem = z.infer<
  typeof RecommendationNarrativeItemSchema
>;

export type DashboardLayoutRequest = z.infer<
  typeof DashboardLayoutRequestSchema
>;
export type DashboardLayoutResponse = z.infer<
  typeof DashboardLayoutResponseSchema
>;
export type DashboardSection = z.infer<typeof DashboardSectionSchema>;

export type GuardrailRequest = z.infer<typeof GuardrailRequestSchema>;
export type GuardrailResponse = z.infer<typeof GuardrailResponseSchema>;
export type GuardrailViolation = z.infer<typeof GuardrailViolationSchema>;

export type AccuracySummaryRequest = z.infer<
  typeof AccuracySummaryRequestSchema
>;
export type AccuracySummaryResponse = z.infer<
  typeof AccuracySummaryResponseSchema
>;
export type AccuracyMetric = z.infer<typeof AccuracyMetricSchema>;

// ============================================================================
// Validation Helpers
// ============================================================================

/**
 * Validate and parse LLM response with optional repair attempt
 */
export function validateLlmResponse<T>(
  schema: z.ZodSchema<T>,
  data: unknown,
  context: string
): { success: true; data: T } | { success: false; error: string } {
  const result = schema.safeParse(data);

  if (result.success) {
    return { success: true, data: result.data };
  }

  const errors = result.error.errors
    .map(e => `${e.path.join(".")}: ${e.message}`)
    .join("; ");

  return {
    success: false,
    error: `[${context}] Validation failed: ${errors}`,
  };
}

/**
 * Create metadata for an LLM call
 */
export function createLlmCallMeta(args: {
  orgId: string;
  userId?: string;
  tier: AudienceTier;
  purpose: LlmCallPurpose;
}): LlmCallMeta {
  return {
    requestId: crypto.randomUUID(),
    orgId: args.orgId,
    userId: args.userId,
    tier: args.tier,
    purpose: args.purpose,
    createdAtIso: new Date().toISOString(),
  };
}

// ============================================================================
// Constants
// ============================================================================

/**
 * Cache TTLs by call type (in seconds)
 */
export const CACHE_TTLS: Record<LlmCallPurpose, number> = {
  "onboarding.strategy": 60 * 60 * 24 * 30, // 30 days
  "onboarding.data_priority": 60 * 60 * 24, // 24 hours
  "forecast.narrative": 60 * 60 * 6, // 6 hours
  "recommendations.narrative": 60 * 60 * 6, // 6 hours
  "dashboard.layout": 60 * 60 * 24 * 7, // 7 days
  "guardrail.pass": 60 * 5, // 5 minutes
  "accuracy.summary": 60 * 60 * 24, // 24 hours
};

/**
 * Data sufficiency thresholds
 */
export const SUFFICIENCY_THRESHOLDS = {
  minClicks: 200, // Below this, CVR is unstable
  minConversions: 15, // Below this, forecast interval widens
  minHistoryDays: 30, // Below this, rely on industry baseline
  lowConfidenceThreshold: 0.5,
  mediumConfidenceThreshold: 0.7,
} as const;

/**
 * Cost control limits
 */
export const COST_LIMITS = {
  maxCallsPerAction: 2, // Hard cap per user action
  maxRetries: 1, // Retry once on failure
  maxTokensPerCall: 2000, // Approximate output token limit
} as const;
