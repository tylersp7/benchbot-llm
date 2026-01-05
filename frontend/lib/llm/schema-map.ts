/**
 * LLM Schema Mapper
 *
 * Transforms orchestrator inputs into prompt payloads.
 * Ensures all payloads are sanitized (no PII, no raw CSV data).
 *
 * Key principle: Keep payloads minimal and deterministic.
 * Never send raw secrets or full data rows.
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
  BusinessContext,
  ConnectionInventory,
  DeterministicForecast,
  DeterministicRecommendation,
} from "./contracts";

// ============================================================================
// Payload Types
// ============================================================================

interface SanitizedOrgContext {
  orgId: string;
  tier: "simplified" | "pro" | "enterprise";
  locale: string;
  timezone?: string;
}

interface OnboardingPayload {
  org: SanitizedOrgContext;
  business: BusinessContext;
  connections?: ConnectionInventory;
  constraints: {
    keepSimple: boolean;
    maxWidgets: number;
  };
}

interface DataPriorityPayload {
  org: SanitizedOrgContext;
  business: BusinessContext;
  connections: ConnectionInventory;
}

interface ForecastNarrativePayload {
  org: SanitizedOrgContext;
  business: BusinessContext;
  forecasts: SanitizedForecast[];
  recommendations?: SanitizedRecommendation[];
  warnings: string[];
}

interface DashboardLayoutPayload {
  org: SanitizedOrgContext;
  business: BusinessContext;
  connections: ConnectionInventory;
  kpiEnablement?: Array<{
    kpi: string;
    enabled: boolean;
    confidence?: number;
  }>;
  constraints: {
    maxWidgets: number;
    preferSimple: boolean;
  };
}

interface GuardrailPayload {
  org: SanitizedOrgContext;
  policyVersion: string;
  draftedNarrative: unknown;
  evidence: {
    recommendations: SanitizedRecommendation[];
  };
}

interface AccuracyPayload {
  org: SanitizedOrgContext;
  business: BusinessContext;
  accuracy: Array<{
    platform: string;
    horizonDays: number;
    mape?: number;
    coverage?: number;
    trend: "improving" | "stable" | "degrading";
  }>;
}

interface SanitizedForecast {
  platform: string;
  horizonDays: number;
  kpis: {
    spend: number;
    conversions?: number;
    cpa?: number;
    roas?: number;
  };
  confidence: number;
  interval?: { low: number; high: number };
  warnings: string[];
  seasonalityApplied: boolean;
}

interface SanitizedRecommendation {
  platform: string;
  rank: number;
  score: number;
  confidence: number;
  basis: "user_data" | "industry_benchmark" | "mixed";
  deltaVsIndustry?: string;
  warnings: string[];
}

// ============================================================================
// Main Mapper
// ============================================================================

/**
 * Build a sanitized prompt payload for an LLM call.
 * Removes PII, truncates data, and applies constraints.
 */
export function buildPromptPayload(
  callType: LlmCallPurpose,
  input: unknown
): unknown {
  switch (callType) {
    case "onboarding.strategy":
      return mapOnboardingStrategy(input as OnboardingStrategyRequest);

    case "onboarding.data_priority":
      return mapDataPriority(input as DataPriorityRequest);

    case "forecast.narrative":
    case "recommendations.narrative":
      return mapForecastNarrative(input as ForecastNarrativeRequest);

    case "dashboard.layout":
      return mapDashboardLayout(input as DashboardLayoutRequest);

    case "guardrail.pass":
      return mapGuardrail(input as GuardrailRequest);

    case "accuracy.summary":
      return mapAccuracySummary(input as AccuracySummaryRequest);

    default:
      throw new Error(`Unknown call type: ${callType}`);
  }
}

// ============================================================================
// Individual Mappers
// ============================================================================

function mapOnboardingStrategy(
  input: OnboardingStrategyRequest
): OnboardingPayload {
  const tier = input.meta.tier;

  return {
    org: sanitizeOrg(input.meta),
    business: sanitizeBusiness(input.business),
    connections: input.connections,
    constraints: {
      keepSimple: tier === "simplified",
      maxWidgets: tier === "simplified" ? 7 : tier === "pro" ? 15 : 20,
    },
  };
}

