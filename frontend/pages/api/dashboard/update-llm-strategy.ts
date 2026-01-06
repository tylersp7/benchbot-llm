/**
 * Update Dashboard Config with LLM Strategy
 *
 * POST /api/dashboard/update-llm-strategy
 *
 * Merges LLM-generated strategy recommendations into the existing
 * dashboard configuration. Called after onboarding to enhance the
 * dashboard with AI-personalized layouts.
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { requireAuthOrg } from "@/lib/server/auth";
import { withPgClient } from "@/lib/server/db";
import { createLogger } from "@/lib/logger";

const logger = createLogger("update-llm-strategy");

const LlmStrategySchema = z.object({
  layoutTemplateId: z.string(),
  widgets: z.array(
    z.object({
      id: z.string(),
      type: z.string(),
      title: z.string(),
      importance: z.string(),
    })
  ),
  uiTone: z.enum(["plain", "balanced", "analyst"]),
  initialKpis: z.array(z.string()),
  recommendedDataSources: z.array(z.string()),
  nextSteps: z.array(z.string()).optional(),
});

const RequestSchema = z.object({
  llmStrategy: LlmStrategySchema,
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

    const parsed = RequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res
        .status(400)
        .json({ error: "Invalid request", details: parsed.error.flatten() });
    }

    const { llmStrategy } = parsed.data;

    // Fetch existing dashboard config
    const { rows: existingRows } = await withPgClient(async client => {
      return client.query(
        `SELECT id, config_json FROM public.dashboard_configs WHERE org_id = $1`,
        [auth.orgId]
      );
    });

    if (existingRows.length === 0) {
      return res.status(404).json({ error: "Dashboard config not found" });
    }

    const existingConfig = existingRows[0].config_json || {};
    const configId = existingRows[0].id;

    // Merge LLM strategy into existing config
    const updatedConfig = {
      ...existingConfig,
      llmStrategy: {
        layoutTemplateId: llmStrategy.layoutTemplateId,
        uiTone: llmStrategy.uiTone,
        initialKpis: llmStrategy.initialKpis,
        recommendedDataSources: llmStrategy.recommendedDataSources,
        nextSteps: llmStrategy.nextSteps,
        generatedAt: new Date().toISOString(),
      },
      // Update widget selection based on LLM recommendations if in essentials mode
      ...(existingConfig.mode === "essentials" && {
        widgets: llmStrategy.widgets.slice(0, 7).map(w => ({
          id: w.id,
          name: w.title,
          type: w.type,
          importance: w.importance,
        })),
        selection: llmStrategy.widgets.slice(0, 7).map(w => w.id),
        order: llmStrategy.widgets.slice(0, 7).map(w => w.id),
      }),
    };

    // Save updated config
    await withPgClient(async client => {
      return client.query(
        `UPDATE public.dashboard_configs
         SET config_json = $1, updated_at = NOW()
         WHERE id = $2`,
        [JSON.stringify(updatedConfig), configId]
      );
    });

    logger.info(
      `Updated dashboard config with LLM strategy for org: ${auth.orgId}`
    );

    return res.status(200).json({
      ok: true,
      configId,
      config: updatedConfig,
    });
  } catch (error) {
    logger.error(
      "Error updating dashboard config with LLM strategy:",
      error instanceof Error ? error : undefined
    );
    const status = (error as { status?: number }).status ?? 500;
    const message = (error as Error).message ?? "Unexpected error";
    return res.status(status).json({ error: message });
  }
}
