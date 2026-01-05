/**
 * LLM Orchestrator
 *
 * Central coordinator for all LLM calls in FunnelLift.
 * Handles caching, validation, retries, and fallbacks.
 *
 * Key principles:
 * - Max 2 LLM calls per user action
 * - All numeric truth from deterministic code
 * - Graceful fallback to templates on failure
 *
 * @see specs/FunnelLIFT_Multi_LLM_Spec_FLA.md
 */

import { z } from "zod";

import {
  type LlmCallPurpose,
  type AudienceTier,
  type BusinessContext,
  type ConnectionInventory,
  type DeterministicForecast,
  type DeterministicRecommendation,
  type OnboardingStrategyRequest,
  type OnboardingStrategyResponse,
  type DataPriorityRequest,
  type DataPriorityResponse,
  type ForecastNarrativeRequest,
  type ForecastNarrativeResponse,
  type DashboardLayoutRequest,
  type DashboardLayoutResponse,
  type GuardrailRequest,
  type GuardrailResponse,
  type AccuracySummaryRequest,
  type AccuracySummaryResponse,
  type AccuracyMetric,
  createLlmCallMeta,
  validateLlmResponse,
  OnboardingStrategyResponseSchema,
  DataPriorityResponseSchema,
  ForecastNarrativeResponseSchema,
  DashboardLayoutResponseSchema,
  GuardrailResponseSchema,
  AccuracySummaryResponseSchema,
  CACHE_TTLS,
  COST_LIMITS,
} from "./contracts";

import { buildPromptPayload, validatePayloadSize } from "./schema-map";
import { cacheGetJson, cacheSetJson, makeCacheKey } from "./cache";
import { getLlmClient, type LlmClient } from "./client";
import {
  buildOnboardingStrategyPrompts,
  buildDataPriorityPrompts,
  buildForecastNarrativePrompts,
  buildDashboardLayoutPrompts,
  buildGuardrailPrompts,
  buildAccuracySummaryPrompts,
  PROMPT_VERSIONS,
} from "./prompts";

// ============================================================================
// Types
// ============================================================================

export interface OrchestratorConfig {
  model?: string;
  enableSanityCheck: boolean;
  enableCaching: boolean;
  appVersion: string;
}

export interface OrgInput {
  orgId: string;
  userId?: string;
  tier: AudienceTier;
  locale?: string;
  timezone?: string;
}

// ============================================================================
// Default Configuration
// ============================================================================

const DEFAULT_CONFIG: OrchestratorConfig = {
  model: process.env.LLM_MODEL || "gpt-4o-mini",
  enableSanityCheck: process.env.LLM_SANITY_CHECK === "true",
  enableCaching: process.env.LLM_CACHE_ENABLED !== "false",
  appVersion: process.env.APP_VERSION || "1.0.0",
};

// ============================================================================
// Fallback Defaults
// ============================================================================

const FALLBACK_ONBOARDING: OnboardingStrategyResponse = {
  layoutTemplateId: "default_simplified_v1",
  widgets: [
    {
      id: "kpi_strip",
      type: "kpi_strip",
      title: "Key Metrics",
      importance: "high",
    },
    {
      id: "forecast_card",
      type: "forecast_card",
      title: "Performance Forecast",
      importance: "high",
    },
    {
      id: "platform_recs",
      type: "platform_recs",
      title: "Platform Recommendations",
      importance: "medium",
    },
  ],
  uiTone: "plain",
  initialKpis: ["spend", "conversions", "cpa"],
  recommendedDataSources: ["google_ads", "ga4"],
  nextSteps: ["Connect your first data source to get started"],
};

const FALLBACK_DATA_PRIORITY: DataPriorityResponse = {
  priorities: [
    {
      source: "google_ads",
      priority: 1,
      why: "Primary advertising platform for most businesses",
    },
    {
      source: "ga4",
      priority: 2,
      why: "Website analytics provides conversion context",
    },
  ],
  notesForUser: [
    "Connect at least one advertising platform to enable forecasting",
  ],
};

const FALLBACK_NARRATIVE: ForecastNarrativeResponse = {
  intro: "Based on your recent performance data:",
  items: [],
  closing:
    "These insights are based on available data. Connect more sources for improved accuracy.",
};

const FALLBACK_LAYOUT: DashboardLayoutResponse = {
  layoutVersion: "fallback_v1",
  sections: [
    { id: "main", title: "Overview", widgets: ["kpi_strip", "forecast_card"] },
  ],
  widgetConfigs: [],
};

// ============================================================================
// LLM Orchestrator Class
// ============================================================================

export class LlmOrchestrator {
  private config: OrchestratorConfig;
  private client: LlmClient;
  private callCount = 0;

  constructor(config: Partial<OrchestratorConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.client = getLlmClient({ model: this.config.model });
  }

  /**
   * Reset call counter (call at start of each user action).
   */
  resetCallCounter(): void {
    this.callCount = 0;
  }

  /**
   * Check if we can make another LLM call this action.
   */
  private canMakeCall(): boolean {
    return this.callCount < COST_LIMITS.maxCallsPerAction;
  }

