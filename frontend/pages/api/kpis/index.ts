import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";
import { fetchCustomKPIs, createCustomKPI } from "@/lib/server/custom-kpi";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    const auth = await requireAuthOrg(req);

    switch (req.method) {
      case "GET": {
        const activeOnly = req.query.activeOnly !== "false";
        const category =
          typeof req.query.category === "string"
            ? req.query.category
            : undefined;

        const kpis = await fetchCustomKPIs(auth.orgId, {
          activeOnly,
          category,
        });
        return res.status(200).json({ ok: true, kpis });
      }

      case "POST": {
        const {
          name,
          displayName,
          description,
          formula,
          formatType,
          decimalPlaces,
          prefix,
          suffix,
          aggregationMethod,
          timeGranularity,
          category,
          tags,
          color,
        } = req.body;

        if (!name || !displayName || !formula) {
          return res
            .status(400)
            .json({ error: "name, displayName, and formula are required" });
        }

        const result = await createCustomKPI(auth.orgId, {
          name,
          displayName,
          description,
          formula,
          formatType,
          decimalPlaces,
          prefix,
          suffix,
          aggregationMethod,
          timeGranularity,
          category,
          tags,
          color,
          createdBy: auth.userId,
        });

        return res.status(201).json({
          ok: true,
          id: result.id,
          isValid: result.isValid,
          validationError: result.validationError,
        });
      }

      default:
        res.setHeader("Allow", "GET, POST");
        return res.status(405).json({ error: "Method not allowed" });
    }
  } catch (error) {
    console.error("[kpis] failed", error);
    const status = (error as { status?: number }).status ?? 500;
    const message = (error as Error).message ?? "Unexpected error";
    return res.status(status).json({ error: message });
  }
}
