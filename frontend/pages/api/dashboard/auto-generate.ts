import { NextApiRequest, NextApiResponse } from "next";
import { authenticateApiRequest } from "@/lib/server/auth";
import { withPgClient } from "@/lib/server/db";
import { createLogger } from "@/lib/logger";
import {
  selectDashboardTemplate,
  generateWidgetsForDashboard,
  getDefaultKpis,
} from "@/lib/server/dashboard-templates";

const logger = createLogger("dashboard-auto-generate");

interface DashboardConfig {
  mode: "essentials" | "pro" | "simplified";
  widgets: Array<{
    id: string;
    position: number;
    config?: Record<string, unknown>;
  }>;
  kpis: string[];
  industry: string;
  geo: string;
  data_sources: string[];
  templateId?: string;
  primaryGoal?: string;
  budgetRange?: string;
}

const handler = async (req: NextApiRequest, res: NextApiResponse) => {
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  try {
    const { orgId } = await authenticateApiRequest(req);

    logger.info(`Auto-generating dashboard for org: ${orgId}`);

    const { rows: onboardingRows, orgTier } = await withPgClient(
      async client => {
        const onboardingPromise = client.query(
          `SELECT industry, geography, goals, experience_level, mode,
                  primary_goal, budget_range, website_url
           FROM user_onboarding_answers
           WHERE org_id = $1
           ORDER BY created_at DESC
           LIMIT 1`,
          [orgId]
        );
        const tierPromise = client.query<{ subscription_tier: string | null }>(
          `SELECT subscription_tier FROM orgs WHERE org_id = $1`,
          [orgId]
        );
        const [onboardingResult, tierResult] = await Promise.all([
          onboardingPromise,
          tierPromise,
        ]);
        return {
          rows: onboardingResult.rows,
          orgTier: tierResult.rows[0]?.subscription_tier ?? null,
        };
      }
    );

    const onboardingAnswers = onboardingRows[0] || {};

    const mode: "essentials" | "pro" =
      orgTier === "pro" || orgTier === "enterprise" ? "pro" : "essentials";

    // 2. Fetch connected data sources
    const { rows: connectionRows } = await withPgClient(async client => {
      return client.query(
        `SELECT p.code as provider_code
         FROM org_provider_connections opc
         JOIN providers p ON opc.provider_id = p.id
         WHERE opc.org_id = $1 AND opc.status = 'active'`,
        [orgId]
      );
    });

    const connectedProviders = connectionRows.map(row => row.provider_code);

    // 3. Select appropriate dashboard template based on industry and primary goal
    const industry = onboardingAnswers?.industry || undefined;
    const primaryGoal = onboardingAnswers?.primary_goal || undefined;
    const budgetRange = onboardingAnswers?.budget_range || undefined;

    const template = selectDashboardTemplate(industry, primaryGoal);
    logger.info(
      `Selected template: ${template.id} for industry: ${industry}, goal: ${primaryGoal}`
    );

    // 4. Generate widgets based on template and connected sources
    const widgets = generateWidgetsForDashboard(template, connectedProviders, {
      includeForecasting: true,
      includeGeoMap:
        mode === "pro" ||
        ["local", "regional"].includes(
          onboardingAnswers?.geography?.scope || ""
        ),
      budgetRange,
    });

    // 5. Get default KPIs
    const kpis = getDefaultKpis(template, connectedProviders);

    // 6. Compose final config
    const generatedConfig: DashboardConfig = {
      mode,
      widgets,
      kpis,
      industry: industry || "general",
      geo:
        typeof onboardingAnswers?.geography === "object"
          ? JSON.stringify(onboardingAnswers.geography)
          : onboardingAnswers?.geography || "national",
      data_sources: connectedProviders,
      templateId: template.id,
      primaryGoal,
      budgetRange,
    };

    // 7. Save the generated configuration to the database
    await withPgClient(async client => {
      await client.query(
        `INSERT INTO dashboard_configs (org_id, mode, config_json, data_sources, industry, geo)
         VALUES ($1, $2, $3::jsonb, $4::text[], $5, $6)
         ON CONFLICT (org_id) DO UPDATE SET
           mode = EXCLUDED.mode,
           config_json = EXCLUDED.config_json,
           data_sources = EXCLUDED.data_sources,
           industry = EXCLUDED.industry,
           geo = EXCLUDED.geo,
           updated_at = now()
         RETURNING id`,
        [
          orgId,
          mode,
          JSON.stringify(generatedConfig),
          connectedProviders,
          industry || "general",
          generatedConfig.geo,
        ]
      );
    });

    logger.info("Dashboard auto-generation complete", {
      context: {
        templateId: template.id,
        widgetCount: widgets.length,
        kpiCount: kpis.length,
        mode,
      },
    });

    res.status(200).json({ ok: true, data: generatedConfig });
  } catch (error) {
    logger.error(
      "Error during dashboard auto-generation:",
      error instanceof Error ? error : undefined
    );
    const message =
      error instanceof Error ? error.message : "An unexpected error occurred";
    res.status(500).json({ ok: false, error: message });
  }
};

export default handler;
