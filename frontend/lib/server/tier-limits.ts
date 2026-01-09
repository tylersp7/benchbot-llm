/**
 * Tier Limits Utility
 *
 * Server-side utilities for checking subscription tier permissions
 * and feature gating. Used by API routes to enforce tier limits.
 */

import { withPgClient } from "./db";

// Tier names ordered from lowest to highest
export type SubscriptionTier = "free" | "essentials" | "pro" | "enterprise";

// Order for tier comparison (higher index = higher tier)
const TIER_ORDER: SubscriptionTier[] = [
  "free",
  "essentials",
  "pro",
  "enterprise",
];

export interface TierLimits {
  tier: SubscriptionTier;
  maxDataSources: number; // -1 = unlimited
  maxTeamMembers: number; // -1 = unlimited
  maxRecommendationsUnlocked: number; // -1 = unlimited
  forecastDays: number;
  canAccessSimulator: boolean;
  canExportReports: boolean;
  canUseApi: boolean;
  canWhiteLabel: boolean;
}

// Default limits (fallback if DB not available)
const DEFAULT_TIER_LIMITS: Record<SubscriptionTier, TierLimits> = {
  free: {
    tier: "free",
    maxDataSources: 1,
    maxTeamMembers: 1,
    maxRecommendationsUnlocked: 1,
    forecastDays: 7,
    canAccessSimulator: false,
    canExportReports: false,
    canUseApi: false,
    canWhiteLabel: false,
  },
  essentials: {
    tier: "essentials",
    maxDataSources: 5,
    maxTeamMembers: 5,
    maxRecommendationsUnlocked: 3,
    forecastDays: 30,
    canAccessSimulator: true,
    canExportReports: true,
    canUseApi: false,
    canWhiteLabel: false,
  },
  pro: {
    tier: "pro",
    maxDataSources: -1,
    maxTeamMembers: -1,
    maxRecommendationsUnlocked: -1,
    forecastDays: 90,
    canAccessSimulator: true,
    canExportReports: true,
    canUseApi: true,
    canWhiteLabel: true,
  },
  enterprise: {
    tier: "enterprise",
    maxDataSources: -1,
    maxTeamMembers: -1,
    maxRecommendationsUnlocked: -1,
    forecastDays: 180,
    canAccessSimulator: true,
    canExportReports: true,
    canUseApi: true,
    canWhiteLabel: true,
  },
};

// In-memory cache for tier limits (refreshed every 5 minutes)
let cachedLimits: Record<SubscriptionTier, TierLimits> | null = null;
let cacheExpiry = 0;
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

/**
 * Fetch tier limits from database with caching
 */
export async function getTierLimits(): Promise<
  Record<SubscriptionTier, TierLimits>
> {
  const now = Date.now();

  if (cachedLimits && now < cacheExpiry) {
    return cachedLimits;
  }

  try {
    const limits = await withPgClient(async client => {
      const result = await client.query<{
        tier: string;
        max_data_sources: number;
        max_team_members: number;
        max_recommendations_unlocked: number;
        forecast_days: number;
        can_access_simulator: boolean;
        can_export_reports: boolean;
        can_use_api: boolean;
        can_white_label: boolean;
      }>("SELECT * FROM tier_limits");

      const limitsMap: Record<SubscriptionTier, TierLimits> = {
        ...DEFAULT_TIER_LIMITS,
      };

      for (const row of result.rows) {
        const tier = row.tier as SubscriptionTier;
        if (TIER_ORDER.includes(tier)) {
          limitsMap[tier] = {
            tier,
            maxDataSources: row.max_data_sources,
            maxTeamMembers: row.max_team_members,
            maxRecommendationsUnlocked: row.max_recommendations_unlocked,
            forecastDays: row.forecast_days,
            canAccessSimulator: row.can_access_simulator,
            canExportReports: row.can_export_reports,
            canUseApi: row.can_use_api,
            canWhiteLabel: row.can_white_label,
          };
        }
      }

      return limitsMap;
    });

    cachedLimits = limits;
    cacheExpiry = now + CACHE_TTL_MS;
    return limits;
  } catch (error) {
    // If DB fails, return defaults
    console.warn(
      "[tier-limits] Failed to fetch from DB, using defaults:",
      error
    );
    return DEFAULT_TIER_LIMITS;
  }
}

/**
 * Get the subscription tier for an organization
 */
