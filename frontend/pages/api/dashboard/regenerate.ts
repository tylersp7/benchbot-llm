import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { requireAuthOrg } from "@/lib/server/auth";
import { buildDashboardConfig } from "@/lib/server/dashboard-generator";
import {
  getActiveDataSources,
  loadLatestOnboardingAnswers,
  saveDashboardConfig,
} from "@/lib/server/onboarding-config";

const regenerateSchema = z.object({
  mode: z.enum(["essentials", "pro", "simplified"]).optional(),
  industry: z.string().optional(),
  geography: z.string().optional(),
  goals: z.array(z.string()).optional(),
  dataSources: z.array(z.string()).optional(),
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
    const parsed = regenerateSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res
        .status(400)
        .json({ error: "Invalid request", details: parsed.error.flatten() });
    }

    const overrides = parsed.data;
    const priorAnswers = await loadLatestOnboardingAnswers(auth.orgId);
    const fallbackGoals = priorAnswers?.goals ?? [];
    const goals = overrides.goals ?? fallbackGoals;

    if (goals.length === 0) {
      return res
        .status(400)
        .json({ error: "Goals are required to regenerate a dashboard config" });
    }

    const dataSources =
      overrides.dataSources ?? (await getActiveDataSources(auth.orgId)) ?? [];

    const mode =
      overrides.mode ??
      (priorAnswers?.experienceLevel?.toLowerCase() === "beginner"
        ? "essentials"
        : "pro");

    const dashboardConfig = buildDashboardConfig({
      industry: overrides.industry ?? priorAnswers?.industry,
      geography:
        overrides.geography ?? (priorAnswers?.geography as string | undefined),
      goals,
      experienceLevel: priorAnswers?.experienceLevel,
      dataSources,
      mode,
    });

    const dashboardConfigId = await saveDashboardConfig(
      auth.orgId,
      dashboardConfig
    );

    return res.status(200).json({
      ok: true,
      dashboardConfigId,
      config: dashboardConfig,
    });
  } catch (error) {
    console.error("[dashboard/regenerate] failed", error);
    const status = (error as { status?: number }).status ?? 500;
    const message = (error as Error).message ?? "Unexpected error";
    return res.status(status).json({ error: message });
  }
}