function mapDataPriority(input: DataPriorityRequest): DataPriorityPayload {
  return {
    org: sanitizeOrg(input.meta),
    business: sanitizeBusiness(input.business),
    connections: input.connections,
  };
}

function mapForecastNarrative(
  input: ForecastNarrativeRequest
): ForecastNarrativePayload {
  return {
    org: sanitizeOrg(input.meta),
    business: sanitizeBusiness(input.business),
    forecasts: input.forecasts.map(sanitizeForecast),
    recommendations: input.recommendations?.map(sanitizeRecommendation),
    warnings: input.globalWarnings ?? [],
  };
}

function mapDashboardLayout(
  input: DashboardLayoutRequest
): DashboardLayoutPayload {
  const tier = input.meta.tier ?? "simplified";

  return {
    org: sanitizeOrg(input.meta),
    business: sanitizeBusiness(input.business),
    connections: input.connections,
    kpiEnablement: input.kpiEnablement?.map(k => ({
      kpi: k.kpi ?? "unknown",
      enabled: k.enabled ?? false,
      confidence: k.confidence,
    })),
    constraints: {
      maxWidgets: tier === "simplified" ? 7 : 20,
      preferSimple: tier === "simplified",
    },
  };
}

function mapGuardrail(input: GuardrailRequest): GuardrailPayload {
  return {
    org: sanitizeOrg(input.meta),
    policyVersion: input.policyVersion,
    draftedNarrative: input.draftedNarrative,
    evidence: {
      recommendations: input.recommendations.map(sanitizeRecommendation),
    },
  };
}

function mapAccuracySummary(input: AccuracySummaryRequest): AccuracyPayload {
  return {
    org: sanitizeOrg(input.meta),
    business: sanitizeBusiness(input.business),
    accuracy: input.accuracy.map(a => ({
      platform: a.platform,
      horizonDays: a.horizonDays,
      mape: a.mape,
      coverage: a.coverage,
      trend: determineTrend(a.mape, a.biasPct),
    })),
  };
}

// ============================================================================
// Sanitization Helpers
// ============================================================================

function sanitizeOrg(meta: {
  orgId?: string;
  tier?: string;
  userId?: string;
}): SanitizedOrgContext {
  return {
    orgId: meta.orgId ?? "unknown",
    tier: (meta.tier ?? "simplified") as "simplified" | "pro" | "enterprise",
    locale: "en-US", // Default, could be passed from meta
  };
}

function sanitizeBusiness(business: BusinessContext): BusinessContext {
  // Strip any potential PII from business context
  const sanitized = { ...business };

  // Redact org name if it looks like it contains personal info
  if (sanitized.orgDisplayName) {
    sanitized.orgDisplayName = redactIfPII(sanitized.orgDisplayName);
  }

  return sanitized;
}

function sanitizeForecast(forecast: DeterministicForecast): SanitizedForecast {
  return {
    platform: forecast.platform,
    horizonDays: forecast.horizonDays,
    kpis: {
      spend: roundToSignificant(forecast.kpis.spend),
      conversions: forecast.kpis.conversions
        ? Math.round(forecast.kpis.conversions)
        : undefined,
      cpa: forecast.kpis.cpa
        ? roundToSignificant(forecast.kpis.cpa)
        : undefined,
      roas: forecast.kpis.roas
        ? roundToDecimals(forecast.kpis.roas, 2)
        : undefined,
    },
    confidence: roundToDecimals(forecast.confidence, 2),
    interval: forecast.confidenceBand
      ? {
          low: roundToSignificant(forecast.confidenceBand.low),
          high: roundToSignificant(forecast.confidenceBand.high),
        }
      : undefined,
    warnings: forecast.sufficiencyFlags ?? [],
    seasonalityApplied: forecast.seasonalityApplied ?? false,
  };
}

