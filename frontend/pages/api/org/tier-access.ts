/**
 * Tier Access API
 *
 * GET /api/org/tier-access
 *
 * Returns the organization's subscription tier and feature access info.
 * Used by frontend components to gate features and show upgrade CTAs.
 *
 * @module pages/api/org/tier-access
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { getAuth } from "@clerk/nextjs/server";
import { getOrgLimits, getUpgradeCTA } from "@/lib/server/tier-limits";
import type { TierLimits, SubscriptionTier } from "@/lib/server/tier-limits";

export interface TierAccessResponse {
  ok: boolean;
  tier: SubscriptionTier;
  limits: TierLimits;
  features: {
    simulator: boolean;
    reports: boolean;
    api: boolean;
    whiteLabel: boolean;
  };
  quotas: {
    dataSources: { max: number; unlimited: boolean };
    teamMembers: { max: number; unlimited: boolean };
    recommendations: { max: number; unlimited: boolean };
    forecastDays: number;
  };
  upgradeCTAs: {
    dataSources: {
      title: string;
      description: string;
      targetTier: SubscriptionTier;
    };
    recommendations: {
      title: string;
      description: string;
      targetTier: SubscriptionTier;
    };
    simulator: {
      title: string;
      description: string;
      targetTier: SubscriptionTier;
    };
    reports: {
      title: string;
      description: string;
      targetTier: SubscriptionTier;
    };
    api: { title: string; description: string; targetTier: SubscriptionTier };
  };
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<TierAccessResponse | { ok: false; error: string }>
) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  const { orgId } = getAuth(req);
  if (!orgId) {
    return res.status(401).json({ ok: false, error: "Unauthorized" });
  }

  try {
    const limits = await getOrgLimits(orgId);

    const response: TierAccessResponse = {
      ok: true,
      tier: limits.tier,
      limits,
      features: {
        simulator: limits.canAccessSimulator,
        reports: limits.canExportReports,
        api: limits.canUseApi,
        whiteLabel: limits.canWhiteLabel,
      },
      quotas: {
        dataSources: {
          max: limits.maxDataSources,
          unlimited: limits.maxDataSources === -1,
        },
        teamMembers: {
          max: limits.maxTeamMembers,
          unlimited: limits.maxTeamMembers === -1,
        },
        recommendations: {
          max: limits.maxRecommendationsUnlocked,
          unlimited: limits.maxRecommendationsUnlocked === -1,
        },
        forecastDays: limits.forecastDays,
      },
      upgradeCTAs: {
        dataSources: getUpgradeCTA("data_sources"),
        recommendations: getUpgradeCTA("recommendations"),
        simulator: getUpgradeCTA("simulator"),
        reports: getUpgradeCTA("reports"),
        api: getUpgradeCTA("api"),
      },
    };

    // Cache for 5 minutes
    res.setHeader("Cache-Control", "private, max-age=300");
    return res.status(200).json(response);
  } catch (error) {
    console.error("[api/org/tier-access] Error:", error);
    return res
      .status(500)
      .json({ ok: false, error: "Failed to fetch tier access" });
  }
}
