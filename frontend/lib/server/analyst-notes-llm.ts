import OpenAI from "openai";
import type { AnalystNote } from "./analyst-notes";
import { fetchLatestAnalystNotes } from "./analyst-notes";
import { fetchGeoMetrics } from "./geo";
import { runForecastV2 } from "./forecasting-v2";
import { getActiveDataSources, loadLatestOnboardingAnswers } from "./onboarding-config";
import { withPgClient } from "./db";

export type AnalystContext = {
  onboarding: Awaited<ReturnType<typeof loadLatestOnboardingAnswers>> | null;
  dataSources: string[];
  recentNotes: AnalystNote[];
  geoMetrics: Awaited<ReturnType<typeof fetchGeoMetrics>>;
  forecastSample?: Awaited<ReturnType<typeof runForecastV2>>;
  metricsSummary?: {
    spend?: number;
    conversions?: number;
    cpa?: number;
    ctr?: number;
    cvr?: number;
  };
};

export async function assembleAnalystContext(orgId: string): Promise<AnalystContext> {
  const [onboarding, dataSources, recentNotes, geoMetrics, metricsSummary] = await Promise.all([
    loadLatestOnboardingAnswers(orgId),
    getActiveDataSources(orgId),
    fetchLatestAnalystNotes(orgId, 3),
    fetchGeoMetrics(orgId, "state", 20),
    fetchLatestMetrics(orgId),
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
    metricsSummary,
  };
}

export async function generateAnalystResponse(
  prompt: string,
  context: AnalystContext,
  mode: "essentials" | "pro" | "simplified"
): Promise<string> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return buildFallbackResponse(prompt, context, mode);
  }

  const client = new OpenAI({ apiKey });

  const systemPrompt =
    mode === "essentials"
      ? "You are a friendly marketing analyst. Use plain language, no jargon, max 3 sentences. Summarize the key change and give one action. Do not invent data. If unsure, say what to check."
      : mode === "simplified"
        ? "You write concise, reassuring notes for small business owners. Max 3 sentences. Avoid statistics; give one clear action. Do not fabricate numbers."
        : "You are a detailed analyst for a marketing agency. Provide a concise paragraph with metric context and one recommended action. Avoid fabrications; if data is missing, note the gap.";

  const userPrompt = buildUserPrompt(prompt, context);

  try {
    const completion = await client.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      temperature: mode === "pro" ? 0.3 : 0.2,
      max_tokens: 220,
    });

    return completion.choices[0]?.message?.content ?? buildFallbackResponse(prompt, context, mode);
  } catch {
    return buildFallbackResponse(prompt, context, mode);
  }
}

async function fetchLatestMetrics(orgId: string): Promise<AnalystContext["metricsSummary"]> {
  return withPgClient(async client => {
    const result = await client.query<{
      spend: number;
      clicks: number;
      conversions: number;
    }>(
      `
        SELECT
          SUM(spend) AS spend,
          SUM(clicks) AS clicks,
          SUM(conversions) AS conversions
        FROM facts_daily
        WHERE org_id = $1
          AND day >= CURRENT_DATE - INTERVAL '30 days'
      `,
      [orgId]
    );

    const row = result.rows[0];
    if (!row) return undefined;
    const spend = Number(row.spend ?? 0);
    const clicks = Number(row.clicks ?? 0);
    const conversions = Number(row.conversions ?? 0);
    const ctr = clicks > 0 ? clicks / Math.max(1, clicks * 50) : undefined; // placeholder scaling
    const cvr = clicks > 0 ? conversions / clicks : undefined;
    const cpa = conversions > 0 ? spend / conversions : undefined;
    return { spend, conversions, ctr, cvr, cpa };
  });
}

function buildUserPrompt(prompt: string, context: AnalystContext): string {
  const lines: string[] = [];
  lines.push(`Prompt: ${prompt}`);
  if (context.onboarding) {
    if (context.onboarding.industry) lines.push(`Industry: ${context.onboarding.industry}`);
    if (context.onboarding.goals?.length) lines.push(`Goals: ${context.onboarding.goals.join(", ")}`);
    if (context.onboarding.experienceLevel)
      lines.push(`Experience: ${context.onboarding.experienceLevel}`);
  }
  if (context.dataSources.length) {
    lines.push(`Data sources: ${context.dataSources.join(", ")}`);
  }
  if (context.geoMetrics.length) {
    const top = context.geoMetrics[0];
    lines.push(
      `Geo highlight: ${top.geoType.toUpperCase()} ${top.geoCode} ${top.metric}=${top.value.toFixed(1)}`
    );
  }
  if (context.forecastSample?.points?.length) {
    const next = context.forecastSample.points[0];
    lines.push(`Forecast: ${next.date} ≈ ${next.forecast.toFixed(1)} (model=${context.forecastSample.modelUsed})`);
  }
  if (context.metricsSummary) {
    const { spend, conversions, cpa, ctr, cvr } = context.metricsSummary;
    if (spend) lines.push(`Spend (approx): $${spend.toFixed(0)}`);
    if (conversions) lines.push(`Conversions (approx): ${conversions.toFixed(0)}`);
    if (cpa) lines.push(`CPA (approx): $${cpa.toFixed(2)}`);
    if (ctr) lines.push(`CTR (approx): ${(ctr * 100).toFixed(2)}%`);
    if (cvr) lines.push(`CVR (approx): ${(cvr * 100).toFixed(2)}%`);
  }
  if (context.recentNotes.length) {
    lines.push(
      `Recent notes: ${context.recentNotes
        .slice(0, 2)
        .map(n => n.content)
        .join(" || ")}`
    );
  }
  return lines.join("\n");
}

function buildFallbackResponse(
  prompt: string,
  context: AnalystContext,
  mode: "essentials" | "pro" | "simplified"
): string {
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
    lines.push(`Top geo metric: ${top.geoType} ${top.geoCode} ${top.metric}=${top.value.toFixed(1)}`);
  }
  if (context.forecastSample?.points?.length) {
    const next = context.forecastSample.points[0];
    lines.push(`Forecast: ${next.date} ≈ ${next.forecast.toFixed(1)}`);
  }
  lines.push(`Prompt: ${prompt}`);
  lines.push("LLM unavailable; showing fallback summary.");
  return lines.join("\n");
}
