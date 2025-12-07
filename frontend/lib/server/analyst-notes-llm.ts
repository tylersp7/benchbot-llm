import type { AnalystNote } from "./analyst-notes";
import { fetchLatestAnalystNotes } from "./analyst-notes";
import { fetchGeoMetrics } from "./geo";
import { runForecastV2 } from "./forecasting-v2";
import { getActiveDataSources, loadLatestOnboardingAnswers } from "./onboarding-config";

export type AnalystContext = {
  onboarding: Awaited<ReturnType<typeof loadLatestOnboardingAnswers>> | null;
  dataSources: string[];
  recentNotes: AnalystNote[];
  geoMetrics: Awaited<ReturnType<typeof fetchGeoMetrics>>;
  forecastSample?: Awaited<ReturnType<typeof runForecastV2>>;
};

export async function assembleAnalystContext(orgId: string): Promise<AnalystContext> {
  const [onboarding, dataSources, recentNotes, geoMetrics] = await Promise.all([
    loadLatestOnboardingAnswers(orgId),
    getActiveDataSources(orgId),
    fetchLatestAnalystNotes(orgId, 3),
    fetchGeoMetrics(orgId, "state", 20),
  ]);

  let forecastSample: AnalystContext["forecastSample"];
  try {
    forecastSample = await runForecastV2(
      orgId,
      "spend",
      [
        { date: "2025-11-28", value: 100 },
        { date: "2025-11-29", value: 120 },
        { date: "2025-11-30", value: 130 },
        { date: "2025-12-01", value: 125 },
        { date: "2025-12-02", value: 135 },
        { date: "2025-12-03", value: 140 },
        { date: "2025-12-04", value: 150 },
      ],
      "pro",
      7
    );
  } catch {
    forecastSample = undefined;
  }

  return {
    onboarding,
    dataSources,
    recentNotes,
    geoMetrics,
    forecastSample,
  };
}

export async function generateAnalystResponse(
  prompt: string,
  context: AnalystContext,
  mode: "essentials" | "pro" | "simplified"
): Promise<string> {
  // Placeholder deterministic response; replace with LLM call.
  const lines: string[] = [];
  lines.push(`Mode: ${mode}`);
  if (context.onboarding?.industry) {
    lines.push(`Industry: ${context.onboarding.industry}`);
  }
  if (context.dataSources.length) {
    lines.push(`Data sources: ${context.dataSources.join(", ")}`);
  }
  if (context.geoMetrics.length) {
    const top = context.geoMetrics[0];
    lines.push(`Top geo metric: ${top.geoType} ${top.geoCode} ${top.metric}=${top.value}`);
  }
  if (context.forecastSample?.points?.length) {
    const next = context.forecastSample.points[0];
    lines.push(`Forecast: ${next.date} ≈ ${next.forecast.toFixed(1)}`);
  }
  lines.push(`Prompt: ${prompt}`);
  return lines.join("\n");
}
