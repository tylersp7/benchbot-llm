import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { getAuth } from "@clerk/nextjs/server";
import { requireAuthOrg } from "@/lib/server/auth";
import {
  getActiveDataSources,
  loadLatestOnboardingAnswers,
  saveDashboardConfig,
  upsertDataSources,
  updateOnboardingQualityMetadata,
} from "@/lib/server/onboarding-config";
import { buildDashboardConfig } from "@/lib/server/dashboard-generator";
import { getNormalizedCoverage } from "@/lib/server/coverage";
import { syncDataSources } from "@/lib/server/data-source-sync";
import { invalidateOrgCache, withIdempotencyHandler } from "@/lib/redis";
import { recordActivationMilestone } from "@/lib/server/activation-tracking";

const syncSchema = z.object({
  dataSources: z.array(z.string()).min(1),
});

async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const auth = await requireAuthOrg(req);
    const parsed = syncSchema.safeParse(req.body);

    if (!parsed.success) {
      return res
        .status(400)
        .json({ error: "Invalid request", details: parsed.error.flatten() });
    }

    const payload = parsed.data;
    const normalizedCoverage = await getNormalizedCoverage(auth.orgId);
    await upsertDataSources(
      auth.orgId,
      payload.dataSources.map(source => ({ sourceType: source }))
    );

    // Pull latest onboarding answers to preserve goals/industry/mode
    const answers = await loadLatestOnboardingAnswers(auth.orgId);
    if (!answers || !answers.goals || answers.goals.length === 0) {
      return res.status(400).json({
        error: "Cannot regenerate dashboard: onboarding goals not found",
      });
    }

    const { results, qualityWarnings } = await syncDataSources(
      auth.orgId,
      undefined
    );
    const combinedWarnings = Array.from(
      new Set([...(answers?.qualityWarnings ?? []), ...qualityWarnings])
    );
    const hasSyncData = results.some(result => result.inserted > 0);

    const config = buildDashboardConfig({
      industry: answers.industry,
      geography:
        typeof answers.geography === "string" ? answers.geography : undefined,
      goals: answers.goals,
      experienceLevel: answers.experienceLevel,
      dataSources: payload.dataSources,
      mode: answers.mode ?? "essentials",
      normalizedCoverage,
      qualityWarnings: combinedWarnings,
      hasForecastData: hasSyncData,
    });

    await updateOnboardingQualityMetadata(auth.orgId, {
      qualityWarnings: combinedWarnings,
      hasForecastData: hasSyncData,
    });

    const dashboardConfigId = await saveDashboardConfig(auth.orgId, config);
    const active = await getActiveDataSources(auth.orgId);

    // Invalidate Redis cache since synced data affects all dashboard caches
    invalidateOrgCache(auth.orgId).catch(err => {
      console.warn("[data-sources/sync] Failed to invalidate cache:", err);
    });

    // Record activation milestones (fire-and-forget, don't block response)
    recordActivationMilestone(auth.orgId, "connection").catch(() => {});
    if (hasSyncData) {
      recordActivationMilestone(auth.orgId, "sync").catch(() => {});
    }

    return res.status(200).json({
      ok: true,
      dashboardConfigId,
      dataSources: active,
      config,
      qualityWarnings: combinedWarnings,
      syncResults: results,
    });
  } catch (error) {
    console.error("[data-sources/sync] failed", error);
    const status = (error as { status?: number }).status ?? 500;
    const message = (error as Error).message ?? "Unexpected error";
    return res.status(status).json({ error: message });
  }
}

// Apply idempotency (30 min TTL) to prevent duplicate sync operations
export default withIdempotencyHandler({
  getOrgId: req => getAuth(req).orgId ?? null,
  getUserId: req => getAuth(req).userId ?? null,
  hashFields: ["dataSources"], // Only hash the dataSources array for deduplication
})(handler);