  /**
   * Make an LLM call with caching and validation.
   */
  private async callLlm<TResponse>(args: {
    callType: LlmCallPurpose;
    org: OrgInput;
    request: unknown;
    schema: z.ZodSchema<TResponse>;
    fallback: TResponse;
    systemPrompt: string;
    userPrompt: string;
  }): Promise<TResponse> {
    // Check cost limit
    if (!this.canMakeCall()) {
      console.warn(
        `[LLM Orchestrator] Cost limit reached, using fallback for ${args.callType}`
      );
      return args.fallback;
    }

    const promptVersion = PROMPT_VERSIONS[args.callType] || "v1";

    // Build cache key
    const payload = buildPromptPayload(args.callType, args.request);
    const cacheKey = makeCacheKey({
      org: {
        orgId: args.org.orgId,
        tier: args.org.tier,
        locale: args.org.locale ?? "en-US",
        appVersion: this.config.appVersion,
      },
      callType: args.callType,
      promptVersion,
      payload,
    });

    // Check cache
    if (this.config.enableCaching) {
      const cached = await cacheGetJson<TResponse>(cacheKey);
      if (cached) {
        return cached;
      }
    }

    // Validate payload size
    const sizeCheck = validatePayloadSize(payload);
    if (!sizeCheck.valid) {
      console.warn(`[LLM Orchestrator] ${sizeCheck.error}, using fallback`);
      return args.fallback;
    }

    // Make LLM call
    this.callCount++;

    const result = await this.client.generateJson<TResponse>({
      callType: args.callType,
      promptVersion,
      systemPrompt: args.systemPrompt,
      userPrompt: args.userPrompt,
    });

    // Handle failure
    if (!result.success) {
      console.warn(
        `[LLM Orchestrator] Call failed: ${result.error}, using fallback`
      );
      return args.fallback;
    }

    if (!result.data) {
      console.warn(`[LLM Orchestrator] Empty response, using fallback`);
      return args.fallback;
    }

    // Validate response
    const validation = validateLlmResponse(
      args.schema,
      result.data,
      args.callType
    );
    if (!validation.success) {
      const errorMsg =
        "error" in validation ? validation.error : "unknown validation error";
      console.warn(
        `[LLM Orchestrator] Validation failed: ${errorMsg}, using fallback`
      );
      return args.fallback;
    }

    // Cache successful response
    if (this.config.enableCaching) {
      const ttl = CACHE_TTLS[args.callType] || 3600;
      await cacheSetJson(cacheKey, validation.data, ttl);
    }

    return validation.data as TResponse;
  }

  // ==========================================================================
  // Public API: Call A - Onboarding Strategy
  // ==========================================================================

  /**
   * Get initial dashboard and widget recommendations after onboarding.
   */
  async getOnboardingStrategy(args: {
    org: OrgInput;
    business: BusinessContext;
    connections?: ConnectionInventory;
  }): Promise<OnboardingStrategyResponse> {
    const meta = createLlmCallMeta({
      orgId: args.org.orgId,
      userId: args.org.userId,
      tier: args.org.tier,
      purpose: "onboarding.strategy",
    });

    const request: OnboardingStrategyRequest = {
      meta,
      business: args.business,
      connections: args.connections,
    };

    const prompts = buildOnboardingStrategyPrompts(request);

    return this.callLlm({
      callType: "onboarding.strategy",
      org: args.org,
      request,
      schema: OnboardingStrategyResponseSchema,
      fallback: FALLBACK_ONBOARDING,
      systemPrompt: prompts.system,
      userPrompt: prompts.user,
    });
  }

  // ==========================================================================
  // Public API: Call B - Data Prioritization
  // ==========================================================================

  /**
   * Get recommended data sources to connect.
   */
  async getDataPriorityPlan(args: {
    org: OrgInput;
    business: BusinessContext;
    connections: ConnectionInventory;
  }): Promise<DataPriorityResponse> {
    const meta = createLlmCallMeta({
      orgId: args.org.orgId,
      userId: args.org.userId,
      tier: args.org.tier,
      purpose: "onboarding.data_priority",
    });

    const request: DataPriorityRequest = {
      meta,
      business: args.business,
      connections: args.connections,
    };

    const prompts = buildDataPriorityPrompts(request);

    return this.callLlm({
      callType: "onboarding.data_priority",
      org: args.org,
      request,
      schema: DataPriorityResponseSchema,
      fallback: FALLBACK_DATA_PRIORITY,
      systemPrompt: prompts.system,
      userPrompt: prompts.user,
    });
  }

  // ==========================================================================
  // Public API: Call C - Forecast Narrative
  // ==========================================================================

