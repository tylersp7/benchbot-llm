/**
 * Budget Simulator Scenarios API
 *
 * GET /api/simulator/scenarios - List saved scenarios
 * POST /api/simulator/scenarios - Save new scenario
 *
 * @module pages/api/simulator/scenarios
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";
import {
  getSavedScenarios,
  saveScenario,
} from "@/lib/server/budget-simulator-engine";
import type {
  PlatformBudget,
  ProjectedOutcome,
  SimulationModel,
  SimulationResult,
  ScenariosListResponse,
  SavedScenario,
} from "@/types/budget-simulator";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<
    | ScenariosListResponse
    | { ok: boolean; scenario?: SavedScenario; error?: string }
  >
) {
  try {
    const auth = await requireAuthOrg(req);

    if (req.method === "GET") {
      // List saved scenarios
      const { limit } = req.query;
      const limitNum = Math.min(parseInt(limit as string) || 20, 100);

      const scenarios = await getSavedScenarios(
        auth.orgId,
        auth.userId,
        limitNum
      );

      return res.status(200).json({
        ok: true,
        scenarios,
      });
    }

    if (req.method === "POST") {
      // Save new scenario
      const {
        name,
        description,
        currentAllocation,
        proposedAllocation,
        projectedOutcomes,
        simulationResult,
        simulationModel = "efficiency_curve",
        dateRange,
      } = req.body as {
        name: string;
        description?: string;
        currentAllocation: PlatformBudget[];
        proposedAllocation: PlatformBudget[];
        projectedOutcomes: ProjectedOutcome[];
        simulationResult?: SimulationResult;
        simulationModel?: SimulationModel;
        dateRange: { start: string; end: string };
      };

      // Validate required fields
      if (!name || typeof name !== "string" || name.trim().length === 0) {
        return res.status(400).json({
          ok: false,
          error: "name is required",
        });
      }

      if (!currentAllocation || !Array.isArray(currentAllocation)) {
        return res.status(400).json({
          ok: false,
          error: "currentAllocation is required",
        });
      }

      if (!proposedAllocation || !Array.isArray(proposedAllocation)) {
        return res.status(400).json({
          ok: false,
          error: "proposedAllocation is required",
        });
      }

      if (!projectedOutcomes || !Array.isArray(projectedOutcomes)) {
        return res.status(400).json({
          ok: false,
          error: "projectedOutcomes is required",
        });
      }

      if (!dateRange?.start || !dateRange?.end) {
        return res.status(400).json({
          ok: false,
          error: "dateRange with start and end is required",
        });
      }

      const scenario = await saveScenario(auth.orgId, auth.userId, {
        name: name.trim(),
        description: description?.trim(),
        currentAllocation,
        proposedAllocation,
        projectedOutcomes,
        simulationResult,
        simulationModel,
        dateRange,
      });

      return res.status(201).json({
        ok: true,
        scenario,
      });
    }

    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  } catch (error) {
    console.error("[api/simulator/scenarios] Error:", error);

    if ((error as Error).message?.includes("Unauthorized")) {
      return res.status(401).json({ ok: false, error: "Unauthorized" });
    }

    return res.status(500).json({ ok: false, error: "Internal server error" });
  }
}
