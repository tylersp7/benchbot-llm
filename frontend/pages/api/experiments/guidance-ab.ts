/**
 * Guidance A/B Experiment Results API
 *
 * Returns statistical analysis of the zero-lead guidance A/B test.
 * Uses the existing A/B testing framework for calculations.
 *
 * USAGE:
 * ```
 * GET /api/experiments/guidance-ab
 * ```
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { authenticateApiRequest } from "@/lib/server/auth";
import { requireAccess } from "@/lib/server/authz";
import {
  fetchExperiments,
  fetchObservations,
  calculateExperimentResults,
  type ABExperiment,
  type ExperimentResults,
  type ExperimentObservation,
} from "@/lib/server/ab-testing";
import { GUIDANCE_EXPERIMENT_KEY } from "@/lib/guidance-experiment";

interface GuidanceExperimentResponse {
  experiment: ABExperiment | null;
  results: ExperimentResults | null;
  observations: ExperimentObservation[];
  summary: {
    totalObservations: number;
    controlObservations: number;
    variantObservations: number;
    daysRunning: number;
    isSignificant: boolean;
    recommendedAction: string;
  };
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<GuidanceExperimentResponse | { error: string }>
) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  // Authenticate and authorize (require ADMIN or OWNER for experiment results)
  let authContext;
  try {
    authContext = await authenticateApiRequest(req, ["ADMIN", "OWNER"]);
    await requireAccess(authContext, "experiments", "read", {
      fallbackRoles: ["ADMIN", "OWNER"],
    });
  } catch (error) {
    const err = error as { status?: number; message?: string };
    return res
      .status(err.status ?? 401)
      .json({ error: err.message ?? "Unauthorized" });
  }

  const { orgId } = authContext;

  try {
    // Find the guidance experiment
    const experiments = await fetchExperiments(orgId, {
      status: undefined, // Get all statuses
      limit: 50,
    });

    const experiment = experiments.find(
      e =>
        e.name === "Zero Lead Guidance Messaging" ||
        e.id === GUIDANCE_EXPERIMENT_KEY
    );

    if (!experiment) {
      return res.status(200).json({
        experiment: null,
        results: null,
        observations: [],
        summary: {
          totalObservations: 0,
          controlObservations: 0,
          variantObservations: 0,
          daysRunning: 0,
          isSignificant: false,
          recommendedAction:
            "Experiment not found. Create it via database migration.",
        },
      });
    }

    // Fetch observations and calculate results
    const [observations, results] = await Promise.all([
      fetchObservations(orgId, experiment.id),
      calculateExperimentResults(orgId, experiment.id),
    ]);

    // Calculate summary stats
    const controlObs = observations.filter(o => o.variant === "control");
    const variantObs = observations.filter(o => o.variant === "variant");

    const startDate = experiment.startDate
      ? new Date(experiment.startDate)
      : new Date();
    const daysRunning = Math.ceil(
      (Date.now() - startDate.getTime()) / (1000 * 60 * 60 * 24)
    );

    return res.status(200).json({
      experiment,
      results,
      observations,
      summary: {
        totalObservations: observations.length,
        controlObservations: controlObs.reduce((sum, o) => sum + o.visitors, 0),
        variantObservations: variantObs.reduce((sum, o) => sum + o.visitors, 0),
        daysRunning,
        isSignificant: results?.statistics.isSignificant ?? false,
        recommendedAction:
          results?.statistics.recommendedAction ?? "Continue collecting data",
      },
    });
  } catch (error) {
    console.error("Guidance A/B experiment error:", {
      orgId,
      error: error instanceof Error ? error.message : "Unknown error",
      timestamp: new Date().toISOString(),
    });

    return res.status(500).json({
      error: "Failed to fetch experiment results",
    });
  }
}