  /**
   * Generate narrative explanations for forecasts and recommendations.
   */
  async getForecastNarrative(args: {
    org: OrgInput;
    business: BusinessContext;
    forecasts: DeterministicForecast[];
    recommendations?: DeterministicRecommendation[];
    globalWarnings?: string[];
  }): Promise<ForecastNarrativeResponse> {
    const meta = createLlmCallMeta({
      orgId: args.org.orgId,
      userId: args.org.userId,
      tier: args.org.tier,
      purpose: "forecast.narrative",
    });

    const request: ForecastNarrativeRequest = {
      meta,
      business: args.business,
      forecasts: args.forecasts,
      recommendations: args.recommendations,
      globalWarnings: args.globalWarnings,
    };

    const prompts = buildForecastNarrativePrompts(request);

    let narrative = await this.callLlm({
      callType: "forecast.narrative",
      org: args.org,
      request,
      schema: ForecastNarrativeResponseSchema,
      fallback: FALLBACK_NARRATIVE,
      systemPrompt: prompts.system,
      userPrompt: prompts.user,
    });

    // Optional sanity check pass
    if (
      this.config.enableSanityCheck &&
      this.canMakeCall() &&
      args.recommendations
    ) {
      narrative = await this.runGuardrailPass(
        args.org,
        narrative,
        args.recommendations
      );
    }

    return narrative;
  }

  // ==========================================================================
  // Public API: Call D - Dashboard Layout
  // ==========================================================================

  /**
   * Get finalized dashboard layout and widget configuration.
   */
  async getDashboardLayout(args: {
    org: OrgInput;
    business: BusinessContext;
    connections: ConnectionInventory;
    kpiEnablement?: Array<{
      kpi: string;
      enabled: boolean;
      confidence?: number;
    }>;
    previousLayout?: string;
  }): Promise<DashboardLayoutResponse> {
    const meta = createLlmCallMeta({
      orgId: args.org.orgId,
      userId: args.org.userId,
      tier: args.org.tier,
      purpose: "dashboard.layout",
    });

    const request: DashboardLayoutRequest = {
      meta,
      business: args.business,
      connections: args.connections,
      kpiEnablement: args.kpiEnablement,
      previousLayout: args.previousLayout,
    };

    const prompts = buildDashboardLayoutPrompts(request);

    return this.callLlm({
      callType: "dashboard.layout",
      org: args.org,
      request,
      schema: DashboardLayoutResponseSchema,
      fallback: FALLBACK_LAYOUT,
      systemPrompt: prompts.system,
      userPrompt: prompts.user,
    });
  }

  // ==========================================================================
  // Public API: Call E - Guardrail Pass
  // ==========================================================================

  /**
   * Run guardrail check on narrative (internal use).
   */
  private async runGuardrailPass(
    org: OrgInput,
    narrative: ForecastNarrativeResponse,
    recommendations: DeterministicRecommendation[]
  ): Promise<ForecastNarrativeResponse> {
    const meta = createLlmCallMeta({
      orgId: org.orgId,
      userId: org.userId,
      tier: org.tier,
      purpose: "guardrail.pass",
    });

    const request: GuardrailRequest = {
      meta,
      draftedNarrative: narrative,
      recommendations,
      policyVersion: "v1",
    };

    const prompts = buildGuardrailPrompts(request);

    const result = await this.callLlm({
      callType: "guardrail.pass",
      org,
      request,
      schema: GuardrailResponseSchema,
      fallback: { revisedNarrative: narrative, issuesFound: [] },
      systemPrompt: prompts.system,
      userPrompt: prompts.user,
    });

    return (result as GuardrailResponse).revisedNarrative;
  }

  // ==========================================================================
  // Public API: Accuracy Summary
  // ==========================================================================

  /**
   * Get a summary note about forecast accuracy.
   */
  async getAccuracySummary(args: {
    org: OrgInput;
    business: BusinessContext;
    accuracy: AccuracyMetric[];
  }): Promise<AccuracySummaryResponse> {
    const meta = createLlmCallMeta({
      orgId: args.org.orgId,
      userId: args.org.userId,
      tier: args.org.tier,
      purpose: "accuracy.summary",
    });

    const request: AccuracySummaryRequest = {
      meta,
      business: args.business,
      accuracy: args.accuracy,
    };

    const prompts = buildAccuracySummaryPrompts(request);

    return this.callLlm({
      callType: "accuracy.summary",
      org: args.org,
      request,
      schema: AccuracySummaryResponseSchema,
      fallback: {
        note: "Accuracy data insufficient for summary.",
        actionItems: [],
      },
      systemPrompt: prompts.system,
      userPrompt: prompts.user,
    });
  }

  // ==========================================================================
  // Stats & Debugging
  // ==========================================================================

  /**
   * Get current call count for this action.
   */
  getCallCount(): number {
    return this.callCount;
  }

  /**
   * Get client stats.
   */
  getStats() {
    return this.client.getStats();
  }
}

// ============================================================================
// Singleton Instance
// ============================================================================

let orchestratorInstance: LlmOrchestrator | null = null;

/**
 * Get the shared orchestrator instance.
 */
export function getLlmOrchestrator(
  config?: Partial<OrchestratorConfig>
): LlmOrchestrator {
  if (!orchestratorInstance || config) {
    orchestratorInstance = new LlmOrchestrator(config);
  }
  return orchestratorInstance;
}

/**
 * Reset the orchestrator instance (for testing).
 */
export function resetLlmOrchestrator(): void {
  orchestratorInstance = null;
}
