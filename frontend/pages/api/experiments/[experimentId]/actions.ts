import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";
import {
  startExperiment,
  completeExperiment,
  updateExperiment,
} from "@/lib/server/ab-testing";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const experimentId = Array.isArray(req.query.experimentId)
    ? req.query.experimentId[0]
    : req.query.experimentId;

  if (!experimentId) {
    return res.status(400).json({ error: "Experiment ID is required" });
  }

  try {
    const auth = await requireAuthOrg(req);
    const { action, winner } = req.body;

    switch (action) {
      case "start":
        await startExperiment(auth.orgId, experimentId, auth.userId);
        return res
          .status(200)
          .json({ ok: true, message: "Experiment started" });

      case "pause":
        await updateExperiment(auth.orgId, experimentId, { status: "paused" });
        return res.status(200).json({ ok: true, message: "Experiment paused" });

      case "resume":
        await updateExperiment(auth.orgId, experimentId, { status: "running" });
        return res
          .status(200)
          .json({ ok: true, message: "Experiment resumed" });

      case "complete":
        if (
          !winner ||
          !["control", "variant", "inconclusive"].includes(winner)
        ) {
          return res.status(400).json({
            error: "winner must be 'control', 'variant', or 'inconclusive'",
          });
        }
        await completeExperiment(auth.orgId, experimentId, winner, auth.userId);
        return res
          .status(200)
          .json({ ok: true, message: "Experiment completed" });

      case "archive":
        await updateExperiment(auth.orgId, experimentId, {
          status: "archived",
        });
        return res
          .status(200)
          .json({ ok: true, message: "Experiment archived" });

      default:
        return res.status(400).json({
          error:
            "Invalid action. Use: start, pause, resume, complete, or archive",
        });
    }
  } catch (error) {
    console.error(`[experiments/${experimentId}/actions] failed`, error);
    const status = (error as { status?: number }).status ?? 500;
    const message = (error as Error).message ?? "Unexpected error";
    return res.status(status).json({ error: message });
  }
}