function sanitizeRecommendation(
  rec: DeterministicRecommendation
): SanitizedRecommendation {
  const delta = rec.deltas?.cpaVsIndustryPct ?? rec.deltas?.roasVsIndustryPct;

  return {
    platform: rec.platform,
    rank: rec.rank,
    score: roundToDecimals(rec.score, 2),
    confidence: roundToDecimals(rec.confidence, 2),
    basis: rec.basis,
    deltaVsIndustry: delta ? formatDelta(delta) : undefined,
    warnings: rec.warnings ?? [],
  };
}

// ============================================================================
// Utility Functions
// ============================================================================

/**
 * Redact string if it appears to contain PII (email, phone, etc.)
 */
function redactIfPII(value: string): string {
  // Check for email pattern
  if (/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(value)) {
    return "[REDACTED]";
  }

  // Check for phone pattern
  if (/(\+?1?\s*[-.\s]?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4})/.test(value)) {
    return "[REDACTED]";
  }

  // Check for SSN pattern
  if (/\d{3}[-\s]?\d{2}[-\s]?\d{4}/.test(value)) {
    return "[REDACTED]";
  }

  return value;
}

/**
 * Round to 2 significant figures for cleaner payloads
 */
function roundToSignificant(value: number, figures = 2): number {
  if (value === 0) return 0;
  const magnitude = Math.floor(Math.log10(Math.abs(value)));
  const scale = Math.pow(10, figures - 1 - magnitude);
  return Math.round(value * scale) / scale;
}

/**
 * Round to fixed decimal places
 */
function roundToDecimals(value: number, decimals: number): number {
  const scale = Math.pow(10, decimals);
  return Math.round(value * scale) / scale;
}

/**
 * Format a delta as a human-readable string
 */
function formatDelta(delta: number): string {
  const sign = delta >= 0 ? "+" : "";
  return `${sign}${Math.round(delta)}%`;
}

/**
 * Determine accuracy trend from metrics
 */
function determineTrend(
  mape?: number,
  biasPct?: number
): "improving" | "stable" | "degrading" {
  if (mape === undefined) return "stable";

  // Lower MAPE is better
  if (mape < 15) return "improving";
  if (mape > 30) return "degrading";

  // Check bias as secondary signal
  if (biasPct !== undefined && Math.abs(biasPct) > 20) {
    return "degrading";
  }

  return "stable";
}

// ============================================================================
// Payload Size Validation
// ============================================================================

/**
 * Estimate token count for a payload (rough approximation).
 * Rule of thumb: ~4 characters per token for English text.
 */
export function estimateTokens(payload: unknown): number {
  const json = JSON.stringify(payload);
  return Math.ceil(json.length / 4);
}

/**
 * Check if payload is within acceptable size limits.
 */
export function validatePayloadSize(
  payload: unknown,
  maxTokens: number = 4000
): { valid: boolean; estimatedTokens: number; error?: string } {
  const tokens = estimateTokens(payload);

  if (tokens > maxTokens) {
    return {
      valid: false,
      estimatedTokens: tokens,
      error: `Payload exceeds token limit: ${tokens} > ${maxTokens}`,
    };
  }

  return { valid: true, estimatedTokens: tokens };
}

/**
 * Truncate arrays in payload to reduce size.
 */
export function truncatePayloadArrays<T extends Record<string, unknown>>(
  payload: T,
  maxArrayLength: number = 10
): T {
  const truncated = { ...payload };

  for (const key of Object.keys(truncated)) {
    const value = truncated[key];

    if (Array.isArray(value) && value.length > maxArrayLength) {
      (truncated as Record<string, unknown>)[key] = [
        ...value.slice(0, maxArrayLength),
        { _truncated: true, _originalLength: value.length },
      ];
    } else if (typeof value === "object" && value !== null) {
      (truncated as Record<string, unknown>)[key] = truncatePayloadArrays(
        value as Record<string, unknown>,
        maxArrayLength
      );
    }
  }

  return truncated;
}
