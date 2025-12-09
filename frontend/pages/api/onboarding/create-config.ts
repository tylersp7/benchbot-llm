import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { requireAuthOrg } from "@/lib/server/auth";
import { buildDashboardConfig } from "@/lib/server/dashboard-generator";
import {
  saveDashboardConfig,
  saveOnboardingAnswers,
  upsertDataSources,
  type DataSourceDescriptor,
} from "@/lib/server/onboarding-config";
import { getNormalizedCoverage } from "@/lib/server/coverage";

const onboardingSchema = z.object({
  industry: z.string().optional(),
  geography: z.string().optional(),
  goals: z.array(z.string()).min(1).max(8),
  experienceLevel: z.string().optional(),
  mode: z.enum(["essentials", "pro", "simplified"]).optional(),
  dataSources: z.array(z.string()).optional(),
  qualityWarnings: z.array(z.string()).optional(),
  hasForecastData: z.boolean().optional(),
});

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const auth = await requireAuthOrg(req);

    const parsed = onboardingSchema.safeParse(req.body);
    if (!parsed.success) {
      return res
        .status(400)
        .json({ error: "Invalid request", details: parsed.error.flatten() });
    }

    const payload = parsed.data;
    const resolvedMode =
      payload.mode ??
      (payload.experienceLevel?.toLowerCase() === "beginner"
        ? "essentials"
        : "pro");

    const normalizedCoverage = await getNormalizedCoverage(auth.orgId);

    const dashboardConfig = buildDashboardConfig({
      industry: payload.industry,
      geography: payload.geography,
      goals: payload.goals,
      experienceLevel: payload.experienceLevel,
      dataSources: payload.dataSources ?? [],
      mode: resolvedMode,
      qualityWarnings: payload.qualityWarnings,
      hasForecastData: payload.hasForecastData,
      normalizedCoverage,
    });

    const dataSourceDescriptors: DataSourceDescriptor[] = (
      payload.dataSources ?? []
    ).map(source => ({
      sourceType: source,
      status: "connected",
      metadata: { via: "onboarding" },
    }));

    const [onboardingId, dashboardConfigId] = await Promise.all([
      saveOnboardingAnswers(auth.orgId, auth.userId, {
        industry: payload.industry,
        geography: payload.geography,
        goals: payload.goals,
        experienceLevel: payload.experienceLevel,
        mode: resolvedMode,
        qualityWarnings: payload.qualityWarnings,
        hasForecastData: payload.hasForecastData,
      }),
      (async () => {
        await upsertDataSources(auth.orgId, dataSourceDescriptors);
        return saveDashboardConfig(auth.orgId, dashboardConfig);
      })(),
    ]);

    return res.status(200).json({
      ok: true,
      onboardingId,
      dashboardConfigId,
      config: dashboardConfig,
    });
  } catch (error) {
    console.error("[onboarding/create-config] failed", error);
    const status = (error as { status?: number }).status ?? 500;
    const message = (error as Error).message ?? "Unexpected error";
    return res.status(status).json({ error: message });
  }
}