export async function getOrgTier(orgId: string): Promise<SubscriptionTier> {
  try {
    const result = await withPgClient(async client => {
      const res = await client.query<{ subscription_tier: string }>(
        "SELECT subscription_tier FROM orgs WHERE org_id = $1",
        [orgId]
      );
      return res.rows[0]?.subscription_tier || "free";
    });

    // Validate tier is valid
    if (TIER_ORDER.includes(result as SubscriptionTier)) {
      return result as SubscriptionTier;
    }

    return "free";
  } catch (error) {
    console.warn("[tier-limits] Failed to get org tier:", error);
    return "free";
  }
}

/**
 * Get limits for an organization by fetching its tier
 */
export async function getOrgLimits(orgId: string): Promise<TierLimits> {
  const [tier, allLimits] = await Promise.all([
    getOrgTier(orgId),
    getTierLimits(),
  ]);
  return allLimits[tier];
}

/**
 * Check if a tier is at or above a minimum tier
 */
export function isTierAtLeast(
  tier: SubscriptionTier,
  minTier: SubscriptionTier
): boolean {
  return TIER_ORDER.indexOf(tier) >= TIER_ORDER.indexOf(minTier);
}

/**
 * Check if org can add another data source
 */
export async function canAddDataSource(
  orgId: string
): Promise<{ allowed: boolean; reason?: string }> {
  const limits = await getOrgLimits(orgId);

  if (limits.maxDataSources === -1) {
    return { allowed: true };
  }

  const currentCount = await withPgClient(async client => {
    const res = await client.query<{ count: string }>(
      "SELECT COUNT(DISTINCT provider_id) as count FROM org_provider_connections WHERE org_id = $1 AND status = 'connected'",
      [orgId]
    );
    return parseInt(res.rows[0]?.count || "0", 10);
  });

  if (currentCount >= limits.maxDataSources) {
    return {
      allowed: false,
      reason: `Your ${limits.tier} plan allows up to ${limits.maxDataSources} data source${limits.maxDataSources === 1 ? "" : "s"}. Upgrade to connect more.`,
    };
  }

  return { allowed: true };
}

/**
 * Check if org can add another team member
 */
export async function canAddTeamMember(
  orgId: string
): Promise<{ allowed: boolean; reason?: string }> {
  const limits = await getOrgLimits(orgId);

  if (limits.maxTeamMembers === -1) {
    return { allowed: true };
  }

  const currentCount = await withPgClient(async client => {
    const res = await client.query<{ count: string }>(
      "SELECT COUNT(*) as count FROM org_members WHERE org_id = $1",
      [orgId]
    );
    return parseInt(res.rows[0]?.count || "0", 10);
  });

  if (currentCount >= limits.maxTeamMembers) {
    return {
      allowed: false,
      reason: `Your ${limits.tier} plan allows up to ${limits.maxTeamMembers} team member${limits.maxTeamMembers === 1 ? "" : "s"}. Upgrade to invite more.`,
    };
  }

  return { allowed: true };
}

/**
 * Check if org can access a feature
 */
export async function canAccessFeature(
  orgId: string,
  feature: "simulator" | "reports" | "api" | "white_label"
): Promise<{ allowed: boolean; reason?: string }> {
  const limits = await getOrgLimits(orgId);

  const featureMap: Record<
    typeof feature,
    { allowed: boolean; name: string; minTier: SubscriptionTier }
  > = {
    simulator: {
      allowed: limits.canAccessSimulator,
      name: "Scenario Simulator",
      minTier: "essentials",
    },
    reports: {
      allowed: limits.canExportReports,
      name: "Report exports",
      minTier: "essentials",
    },
    api: { allowed: limits.canUseApi, name: "API access", minTier: "pro" },
    white_label: {
      allowed: limits.canWhiteLabel,
      name: "White-labeling",
      minTier: "pro",
    },
  };

  const { allowed, name, minTier } = featureMap[feature];

  if (!allowed) {
    return {
      allowed: false,
      reason: `${name} requires ${minTier} or higher. Upgrade to unlock this feature.`,
    };
  }

  return { allowed: true };
}

/**
 * Get the number of recommendations that should be unlocked for an org
 */
export async function getUnlockedRecommendationCount(
  orgId: string
): Promise<number> {
  const limits = await getOrgLimits(orgId);
  return limits.maxRecommendationsUnlocked;
}

/**
 * Get the forecast horizon allowed for an org
 */
