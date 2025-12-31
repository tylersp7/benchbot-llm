/**
 * Guidance A/B Experiment Infrastructure
 *
 * Provides variant assignment and tracking for the Zero-Lead Guidance
 * A/B testing experiment. Uses deterministic hashing for consistent
 * variant assignment per organization.
 *
 * INTEGRATION:
 * - Uses existing A/B testing framework from lib/server/ab-testing.ts
 * - Client tracking via lib/analytics.ts
 * - Database tables from migration 067
 */

// ============ Experiment Configuration ============

export const GUIDANCE_EXPERIMENT_KEY = "zero-lead-guidance-v1";
export const GUIDANCE_EXPERIMENT_NAME = "Zero Lead Guidance Messaging";

export type GuidanceVariant = "control" | "actionable" | "educational";

export interface GuidanceExperimentConfig {
  key: string;
  name: string;
  description: string;
  hypothesis: string;
  variants: Record<GuidanceVariant, { weight: number; description: string }>;
  primaryMetric: string;
  secondaryMetrics: string[];
}

export const GUIDANCE_EXPERIMENT_CONFIG: GuidanceExperimentConfig = {
  key: GUIDANCE_EXPERIMENT_KEY,
  name: GUIDANCE_EXPERIMENT_NAME,
  description:
    "Testing different messaging approaches for zero-lead guidance to improve user action rates",
  hypothesis:
    "More actionable messaging will increase guidance action click-through rates by 15%",
  variants: {
    control: {
      weight: 34,
      description: "Current default messaging",
    },
    actionable: {
      weight: 33,
      description: "Direct CTAs with numbered steps",
    },
    educational: {
      weight: 33,
      description: "Extended explanations with learning context",
    },
  },
  primaryMetric: "guidance_action_ctr",
  secondaryMetrics: [
    "time_to_first_lead",
    "guidance_feedback_score",
    "guidance_dismiss_rate",
  ],
};

// ============ Variant Assignment ============

/**
 * Simple hash function for deterministic variant assignment
 * Uses djb2 algorithm for fast, well-distributed hashing
 */
function hashCode(str: string): number {
  let hash = 5381;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) + hash + str.charCodeAt(i);
    hash = hash & hash; // Convert to 32-bit integer
  }
  return hash;
}

/**
 * Assign a guidance variant based on organization ID
 *
 * Uses deterministic hashing so the same org always gets the same variant.
 * This ensures consistent user experience and valid experiment results.
 *
 * Distribution:
 * - 0-33: control (34%)
 * - 34-66: actionable (33%)
 * - 67-99: educational (33%)
 *
 * @param orgId - The organization's unique identifier
 * @returns The assigned variant for this organization
 */
export function assignGuidanceVariant(orgId: string): GuidanceVariant {
  const hash = hashCode(orgId + GUIDANCE_EXPERIMENT_KEY);
  const bucket = Math.abs(hash) % 100;

  const { control, actionable } = GUIDANCE_EXPERIMENT_CONFIG.variants;
  const controlThreshold = control.weight;
  const actionableThreshold = controlThreshold + actionable.weight;

  if (bucket < controlThreshold) {
    return "control";
  }
  if (bucket < actionableThreshold) {
    return "actionable";
  }
  return "educational";
}

/**
 * Get variant display name for UI/logging
 */
export function getVariantDisplayName(variant: GuidanceVariant): string {
  const names: Record<GuidanceVariant, string> = {
    control: "Control (Default)",
    actionable: "Actionable",
    educational: "Educational",
  };
  return names[variant];
}

/**
 * Check if experiment is active based on status
 * In production, this would check the database experiment status
 */
export function isExperimentActive(): boolean {
  // For initial rollout, can be controlled via env var
  return process.env.GUIDANCE_EXPERIMENT_ACTIVE === "true";
}

// ============ Variant-Specific Messaging ============

export interface VariantMessaging {
  headlines: {
    gathering: string;
    limited: string;
  };
  actionPrefix: string;
  bulletStyle: "default" | "numbered" | "contextual";
}

export const VARIANT_MESSAGING: Record<GuidanceVariant, VariantMessaging> = {
  control: {
    headlines: {
      gathering: "Gathering data — derived KPIs are temporarily hidden.",
      limited: "Limited sample — keep traffic flowing to firm up CPL/CVR.",
    },
    actionPrefix: "",
    bulletStyle: "default",
  },
  actionable: {
    headlines: {
      gathering: "Complete these steps to unlock your campaign insights",
      limited: "Almost there! A few more actions to stabilize your metrics",
    },
    actionPrefix: "→ ",
    bulletStyle: "numbered",
  },
  educational: {
    headlines: {
      gathering:
        "Learning phase: Here's what's happening behind the scenes",
      limited:
        "Building confidence: Why we need more data before showing full metrics",
    },
    actionPrefix: "💡 ",
    bulletStyle: "contextual",
  },
};

/**
 * Get messaging configuration for a variant
 */
export function getVariantMessaging(variant: GuidanceVariant): VariantMessaging {
  return VARIANT_MESSAGING[variant];
}

// ============ Tracking Event Types ============

/**
 * Event properties for guidance tracking
 * These extend the base analytics events
 */
export interface GuidanceTrackingProps {
  /** The guidance variant (gathering/limited) */
  variant: "gathering" | "limited";
  /** The experiment variant (control/actionable/educational) */
  experimentVariant: GuidanceVariant;
  /** Number of bullets shown */
  bulletsCount: number;
  /** Number of actions shown */
  actionsCount: number;
  /** Organization ID for backend correlation */
  orgId?: string;
}

export interface GuidanceActionClickProps extends GuidanceTrackingProps {
  /** The action text that was clicked */
  actionText: string;
  /** Position of the action (0-indexed) */
  actionIndex: number;
}

export interface GuidanceDismissProps extends GuidanceTrackingProps {
  /** Time the guidance was visible in milliseconds */
  timeVisibleMs: number;
}

export interface GuidanceFeedbackProps extends GuidanceTrackingProps {
  /** Whether the user found the guidance helpful */
  helpful: boolean;
}

// ============ Server-Side Helpers ============

/**
 * Record a guidance served observation
 * Call this when guidance is generated on the server
 */
export function createGuidanceObservation(
  orgId: string,
  variant: GuidanceVariant
): {
  experimentKey: string;
  variant: GuidanceVariant;
  orgId: string;
  metricName: string;
  value: number;
} {
  return {
    experimentKey: GUIDANCE_EXPERIMENT_KEY,
    variant,
    orgId,
    metricName: "guidance_served",
    value: 1,
  };
}

/**
 * Record a guidance action conversion
 * Call this when a user clicks a guidance action
 */
export function createGuidanceConversion(
  orgId: string,
  variant: GuidanceVariant,
  actionIndex: number
): {
  experimentKey: string;
  variant: GuidanceVariant;
  orgId: string;
  metricName: string;
  value: number;
  metadata: Record<string, unknown>;
} {
  return {
    experimentKey: GUIDANCE_EXPERIMENT_KEY,
    variant,
    orgId,
    metricName: "guidance_action_clicked",
    value: 1,
    metadata: { actionIndex },
  };
}
