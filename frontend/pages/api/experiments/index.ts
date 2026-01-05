import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";
import { fetchExperiments, createExperiment } from "@/lib/server/ab-testing";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    const auth = await requireAuthOrg(req);

    switch (req.method) {
      case "GET": {
        const status =
          typeof req.query.status === "string" ? req.query.status : undefined;
        const platform =
          typeof req.query.platform === "string"
            ? req.query.platform
            : undefined;

        const experiments = await fetchExperiments(auth.orgId, {
          status,
          platform,
        });
        return res.status(200).json({ ok: true, experiments });
      }

      case "POST": {
        const {
          name,
          description,
          hypothesis,
          primaryMetric,
          secondaryMetrics,
          controlName,
          variantName,
          controlAllocation,
          variantAllocation,
          confidenceLevel,
          minimumDetectableEffect,
          platform,
          tags,
        } = req.body;

        if (!name || !primaryMetric) {
          return res
            .status(400)
            .json({ error: "name and primaryMetric are required" });
        }

        const id = await createExperiment(auth.orgId, {
          name,
          description,
          hypothesis,
          primaryMetric,
          secondaryMetrics,
          controlName,
          variantName,
          controlAllocation,
          variantAllocation,
          confidenceLevel,
          minimumDetectableEffect,
          platform,
          tags,
          createdBy: auth.userId,
        });

        return res.status(201).json({ ok: true, id });
      }

      default:
        res.setHeader("Allow", "GET, POST");
        return res.status(405).json({ error: "Method not allowed" });
    }
  } catch (error) {
    console.error("[experiments] failed", error);
    const status = (error as { status?: number }).status ?? 500;
    const message = (error as Error).message ?? "Unexpected error";
    return res.status(status).json({ error: message });
  }
}
