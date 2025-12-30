/**
 * Accuracy Gating - Confidence-based priority adjustment
 *
 * Adjusts guidance priorities based on forecast accuracy confidence.
 * When forecast confidence is low, actionable items are demoted to prevent
 * users from making decisions based on unreliable predictions.
 *
 * @see lib/server/forecast-aware-recommendations.ts - Similar pattern for platform recs
 * @see lib/accuracy-context.ts - Accuracy context computation
 */

import type { AccuracyContext } from "./accuracy-context";
import type { PriorityTier, PriorityAction, ConfidenceLevel } from "./priority-types";
import { PRIORITY_ORDER, legacyPriorityToTier } from "./priority-types";

/**
 * Gating rules configuration
 */
const GATING_RULES = {
  // Actions that are never demoted (system health)
  exemptActions: new Set([
    "tracking_issue",
    "pixel_verification",
    "data_gap",
    "connection_error",
  ]),
  // Maximum demotion levels by original tier
  maxDemotion: {
    CRITICAL: 0, // Never demote CRITICAL
    URGENT: 1, // Can demote to HIGH
    HIGH: 2, // Can demote to LOW
    MEDIUM: 2, // Can demote to INFORMATIONAL
    LOW: 1, // Can demote to INFORMATIONAL
    INFORMATIONAL: 0, // Already lowest
  } as Record<PriorityTier, number>,
};

/**
 * Demote a tier by a number of levels
 */
function demoteTier(tier: PriorityTier, levels: number): PriorityTier {
  if (levels <= 0) return tier;

  const currentOrder = PRIORITY_ORDER[tier];
  const newOrder = Math.min(currentOrder + levels, 6); // 6 = INFORMATIONAL

  // Find the tier with this order
  const tiers: PriorityTier[] = [
    "CRITICAL",
    "URGENT",
    "HIGH",
    "MEDIUM",
    "LOW",
    "INFORMATIONAL",
  ];
  return tiers[newOrder - 1] || "INFORMATIONAL";
}

/**
 * Promote a tier by a number of levels
 */
function promoteTier(tier: PriorityTier, levels: number): PriorityTier {
  if (levels <= 0) return tier;

  const currentOrder = PRIORITY_ORDER[tier];
  const newOrder = Math.max(currentOrder - levels, 2); // 2 = URGENT (can't promote to CRITICAL)

  const tiers: PriorityTier[] = [
    "CRITICAL",
    "URGENT",
    "HIGH",
    "MEDIUM",
    "LOW",
    "INFORMATIONAL",
  ];
  return tiers[newOrder - 1] || "URGENT";
}

/**
 * Determine demotion level based on accuracy context
 */
function getDemotionLevel(context: AccuracyContext): number {
  // Unknown confidence = max demotion
  if (context.confidenceLevel === "unknown") {
    return 2;
  }

  // Low confidence = moderate demotion
  if (context.confidenceLevel === "low") {
    return 1;
  }

  // Poor badge with declining trend = moderate demotion
  if (context.smapeBadge === "poor" && context.trend === "declining") {
    return 1;
  }

  // No demotion for medium/high confidence
  return 0;
}

/**
 * Determine if action can be promoted
 */
function canPromote(context: AccuracyContext): boolean {
  return (
    context.confidenceLevel === "high" &&
    context.smapeBadge === "good" &&
    context.trend !== "declining"
  );
}

/**
 * Apply accuracy gating to a single action
 *
 * Returns the action with potentially adjusted tier and gating metadata.
 */
export function applyAccuracyGating(
  action: PriorityAction,
  context: AccuracyContext
): PriorityAction {
  // Check if action is exempt from gating
  const isExempt = GATING_RULES.exemptActions.has(action.id);
  if (isExempt) {
    return {
      ...action,
      accuracyGated: false,
    };
  }

  const demotionLevel = getDemotionLevel(context);
  const maxDemotion = GATING_RULES.maxDemotion[action.tier];
  const actualDemotion = Math.min(demotionLevel, maxDemotion);

  // Check for promotion opportunity
  const shouldPromote =
    canPromote(context) &&
    action.tier !== "CRITICAL" &&
    action.tier !== "URGENT" &&
    action.tier !== "HIGH";

  let newTier = action.tier;
  let adjustmentReason: string | undefined;

  if (actualDemotion > 0) {
    newTier = demoteTier(action.tier, actualDemotion);
    adjustmentReason =
      context.confidenceLevel === "unknown"
        ? "Insufficient forecast data"
        : "Low forecast confidence";
  } else if (shouldPromote && action.tier === "MEDIUM") {
    newTier = promoteTier(action.tier, 1);
    adjustmentReason = "High forecast confidence";
  }

  return {
    ...action,
    tier: newTier,
    originalTier: action.tier !== newTier ? action.tier : undefined,
    confidenceLevel: context.confidenceLevel,
    accuracyGated: action.tier !== newTier,
    adjustmentReason,
  };
}

