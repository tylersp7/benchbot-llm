import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";
import { buildDashboardConfig } from "@/lib/server/dashboard-generator";
import {
  getActiveDataSources,
  loadLatestOnboardingAnswers,
  saveDashboardConfig,
} from "@/lib/server/onboarding-config";
import { getNormalizedCoverage } from "@/lib/server/coverage";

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

    const [answers, activeSources, normalizedCoverage] = await Promise.all([
      loadLatestOnboardingAnswers(auth.orgId),
      getActiveDataSources(auth.orgId),
      getNormalizedCoverage(auth.orgId),
    ]);

    if (!answers) {
      return res.status(400).json({ error: "No onboarding answers found" });
    }

    const config = buildDashboardConfig({
      industry: answers.industry,
      geography:
        typeof answers.geography === "string"
          ? answers.geography
          : (answers.geography as { label?: string })?.label,
      goals: answers.goals ?? [],
      experienceLevel: answers.experienceLevel,
      dataSources: activeSources,
      mode: answers.mode,
      qualityWarnings: answers.qualityWarnings,
      hasForecastData: answers.hasForecastData,
      normalizedCoverage,
    });

    const dashboardConfigId = await saveDashboardConfig(auth.orgId, config);

    return res.status(200).json({ ok: true, dashboardConfigId, config });
  } catch (error) {
    console.error("[dashboard/regenerate] failed", error);
    const status = (error as { status?: number }).status ?? 500;
    const message = (error as Error).message ?? "Unexpected error";
    return res.status(status).json({ error: message });
  }
}
