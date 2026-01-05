import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";
import { fetchObservations, addObservation } from "@/lib/server/ab-testing";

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
        const observations = await fetchObservations(auth.orgId, experimentId);
        return res.status(200).json({ ok: true, observations });
      }

      case "POST": {
        const {
          date,
          variant,
          visitors,
          conversions,
          revenue,
          additionalMetrics,
        } = req.body;

        if (
          !date ||
          !variant ||
          visitors === undefined ||
          conversions === undefined
        ) {
          return res.status(400).json({
            error: "date, variant, visitors, and conversions are required",
          });
        }

        if (variant !== "control" && variant !== "variant") {
          return res
            .status(400)
            .json({ error: "variant must be 'control' or 'variant'" });
        }

        await addObservation(auth.orgId, experimentId, {
          date,
          variant,
          visitors,
          conversions,
          revenue,
          additionalMetrics,
        });

        return res.status(201).json({ ok: true });
      }

      default:
        res.setHeader("Allow", "GET, POST");
        return res.status(405).json({ error: "Method not allowed" });
    }
  } catch (error) {
    console.error(`[experiments/${experimentId}/observations] failed`, error);
    const status = (error as { status?: number }).status ?? 500;
    const message = (error as Error).message ?? "Unexpected error";
    return res.status(status).json({ error: message });
  }
}