export async function getForecastDaysAllowed(orgId: string): Promise<number> {
  const limits = await getOrgLimits(orgId);
  return limits.forecastDays;
}

/**
 * Check if a specific recommendation index should be locked
 */
export async function isRecommendationLocked(
  orgId: string,
  index: number
): Promise<boolean> {
  const unlockedCount = await getUnlockedRecommendationCount(orgId);

  // -1 means unlimited
  if (unlockedCount === -1) {
    return false;
  }

  // Lock recommendations beyond the unlocked count (0-indexed)
  return index >= unlockedCount;
}

/**
 * Get upgrade CTA info for a feature
 */
export function getUpgradeCTA(
  feature:
    | "data_sources"
    | "team_members"
    | "recommendations"
    | "simulator"
    | "reports"
    | "api"
    | "forecast"
): { title: string; description: string; targetTier: SubscriptionTier } {
  const ctaMap: Record<
    typeof feature,
    { title: string; description: string; targetTier: SubscriptionTier }
  > = {
    data_sources: {
      title: "Connect More Platforms",
      description:
        "Upgrade to connect additional ad platforms and get a complete picture of your marketing performance.",
      targetTier: "essentials",
    },
    team_members: {
      title: "Grow Your Team",
      description:
        "Upgrade to invite more team members and collaborate on your marketing analytics.",
      targetTier: "essentials",
    },
    recommendations: {
      title: "Unlock All Recommendations",
      description:
        "Upgrade to see all AI-powered recommendations and maximize your ad performance.",
      targetTier: "essentials",
    },
    simulator: {
      title: "Access Scenario Simulator",
      description:
        "Model different budget scenarios and see projected outcomes before you spend.",
      targetTier: "essentials",
    },
    reports: {
      title: "Export Custom Reports",
      description:
        "Generate and download professional reports to share with stakeholders.",
      targetTier: "essentials",
    },
    api: {
      title: "Enable API Access",
      description:
        "Integrate BenchBot AI data into your own tools and workflows.",
      targetTier: "pro",
    },
    forecast: {
      title: "Extend Forecast Horizon",
      description:
        "Get longer-range forecasts to plan your marketing strategy months ahead.",
      targetTier: "essentials",
    },
  };

  return ctaMap[feature];
}

// Clear cache (for testing)
export function clearTierLimitsCache(): void {
  cachedLimits = null;
  cacheExpiry = 0;
}

/**
 * Upgrade trigger feature types for attribution tracking
 */
export type UpgradeTriggerFeature =
  | "locked_recommendation"
  | "data_source_limit"
  | "team_member_limit"
  | "forecast_limit"
  | "simulator_locked"
  | "reports_locked"
  | "api_locked"
  | "pricing_page"
  | "settings_billing"
  | "trial_ending"
  | "usage_warning"
  | "email_cta"
  | "other";

/**
 * Track an upgrade trigger event (server-side)
 * Records when a user hits a tier limit or sees an upgrade CTA
 */
export async function trackUpgradeTrigger(
  orgId: string,
  trigger: UpgradeTriggerFeature,
  context?: Record<string, unknown>
): Promise<string | null> {
  try {
    const limits = await getOrgLimits(orgId);

    const result = await withPgClient(async client => {
      const insertResult = await client.query<{ id: string }>(
        `INSERT INTO upgrade_events (
          org_id, trigger_feature, trigger_context, from_tier
        ) VALUES ($1, $2, $3, $4)
        RETURNING id`,
        [
          orgId,
          trigger,
          context ? JSON.stringify(context) : null,
          limits.tier,
        ]
      );
      return insertResult.rows[0]?.id ?? null;
    });

    return result;
  } catch (error) {
    // Log but don't throw - tracking should never block the main flow
    console.warn(
      `[tier-limits] Failed to track upgrade trigger '${trigger}' for org ${orgId}:`,
      error
    );
    return null;
  }
}

/**
 * Get upgrade CTA with tracking info
 * Returns CTA info plus a function to track the click
 */
export function getUpgradeCTAWithTracking(
  feature: Parameters<typeof getUpgradeCTA>[0],
  triggerFeature: UpgradeTriggerFeature
): {
  title: string;
  description: string;
  targetTier: SubscriptionTier;
  triggerFeature: UpgradeTriggerFeature;
} {
  const cta = getUpgradeCTA(feature);
  return {
    ...cta,
    triggerFeature,
  };
}
