/**
 * LLM Module - Multi-LLM Orchestration for FunnelLift
 *
 * This module provides a unified interface for all LLM calls in FunnelLift.
 * It implements the Multi-LLM Spec with:
 *
 * - Call A: Onboarding Strategy (dashboard + widget blueprint)
 * - Call B: Data Prioritization (which sources to connect)
 * - Call C: Forecast Narrative (explain forecasts + recommendations)
 * - Call D: Dashboard Layout (finalize widget configuration)
 * - Call E: Guardrail Pass (optional compliance check)
 *
 * Key principles:
 * - LLM is a decision synthesis layer, not an analytics engine
 * - All numeric truth comes from deterministic code
 * - Max 2 LLM calls per user action (cost control)
 * - Graceful fallback to templates on failure
 *
 * @see specs/FunnelLIFT_Multi_LLM_Spec_FLA.md
 *
 * @example
 * ```typescript
 * import { getLlmOrchestrator } from '@/lib/llm';
 *
 * const orchestrator = getLlmOrchestrator();
 *
 * // Get onboarding recommendations
 * const strategy = await orchestrator.getOnboardingStrategy({
 *   org: { orgId: 'org_123', tier: 'simplified' },
 *   business: { industryTags: ['home_services'], goals: ['lead_generation'] },
 * });
 *
 * // Get forecast narrative
 * const narrative = await orchestrator.getForecastNarrative({
 *   org: { orgId: 'org_123', tier: 'simplified' },
 *   business: { ... },
 *   forecasts: [...],
 *   recommendations: [...],
 * });
 * ```
 */

// Core types and contracts
export {
  // Types
  type AudienceTier,
  type LlmCallPurpose,
  type DataBasis,
  type ConfidenceLevel,
  type OrgContext,
  type LlmCallMeta,
  type BusinessContext,
  type ConnectionInventory,
  type WidgetSpec,

  // Onboarding Strategy
  type OnboardingStrategyRequest,
  type OnboardingStrategyResponse,

  // Data Priority
  type DataPriorityRequest,
  type DataPriorityResponse,
  type DataPriorityItem,

  // Forecast Narrative
  type DeterministicForecast,
  type DeterministicRecommendation,
  type ForecastNarrativeRequest,
  type ForecastNarrativeResponse,
  type RecommendationNarrativeItem,

  // Dashboard Layout
  type DashboardLayoutRequest,
  type DashboardLayoutResponse,
  type DashboardSection,

  // Guardrail
  type GuardrailRequest,
  type GuardrailResponse,
  type GuardrailViolation,

  // Accuracy
  type AccuracySummaryRequest,
  type AccuracySummaryResponse,
  type AccuracyMetric,

  // Helpers
  createLlmCallMeta,
  validateLlmResponse,

  // Constants
  CACHE_TTLS,
  SUFFICIENCY_THRESHOLDS,
  COST_LIMITS,
} from "./contracts";

// Orchestrator
export {
  LlmOrchestrator,
  getLlmOrchestrator,
  resetLlmOrchestrator,
  type OrchestratorConfig,
  type OrgInput,
} from "./orchestrator";

// Client
export {
  LlmClient,
  getLlmClient,
  resetLlmClient,
  MockLlmClient,
  type LlmClientConfig,
  type LlmCallArgs,
  type LlmCallResult,
  type LlmLogEntry,
  type LlmStreamCallArgs,
  type StreamChunk,
} from "./client";

// Cache
export {
  stableHash,
  makeCacheKey,
  cacheGetJson,
  cacheSetJson,
  cacheInvalidate,
  cacheInvalidatePattern,
  getCacheStats,
  cacheClear,
  invalidateOnProfileChange,
  invalidateOnConnectionChange,
  invalidateOnForecastChange,
  invalidateOnKpiChange,
} from "./cache";

// Schema mapping
export {
  buildPromptPayload,
  estimateTokens,
  validatePayloadSize,
  truncatePayloadArrays,
} from "./schema-map";

// Prompts
export { PROMPT_VERSIONS } from "./prompts";
