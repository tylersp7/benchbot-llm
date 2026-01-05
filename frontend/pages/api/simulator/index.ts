/**
 * Budget Simulator API
 *
 * GET /api/simulator - Get current platform allocation
 * POST /api/simulator - Run budget simulation
 *
 * @module pages/api/simulator/index
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";
import {
  getCurrentAllocation,
  runBudgetSimulation,
  getSimulationModels,
} from "@/lib/server/budget-simulator-engine";
import type {
  PlatformBudget,
  SimulationModel,
  AllocationResponse,
  SimulationResponse,
} from "@/types/budget-simulator";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<
    | AllocationResponse
    | SimulationResponse
    | {
        ok: boolean;
        models?: ReturnType<typeof getSimulationModels>;
        error?: string;
      }
  >
) {
  try {
    const auth = await requireAuthOrg(req);

    if (req.method === "GET") {
      // Get current allocation
      const { start, end, models: modelsOnly } = req.query;

      // If models=true, return available simulation models
      if (modelsOnly === "true") {
        return res.status(200).json({
          ok: true,
          models: getSimulationModels(),
        });
      }

      // Calculate date range: default to last 30 days
      const endDate = (end as string) || new Date().toISOString().slice(0, 10);
      const startDate =
        (start as string) ||
        new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
          .toISOString()
          .slice(0, 10);

      // Validate date format
      const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
      if (!dateRegex.test(startDate) || !dateRegex.test(endDate)) {
        return res.status(400).json({
          ok: false,
          error: "Invalid date format. Use YYYY-MM-DD.",
        });
      }

      const allocation = await getCurrentAllocation(auth.orgId, {
        start: startDate,
        end: endDate,
      });

      const totalBudget = allocation.reduce((sum, p) => sum + p.budget, 0);

      return res.status(200).json({
        ok: true,
        allocation,
        totalBudget,
        dateRange: {
          start: startDate,
          end: endDate,
        },
      });
    }

    if (req.method === "POST") {
      // Run simulation
      const {
        currentAllocation,
        proposedAllocation,
        model = "efficiency_curve",
        dateRange,
      } = req.body as {
        currentAllocation: PlatformBudget[];
        proposedAllocation: PlatformBudget[];
        model?: SimulationModel;
        dateRange?: { start: string; end: string };
      };

      // Validate required fields
      if (!currentAllocation || !Array.isArray(currentAllocation)) {
        return res.status(400).json({
          ok: false,
          error: "currentAllocation is required and must be an array",
        });
      }

      if (!proposedAllocation || !Array.isArray(proposedAllocation)) {
        return res.status(400).json({
          ok: false,
          error: "proposedAllocation is required and must be an array",
        });
      }

      // Validate model
      const validModels: SimulationModel[] = [
        "linear",
        "efficiency_curve",
        "forecast_integrated",
      ];
      if (!validModels.includes(model)) {
        return res.status(400).json({
          ok: false,
          error: `Invalid model. Valid options: ${validModels.join(", ")}`,
        });
      }

      // Default date range
      const endDate = dateRange?.end || new Date().toISOString().slice(0, 10);
      const startDate =
        dateRange?.start ||
        new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
          .toISOString()
          .slice(0, 10);

      const result = await runBudgetSimulation({
        orgId: auth.orgId,
        currentAllocation,
        proposedAllocation,
        model,
        dateRange: { start: startDate, end: endDate },
      });

      return res.status(200).json({
        ok: true,
        result,
      });
    }

    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  } catch (error) {
    console.error("[api/simulator] Error:", error);

    if ((error as Error).message?.includes("Unauthorized")) {
      return res.status(401).json({ ok: false, error: "Unauthorized" });
    }

    return res.status(500).json({ ok: false, error: "Internal server error" });
  }
}
