import { DataReadiness, ZeroLeadGuidance } from "./report-dto";
import {
  DEFAULT_READINESS_CONFIG,
  ReadinessConfig,
} from "./data-readiness";
import type { ReliabilityWarning } from "./report-dto";
import type { AccuracyContext } from "./accuracy-context";
import type { PriorityAction, SignalContribution } from "./priority-types";
import { applyAccuracyGating } from "./accuracy-gating";
import type { GuidanceVariant } from "./guidance-experiment";
import { VARIANT_MESSAGING } from "./guidance-experiment";

type KPIMap = Record<string, number | null | undefined>;

export interface ZeroLeadGuidanceParams {
  kpis: KPIMap;
  readiness?: DataReadiness;
  thresholds?: Partial<ReadinessConfig>;
  reliabilityWarnings?: ReliabilityWarning[];
  /** Optional accuracy context for confidence-based priority adjustment */
  accuracyContext?: AccuracyContext;
  /** Optional experiment variant for A/B testing different messaging */
  experimentVariant?: GuidanceVariant;
}

const TRACKING_WARNING_CODES = new Set<ReliabilityWarning["code"]>([
  "TRACKING_SUSPECT",
  "DATA_GAP",
]);

function getNumber(
  kpis: KPIMap,
  key: string,
  fallbackKey?: string
): number {
  const raw =
    kpis[key] ??
    (fallbackKey ? kpis[fallbackKey] : undefined);
  if (raw === null || raw === undefined) return 0;
  if (typeof raw === "string") {
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return Number.isFinite(raw) ? Number(raw) : 0;
}

export function buildZeroLeadGuidance({
  kpis,
  readiness,
  thresholds,
  reliabilityWarnings = [],
}: ZeroLeadGuidanceParams): ZeroLeadGuidance | null {
  const config = { ...DEFAULT_READINESS_CONFIG, ...thresholds };

  const leads = getNumber(kpis, "Leads", "leads");
  const conversions = getNumber(kpis, "Conversions", "conversions");
  const clicks = getNumber(kpis, "Clicks", "clicks");
  const spend = getNumber(kpis, "Spend", "spend");

  const inferredReadiness: DataReadiness =
    readiness ||
    (leads === 0
      ? "gathering"
      : leads < config.minLeadsForCPL
      ? "limited"
      : "ready");

  if (inferredReadiness === "ready") {
    return null;
  }

  const trackingLikelyIssue = reliabilityWarnings.some(warning =>
    TRACKING_WARNING_CODES.has(warning.code)
  );

  const variant: "gathering" | "limited" =
    inferredReadiness === "gathering" ? "gathering" : "limited";

  const bullets: string[] = [];

  if (leads === 0) {
    bullets.push("No verified leads captured in the current period.");
  } else {
    bullets.push(
      `${leads} lead${leads === 1 ? "" : "s"} recorded — unlock stable CPL after ${config.minLeadsForCPL} leads.`
    );
  }

  if (conversions === 0) {
    bullets.push("Conversion tracking has not recorded a successful event yet.");
  } else if (conversions < config.minConversionsForCVR) {
    bullets.push(
      `Only ${conversions} conversion${conversions === 1 ? "" : "s"} so far; CVR stabilizes after ${config.minConversionsForCVR}.`
    );
  }

  if (clicks < config.minClicksForCVR) {
    bullets.push(
      `Clicks below ${config.minClicksForCVR}; capture more traffic to solidify conversion rates.`
    );
  }

  if (spend < config.minSpendForEfficiency) {
    bullets.push(
      `Spend under $${config.minSpendForEfficiency}; efficiency metrics will fluctuate until more budget is deployed.`
    );
  }

  if (trackingLikelyIssue) {
    bullets.unshift("Tracking health warnings detected — confirm pixels and UTM parameters.");
  }

  // ENHANCEMENT: Priority-based action ordering
  // Critical actions (tracking issues) come first, followed by tactical, then strategic
  const actions: Array<{ priority: number; text: string }> = [];

  // CRITICAL: Tracking issues (priority 1)
  if (trackingLikelyIssue) {
    actions.push({
      priority: 1,
      text: "🔴 CRITICAL: Verify conversion tags fire by submitting a test lead (Tag Assistant or browser devtools)."
    });
  } else if (conversions === 0 && clicks > 0) {
    actions.push({
      priority: 1,
      text: "⚠️ Test conversion tracking: Submit a test lead to verify tags are firing correctly."
    });
  }

  // HIGH: Zero leads require immediate attention (priority 2)
  if (leads === 0 && !trackingLikelyIssue) {
    actions.push({
      priority: 2,
      text: "Review campaign targeting and ensure forms/CTAs are active and accessible."
    });

    if (clicks > 0) {
      actions.push({
        priority: 2,
        text: "Check landing page experience: Clicks are coming through but not converting to leads."
      });
    }
  }

  // MEDIUM: Volume issues (priority 3)
  if (clicks < config.minClicksForCVR) {
    actions.push({
      priority: 3,
      text: `Increase daily budget or broaden targeting to drive at least ${config.minClicksForCVR} clicks this week.`
    });
  }

  // LOW: Maintenance/monitoring (priority 4)
  if (leads > 0 && leads < config.minLeadsForCPL) {
    actions.push({
      priority: 4,
      text: "Keep campaigns running; CPL metrics unlock automatically once minimum lead volume is reached."
    });
  }

  // DEFAULT: Waiting guidance (priority 5)
  if (!actions.length) {
    actions.push({
      priority: 5,
      text: "Monitor campaign performance over the next few days; this banner clears automatically as data accumulates."
    });
  }

  // Sort by priority and extract text
  const sortedActions = actions
    .sort((a, b) => a.priority - b.priority)
    .map(a => a.text);

  const headline =
    variant === "gathering"
      ? "Gathering data — derived KPIs are temporarily hidden."
      : "Limited sample — keep traffic flowing to firm up CPL/CVR.";

  return {
    headline,
    bullets: Array.from(new Set(bullets)).slice(0, 5),
    actions: Array.from(new Set(sortedActions)).slice(0, 4),
    variant,
  };
}

/**
 * Build enhanced guidance with PriorityAction[] format
 *
 * This is the new entry point that returns fully-typed actions
 * with accuracy gating applied.
 */
export function buildEnhancedGuidance(
  params: ZeroLeadGuidanceParams
): {
  guidance: ZeroLeadGuidance | null;
  actions: PriorityAction[];
  confidenceAdjusted: boolean;
  experimentVariant: GuidanceVariant;
} {
  const { kpis, readiness, thresholds, reliabilityWarnings = [], accuracyContext, experimentVariant = "control" } = params;
  const config = { ...DEFAULT_READINESS_CONFIG, ...thresholds };

  const leads = getNumber(kpis, "Leads", "leads");
  const conversions = getNumber(kpis, "Conversions", "conversions");
  const clicks = getNumber(kpis, "Clicks", "clicks");
  const spend = getNumber(kpis, "Spend", "spend");

  const inferredReadiness: DataReadiness =
    readiness ||
    (leads === 0
      ? "gathering"
      : leads < config.minLeadsForCPL
      ? "limited"
      : "ready");

  // Build signals for context
  const signals: SignalContribution[] = [
    { source: "leads_count", value: leads, impact: leads === 0 ? "negative" : "neutral", weight: 1.0 },
    { source: "conversions_count", value: conversions, impact: conversions === 0 ? "negative" : "neutral", weight: 0.8 },
    { source: "clicks_count", value: clicks, impact: clicks < config.minClicksForCVR ? "negative" : "neutral", weight: 0.6 },
    { source: "spend_amount", value: spend, impact: spend < config.minSpendForEfficiency ? "negative" : "neutral", weight: 0.4 },
  ];

  if (accuracyContext) {
    signals.push(
      { source: "forecast_confidence", value: accuracyContext.confidenceLevel, impact: accuracyContext.confidenceLevel === "low" ? "negative" : "positive", weight: 0.7 },
      { source: "forecast_trend", value: accuracyContext.trend, impact: accuracyContext.trend === "declining" ? "negative" : "neutral", weight: 0.5 },
      { source: "smape_badge", value: accuracyContext.smapeBadge, impact: accuracyContext.smapeBadge === "poor" ? "negative" : "positive", weight: 0.6 }
    );
  }

  const trackingLikelyIssue = reliabilityWarnings.some(warning =>
    TRACKING_WARNING_CODES.has(warning.code)
  );

  if (trackingLikelyIssue) {
    signals.push({ source: "reliability_warnings", value: true, impact: "negative", weight: 1.0 });
  }

  // If ready, return empty actions
  if (inferredReadiness === "ready") {
    return {
      guidance: null,
      actions: [],
      confidenceAdjusted: false,
      experimentVariant,
    };
  }

  // Build priority actions (enhanced format)
  const actions: PriorityAction[] = [];

  // CRITICAL: Tracking issues (priority 1)
  if (trackingLikelyIssue) {
    actions.push({
      id: "tracking_issue",
      tier: "CRITICAL",
      title: "Verify conversion tracking",
      description: "Tracking health warnings detected. Verify conversion tags fire by submitting a test lead (Tag Assistant or browser devtools).",
      actionUrl: "/settings/tracking",
      signals: signals.filter(s => s.source === "reliability_warnings"),
      confidenceLevel: accuracyContext?.confidenceLevel || "unknown",
      accuracyGated: false,
    });
  } else if (conversions === 0 && clicks > 0) {
    actions.push({
      id: "pixel_verification",
      tier: "CRITICAL",
      title: "Test conversion tracking",
      description: "Submit a test lead to verify tags are firing correctly. Clicks are registering but no conversions recorded.",
      actionUrl: "/settings/tracking",
      signals: signals.filter(s => s.source === "conversions_count" || s.source === "clicks_count"),
      confidenceLevel: accuracyContext?.confidenceLevel || "unknown",
      accuracyGated: false,
    });
  }

  // URGENT: Zero leads (priority 2)
  if (leads === 0 && !trackingLikelyIssue) {
    actions.push({
      id: "zero_leads_targeting",
      tier: "URGENT",
      title: "Review campaign targeting",
      description: "No verified leads captured. Review campaign targeting and ensure forms/CTAs are active and accessible.",
      signals: signals.filter(s => s.source === "leads_count"),
      confidenceLevel: accuracyContext?.confidenceLevel || "unknown",
      accuracyGated: false,
    });

    if (clicks > 0) {
      actions.push({
        id: "landing_page_check",
        tier: "URGENT",
        title: "Check landing page experience",
        description: "Clicks are coming through but not converting to leads. Review landing page for friction points.",
        signals: signals.filter(s => s.source === "clicks_count" || s.source === "leads_count"),
        confidenceLevel: accuracyContext?.confidenceLevel || "unknown",
        accuracyGated: false,
      });
    }
  }

  // HIGH: Volume issues (priority 3)
  if (clicks < config.minClicksForCVR) {
    actions.push({
      id: "increase_traffic",
      tier: "HIGH",
      title: "Increase traffic volume",
      description: `Increase daily budget or broaden targeting to drive at least ${config.minClicksForCVR} clicks this week.`,
      signals: signals.filter(s => s.source === "clicks_count"),
      confidenceLevel: accuracyContext?.confidenceLevel || "unknown",
      accuracyGated: false,
    });
  }

  // MEDIUM: Maintenance (priority 4)
  if (leads > 0 && leads < config.minLeadsForCPL) {
    actions.push({
      id: "maintain_campaigns",
      tier: "MEDIUM",
      title: "Continue data collection",
      description: "Keep campaigns running. CPL metrics unlock automatically once minimum lead volume is reached.",
      signals: signals.filter(s => s.source === "leads_count"),
      confidenceLevel: accuracyContext?.confidenceLevel || "unknown",
      accuracyGated: false,
    });
  }

  // LOW: Default monitoring (priority 5)
  if (actions.length === 0) {
    actions.push({
      id: "monitor_performance",
      tier: "LOW",
      title: "Monitor campaign performance",
      description: "Monitor campaign performance over the next few days. This guidance clears automatically as data accumulates.",
      signals,
      confidenceLevel: accuracyContext?.confidenceLevel || "unknown",
      accuracyGated: false,
    });
  }

  // Apply accuracy gating if context available
  let gatedActions = actions;
  let confidenceAdjusted = false;

  if (accuracyContext) {
    gatedActions = actions.map(action => applyAccuracyGating(action, accuracyContext));
    confidenceAdjusted = gatedActions.some(a => a.accuracyGated);
  }

  // Build legacy guidance format for backwards compatibility
  const variant: "gathering" | "limited" =
    inferredReadiness === "gathering" ? "gathering" : "limited";

  // Use experiment variant-specific messaging
  const messaging = VARIANT_MESSAGING[experimentVariant];
  const headline = messaging.headlines[variant];

  // Build bullets with variant-specific styling
  const bullets = buildBullets(leads, conversions, clicks, spend, trackingLikelyIssue, config);

  // Apply action prefix for variant styling
  const legacyActions = gatedActions.map(a =>
    messaging.actionPrefix ? `${messaging.actionPrefix}${a.description}` : a.description
  );

  return {
    guidance: {
      headline,
      bullets: Array.from(new Set(bullets)).slice(0, 5),
      actions: Array.from(new Set(legacyActions)).slice(0, 4),
      variant,
    },
    actions: gatedActions,
    confidenceAdjusted,
    experimentVariant,
  };
}

/**
 * Build bullet points for guidance
 * (Extracted for reuse)
 */
function buildBullets(
  leads: number,
  conversions: number,
  clicks: number,
  spend: number,
  trackingLikelyIssue: boolean,
  config: ReadinessConfig
): string[] {
  const bullets: string[] = [];

  if (leads === 0) {
    bullets.push("No verified leads captured in the current period.");
  } else {
    bullets.push(
      `${leads} lead${leads === 1 ? "" : "s"} recorded — unlock stable CPL after ${config.minLeadsForCPL} leads.`
    );
  }

  if (conversions === 0) {
    bullets.push("Conversion tracking has not recorded a successful event yet.");
  } else if (conversions < config.minConversionsForCVR) {
    bullets.push(
      `Only ${conversions} conversion${conversions === 1 ? "" : "s"} so far; CVR stabilizes after ${config.minConversionsForCVR}.`
    );
  }

  if (clicks < config.minClicksForCVR) {
    bullets.push(
      `Clicks below ${config.minClicksForCVR}; capture more traffic to solidify conversion rates.`
    );
  }

  if (spend < config.minSpendForEfficiency) {
    bullets.push(
      `Spend under $${config.minSpendForEfficiency}; efficiency metrics will fluctuate until more budget is deployed.`
    );
  }

  if (trackingLikelyIssue) {
    bullets.unshift("Tracking health warnings detected — confirm pixels and UTM parameters.");
  }

  return bullets;
}
