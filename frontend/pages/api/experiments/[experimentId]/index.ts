import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";
import {
  fetchExperiment,
  updateExperiment,
  calculateExperimentResults,
} from "@/lib/server/ab-testing";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  const experimentId = Array.isArray(req.query.experimentId)
    ? req.query.experimentId[0]
    : req.query.experimentId;

  if (!experimentId) {
    return res.status(400).json({ error: "Experiment ID is required" });
  }

  try {
    const auth = await requireAuthOrg(req);

    switch (req.method) {
      case "GET": {
        const experiment = await fetchExperiment(auth.orgId, experimentId);
        if (!experiment) {
          return res.status(404).json({ error: "Experiment not found" });
        }

        // Also fetch results if experiment is running or completed
        let results = null;
        if (
          experiment.status === "running" ||
          experiment.status === "completed"
        ) {
          results = await calculateExperimentResults(auth.orgId, experimentId);
        }

        return res.status(200).json({ ok: true, experiment, results });
      }

      case "PUT":
      case "PATCH": {
        await updateExperiment(auth.orgId, experimentId, req.body);
        const updated = await fetchExperiment(auth.orgId, experimentId);
        return res.status(200).json({ ok: true, experiment: updated });
      }

      default:
        res.setHeader("Allow", "GET, PUT, PATCH");
        return res.status(405).json({ error: "Method not allowed" });
    }
  } catch (error) {
    console.error(`[experiments/${experimentId}] failed`, error);
    const status = (error as { status?: number }).status ?? 500;
    const message = (error as Error).message ?? "Unexpected error";
    return res.status(status).json({ error: message });
  }
}