/**
 * Apply accuracy gating to multiple actions
 */
export function applyAccuracyGatingToAll(
  actions: PriorityAction[],
  context: AccuracyContext
): PriorityAction[] {
  return actions.map((action) => applyAccuracyGating(action, context));
}

/**
 * Create a gated action from legacy priority format
 *
 * Converts the old { priority: number, text: string } format
 * to the new PriorityAction format with gating applied.
 */
export function createGatedAction(
  legacyAction: { priority: number; text: string; id?: string },
  context: AccuracyContext | null
): PriorityAction {
  const tier = legacyPriorityToTier(legacyAction.priority);

  const action: PriorityAction = {
    id: legacyAction.id || `action-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    tier,
    title: extractTitle(legacyAction.text),
    description: legacyAction.text,
    signals: [],
    confidenceLevel: context?.confidenceLevel || "unknown",
    accuracyGated: false,
  };

  // Apply gating if context available
  if (context) {
    return applyAccuracyGating(action, context);
  }

  return action;
}

/**
 * Extract title from action text
 * (Takes text before first colon or first 50 chars)
 */
function extractTitle(text: string): string {
  // Remove emoji prefixes
  const cleanText = text.replace(/^[^\w]+/, "").trim();

  // Try to extract title before colon
  const colonIndex = cleanText.indexOf(":");
  if (colonIndex > 0 && colonIndex < 60) {
    return cleanText.slice(0, colonIndex).trim();
  }

  // Fallback to first 50 chars
  if (cleanText.length <= 50) return cleanText;
  return cleanText.slice(0, 47) + "...";
}

/**
 * Get gating summary for display
 */
export function getGatingSummary(
  actions: PriorityAction[]
): {
  totalActions: number;
  gatedActions: number;
  demotedCount: number;
  promotedCount: number;
  averageConfidence: ConfidenceLevel;
} {
  const gatedActions = actions.filter((a) => a.accuracyGated);
  const demoted = gatedActions.filter(
    (a) =>
      a.originalTier &&
      PRIORITY_ORDER[a.tier] > PRIORITY_ORDER[a.originalTier]
  );
  const promoted = gatedActions.filter(
    (a) =>
      a.originalTier &&
      PRIORITY_ORDER[a.tier] < PRIORITY_ORDER[a.originalTier]
  );

  // Calculate average confidence
  const confidenceLevels = actions
    .map((a) => a.confidenceLevel)
    .filter((c) => c !== "unknown");

  let averageConfidence: ConfidenceLevel = "unknown";
  if (confidenceLevels.length > 0) {
    const highCount = confidenceLevels.filter((c) => c === "high").length;
    const mediumCount = confidenceLevels.filter((c) => c === "medium").length;

    if (highCount > confidenceLevels.length / 2) {
      averageConfidence = "high";
    } else if (highCount + mediumCount > confidenceLevels.length / 2) {
      averageConfidence = "medium";
    } else {
      averageConfidence = "low";
    }
  }

  return {
    totalActions: actions.length,
    gatedActions: gatedActions.length,
    demotedCount: demoted.length,
    promotedCount: promoted.length,
    averageConfidence,
  };
}

/**
 * Check if any actions were significantly affected by gating
 */
export function hasSignificantGating(actions: PriorityAction[]): boolean {
  // Check if any HIGH or URGENT actions were demoted
  return actions.some(
    (a) =>
      a.accuracyGated &&
      a.originalTier &&
      (a.originalTier === "URGENT" || a.originalTier === "HIGH")
  );
}
