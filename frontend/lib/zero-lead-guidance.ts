import { DataReadiness, ZeroLeadGuidance } from "./report-dto";
import { DEFAULT_READINESS_CONFIG, ReadinessConfig } from "./data-readiness";
import type { ReliabilityWarning } from "./report-dto";
import type { AccuracyContext } from "./accuracy-context";
import type {
  PriorityAction,
  PriorityTier,
  SignalContribution,
} from "./priority-types";
import { applyAccuracyGating } from "./accuracy-gating";
import type { GuidanceVariant } from "./guidance-experiment";
import { VARIANT_MESSAGING } from "./guidance-experiment";

type KPIMap = Record<string, number | null | undefined>;

// ============ Extracted Types ============

/** Normalized KPI metrics for guidance logic */
interface KPIMetrics {
  leads: number;
  conversions: number;
  clicks: number;
  spend: number;
}

/** State object passed to action creators */
interface GuidanceState {
  metrics: KPIMetrics;
  config: ReadinessConfig;
  signals: SignalContribution[];
  trackingLikelyIssue: boolean;
  accuracyContext?: AccuracyContext;
}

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

function getNumber(kpis: KPIMap, key: string, fallbackKey?: string): number {
  const raw = kpis[key] ?? (fallbackKey ? kpis[fallbackKey] : undefined);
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
    bullets.push(
      "Conversion tracking has not recorded a successful event yet."
    );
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
    bullets.unshift(
      "Tracking health warnings detected — confirm pixels and UTM parameters."
    );
  }

  // ENHANCEMENT: Priority-based action ordering
  // Critical actions (tracking issues) come first, followed by tactical, then strategic
  const actions: Array<{ priority: number; text: string }> = [];

  // CRITICAL: Tracking issues (priority 1)
  if (trackingLikelyIssue) {
    actions.push({
      priority: 1,
      text: "🔴 CRITICAL: Verify conversion tags fire by submitting a test lead (Tag Assistant or browser devtools).",
    });
  } else if (conversions === 0 && clicks > 0) {
    actions.push({
      priority: 1,
      text: "⚠️ Test conversion tracking: Submit a test lead to verify tags are firing correctly.",
    });
  }

  // HIGH: Zero leads require immediate attention (priority 2)
  if (leads === 0 && !trackingLikelyIssue) {
    actions.push({
      priority: 2,
      text: "Review campaign targeting and ensure forms/CTAs are active and accessible.",
    });

    if (clicks > 0) {
      actions.push({
        priority: 2,
        text: "Check landing page experience: Clicks are coming through but not converting to leads.",
      });
    }
  }

  // MEDIUM: Volume issues (priority 3)
  if (clicks < config.minClicksForCVR) {
    actions.push({
      priority: 3,
      text: `Increase daily budget or broaden targeting to drive at least ${config.minClicksForCVR} clicks this week.`,
    });
  }

  // LOW: Maintenance/monitoring (priority 4)
  if (leads > 0 && leads < config.minLeadsForCPL) {
    actions.push({
      priority: 4,
      text: "Keep campaigns running; CPL metrics unlock automatically once minimum lead volume is reached.",
    });
  }

  // DEFAULT: Waiting guidance (priority 5)
  if (!actions.length) {
    actions.push({
      priority: 5,
      text: "Monitor campaign performance over the next few days; this banner clears automatically as data accumulates.",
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
    readinessState: variant,
    variant, // Backwards compatibility
  };
}

/**
 * Build enhanced guidance with PriorityAction[] format
 *
 * This is the new entry point that returns fully-typed actions
 * with accuracy gating applied.
 *
 * REFACTORED: Decomposed from CC=22 monolith into focused helper functions.
 * Each step is now testable independently.
 */
export function buildEnhancedGuidance(params: ZeroLeadGuidanceParams): {
  guidance: ZeroLeadGuidance | null;
  actions: PriorityAction[];
  confidenceAdjusted: boolean;
  experimentVariant: GuidanceVariant;
} {
  const {
    kpis,
    readiness,
    thresholds,
    reliabilityWarnings = [],
    accuracyContext,
    experimentVariant = "control",
  } = params;

  // Step 1: Extract and normalize inputs
  const config = { ...DEFAULT_READINESS_CONFIG, ...thresholds };
  const metrics = extractKPIMetrics(kpis);
  const trackingLikelyIssue = hasTrackingIssues(reliabilityWarnings);

  // Step 2: Determine data readiness
  const inferredReadiness = inferReadiness(metrics, config, readiness);

  // Step 3: Early return if data is ready (no guidance needed)
  if (inferredReadiness === "ready") {
    return {
      guidance: null,
      actions: [],
      confidenceAdjusted: false,
      experimentVariant,
    };
  }

  // Step 4: Build context signals
  const signals = buildSignals(
    metrics,
    config,
    accuracyContext,
    trackingLikelyIssue
  );

  // Step 5: Create guidance state for action builders
  const state: GuidanceState = {
    metrics,
    config,
    signals,
    trackingLikelyIssue,
    accuracyContext,
  };

  // Step 6: Build priority actions
  const actions = buildPriorityActions(state);

  // Step 7: Apply accuracy gating
  const { gatedActions, confidenceAdjusted } = applyGatingToActions(
    actions,
    accuracyContext
  );

  // Step 8: Build legacy format for backwards compatibility
  const variant: "gathering" | "limited" =
    inferredReadiness === "gathering" ? "gathering" : "limited";

  const guidance = buildLegacyGuidance(
    variant,
    experimentVariant,
    gatedActions,
    metrics,
    config,
    trackingLikelyIssue
  );

  return {
    guidance,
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
    bullets.push(
      "Conversion tracking has not recorded a successful event yet."
    );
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
    bullets.unshift(
      "Tracking health warnings detected — confirm pixels and UTM parameters."
    );
  }

  return bullets;
}

// ============ Extracted Helper Functions ============

/**
 * Extract and normalize KPI metrics from raw kpi map
 */
function extractKPIMetrics(kpis: KPIMap): KPIMetrics {
  return {
    leads: getNumber(kpis, "Leads", "leads"),
    conversions: getNumber(kpis, "Conversions", "conversions"),
    clicks: getNumber(kpis, "Clicks", "clicks"),
    spend: getNumber(kpis, "Spend", "spend"),
  };
}

/**
 * Infer data readiness from metrics
 */
function inferReadiness(
  metrics: KPIMetrics,
  config: ReadinessConfig,
  explicitReadiness?: DataReadiness
): DataReadiness {
  if (explicitReadiness) return explicitReadiness;

  if (metrics.leads === 0) return "gathering";
  if (metrics.leads < config.minLeadsForCPL) return "limited";
  return "ready";
}

/**
 * Check if reliability warnings indicate tracking issues
 */
function hasTrackingIssues(reliabilityWarnings: ReliabilityWarning[]): boolean {
  return reliabilityWarnings.some(warning =>
    TRACKING_WARNING_CODES.has(warning.code)
  );
}

/**
 * Build signal contributions from metrics and context
 */
function buildSignals(
  metrics: KPIMetrics,
  config: ReadinessConfig,
  accuracyContext?: AccuracyContext,
  trackingLikelyIssue?: boolean
): SignalContribution[] {
  const signals: SignalContribution[] = [
    {
      source: "leads_count",
      value: metrics.leads,
      impact: metrics.leads === 0 ? "negative" : "neutral",
      weight: 1.0,
    },
    {
      source: "conversions_count",
      value: metrics.conversions,
      impact: metrics.conversions === 0 ? "negative" : "neutral",
      weight: 0.8,
    },
    {
      source: "clicks_count",
      value: metrics.clicks,
      impact: metrics.clicks < config.minClicksForCVR ? "negative" : "neutral",
      weight: 0.6,
    },
    {
      source: "spend_amount",
      value: metrics.spend,
      impact:
        metrics.spend < config.minSpendForEfficiency ? "negative" : "neutral",
      weight: 0.4,
    },
  ];

  if (accuracyContext) {
    signals.push(
      {
        source: "forecast_confidence",
        value: accuracyContext.confidenceLevel,
        impact:
          accuracyContext.confidenceLevel === "low" ? "negative" : "positive",
        weight: 0.7,
      },
      {
        source: "forecast_trend",
        value: accuracyContext.trend,
        impact: accuracyContext.trend === "declining" ? "negative" : "neutral",
        weight: 0.5,
      },
      {
        source: "smape_badge",
        value: accuracyContext.smapeBadge,
        impact: accuracyContext.smapeBadge === "poor" ? "negative" : "positive",
        weight: 0.6,
      }
    );
  }

  if (trackingLikelyIssue) {
    signals.push({
      source: "reliability_warnings",
      value: true,
      impact: "negative",
      weight: 1.0,
    });
  }

  return signals;
}

/**
 * Create a priority action with common defaults
 */
function createAction(
  id: string,
  tier: PriorityTier,
  title: string,
  description: string,
  signals: SignalContribution[],
  accuracyContext?: AccuracyContext,
  actionUrl?: string
): PriorityAction {
  return {
    id,
    tier,
    title,
    description,
    actionUrl,
    signals,
    confidenceLevel: accuracyContext?.confidenceLevel || "unknown",
    accuracyGated: false,
  };
}

/**
 * Create tracking-related actions (CRITICAL tier)
 */
function createTrackingActions(state: GuidanceState): PriorityAction[] {
  const { metrics, signals, trackingLikelyIssue, accuracyContext } = state;
  const actions: PriorityAction[] = [];

  if (trackingLikelyIssue) {
    actions.push(
      createAction(
        "tracking_issue",
        "CRITICAL",
        "Verify conversion tracking",
        "Tracking health warnings detected. Verify conversion tags fire by submitting a test lead (Tag Assistant or browser devtools).",
        signals.filter(s => s.source === "reliability_warnings"),
        accuracyContext,
        "/settings/tracking"
      )
    );
  } else if (metrics.conversions === 0 && metrics.clicks > 0) {
    actions.push(
      createAction(
        "pixel_verification",
        "CRITICAL",
        "Test conversion tracking",
        "Submit a test lead to verify tags are firing correctly. Clicks are registering but no conversions recorded.",
        signals.filter(
          s => s.source === "conversions_count" || s.source === "clicks_count"
        ),
        accuracyContext,
        "/settings/tracking"
      )
    );
  }

  return actions;
}

/**
 * Create zero-leads actions (URGENT tier)
 */
function createZeroLeadsActions(state: GuidanceState): PriorityAction[] {
  const { metrics, signals, trackingLikelyIssue, accuracyContext } = state;
  const actions: PriorityAction[] = [];

  if (metrics.leads === 0 && !trackingLikelyIssue) {
    actions.push(
      createAction(
        "zero_leads_targeting",
        "URGENT",
        "Review campaign targeting",
        "No verified leads captured. Review campaign targeting and ensure forms/CTAs are active and accessible.",
        signals.filter(s => s.source === "leads_count"),
        accuracyContext
      )
    );

    if (metrics.clicks > 0) {
      actions.push(
        createAction(
          "landing_page_check",
          "URGENT",
          "Check landing page experience",
          "Clicks are coming through but not converting to leads. Review landing page for friction points.",
          signals.filter(
            s => s.source === "clicks_count" || s.source === "leads_count"
          ),
          accuracyContext
        )
      );
    }
  }

  return actions;
}

/**
 * Create volume-related actions (HIGH tier)
 */
function createVolumeActions(state: GuidanceState): PriorityAction[] {
  const { metrics, config, signals, accuracyContext } = state;
  const actions: PriorityAction[] = [];

  if (metrics.clicks < config.minClicksForCVR) {
    actions.push(
      createAction(
        "increase_traffic",
        "HIGH",
        "Increase traffic volume",
        `Increase daily budget or broaden targeting to drive at least ${config.minClicksForCVR} clicks this week.`,
        signals.filter(s => s.source === "clicks_count"),
        accuracyContext
      )
    );
  }

  return actions;
}

/**
 * Create maintenance actions (MEDIUM tier)
 */
function createMaintenanceActions(state: GuidanceState): PriorityAction[] {
  const { metrics, config, signals, accuracyContext } = state;
  const actions: PriorityAction[] = [];

  if (metrics.leads > 0 && metrics.leads < config.minLeadsForCPL) {
    actions.push(
      createAction(
        "maintain_campaigns",
        "MEDIUM",
        "Continue data collection",
        "Keep campaigns running. CPL metrics unlock automatically once minimum lead volume is reached.",
        signals.filter(s => s.source === "leads_count"),
        accuracyContext
      )
    );
  }

  return actions;
}

/**
 * Create default monitoring action (LOW tier)
 */
function createDefaultAction(state: GuidanceState): PriorityAction {
  const { signals, accuracyContext } = state;

  return createAction(
    "monitor_performance",
    "LOW",
    "Monitor campaign performance",
    "Monitor campaign performance over the next few days. This guidance clears automatically as data accumulates.",
    signals,
    accuracyContext
  );
}

/**
 * Build all priority actions based on guidance state
 */
function buildPriorityActions(state: GuidanceState): PriorityAction[] {
  const actions: PriorityAction[] = [
    ...createTrackingActions(state),
    ...createZeroLeadsActions(state),
    ...createVolumeActions(state),
    ...createMaintenanceActions(state),
  ];

  // Add default action if no specific actions were created
  if (actions.length === 0) {
    actions.push(createDefaultAction(state));
  }

  return actions;
}

/**
 * Apply accuracy gating to actions if context is available
 */
function applyGatingToActions(
  actions: PriorityAction[],
  accuracyContext?: AccuracyContext
): { gatedActions: PriorityAction[]; confidenceAdjusted: boolean } {
  if (!accuracyContext) {
    return { gatedActions: actions, confidenceAdjusted: false };
  }

  const gatedActions = actions.map(action =>
    applyAccuracyGating(action, accuracyContext)
  );
  const confidenceAdjusted = gatedActions.some(a => a.accuracyGated);

  return { gatedActions, confidenceAdjusted };
}

/**
 * Build legacy guidance format with variant-specific messaging
 */
function buildLegacyGuidance(
  variant: "gathering" | "limited",
  experimentVariant: GuidanceVariant,
  gatedActions: PriorityAction[],
  metrics: KPIMetrics,
  config: ReadinessConfig,
  trackingLikelyIssue: boolean
): ZeroLeadGuidance {
  const messaging = VARIANT_MESSAGING[experimentVariant];
  const headline = messaging.headlines[variant];

  const bullets = buildBullets(
    metrics.leads,
    metrics.conversions,
    metrics.clicks,
    metrics.spend,
    trackingLikelyIssue,
    config
  );

  const legacyActions = gatedActions.map(a =>
    messaging.actionPrefix
      ? `${messaging.actionPrefix}${a.description}`
      : a.description
  );

  return {
    headline,
    bullets: Array.from(new Set(bullets)).slice(0, 5),
    actions: Array.from(new Set(legacyActions)).slice(0, 4),
    readinessState: variant,
    variant, // Backwards compatibility
  };
}
