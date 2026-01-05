/**
 * Single Budget Scenario API
 *
 * GET /api/simulator/[scenarioId] - Get scenario details
 * PATCH /api/simulator/[scenarioId] - Update scenario name/description
 * DELETE /api/simulator/[scenarioId] - Delete scenario
 *
 * @module pages/api/simulator/[scenarioId]
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";
import {
  getScenarioById,
  updateScenario,
  deleteScenario,
} from "@/lib/server/budget-simulator-engine";
import type { SavedScenario } from "@/types/budget-simulator";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<{
    ok: boolean;
    scenario?: SavedScenario;
    error?: string;
  }>
) {
  try {
    const auth = await requireAuthOrg(req);
    const { scenarioId } = req.query;

    if (!scenarioId || typeof scenarioId !== "string") {
      return res.status(400).json({
        ok: false,
        error: "scenarioId is required",
      });
    }

    // Validate UUID format
    const uuidRegex =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(scenarioId)) {
      return res.status(400).json({
        ok: false,
        error: "Invalid scenario ID format",
      });
    }

    if (req.method === "GET") {
      const scenario = await getScenarioById(auth.orgId, scenarioId);

      if (!scenario) {
        return res.status(404).json({
          ok: false,
          error: "Scenario not found",
        });
      }

      return res.status(200).json({
        ok: true,
        scenario,
      });
    }

    if (req.method === "PATCH") {
      const { name, description } = req.body as {
        name?: string;
        description?: string;
      };

      // Validate at least one update field
      if (name === undefined && description === undefined) {
        return res.status(400).json({
          ok: false,
          error: "At least one of name or description is required",
        });
      }

      // Validate name if provided
      if (
        name !== undefined &&
        (typeof name !== "string" || name.trim().length === 0)
      ) {
        return res.status(400).json({
          ok: false,
          error: "name must be a non-empty string",
        });
      }

      const scenario = await updateScenario(auth.orgId, scenarioId, {
        name: name?.trim(),
        description: description?.trim(),
      });

      if (!scenario) {
        return res.status(404).json({
          ok: false,
          error: "Scenario not found",
        });
      }

      return res.status(200).json({
        ok: true,
        scenario,
      });
    }

    if (req.method === "DELETE") {
      const deleted = await deleteScenario(auth.orgId, scenarioId);

      if (!deleted) {
        return res.status(404).json({
          ok: false,
          error: "Scenario not found",
        });
      }

      return res.status(200).json({
        ok: true,
      });
    }

    res.setHeader("Allow", "GET, PATCH, DELETE");
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  } catch (error) {
    console.error("[api/simulator/[scenarioId]] Error:", error);

    if ((error as Error).message?.includes("Unauthorized")) {
      return res.status(401).json({ ok: false, error: "Unauthorized" });
    }

    return res.status(500).json({ ok: false, error: "Internal server error" });
  }
}
