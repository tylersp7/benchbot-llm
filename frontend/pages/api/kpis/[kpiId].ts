import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";
import {
  fetchCustomKPI,
  updateCustomKPI,
  deleteCustomKPI,
} from "@/lib/server/custom-kpi";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  const kpiId = Array.isArray(req.query.kpiId)
    ? req.query.kpiId[0]
    : req.query.kpiId;

  if (!kpiId) {
    return res.status(400).json({ error: "KPI ID is required" });
  }

  try {
    const auth = await requireAuthOrg(req);

    switch (req.method) {
      case "GET": {
        const kpi = await fetchCustomKPI(auth.orgId, kpiId);
        if (!kpi) {
          return res.status(404).json({ error: "KPI not found" });
        }
        return res.status(200).json({ ok: true, kpi });
      }

      case "PUT":
      case "PATCH": {
        const result = await updateCustomKPI(auth.orgId, kpiId, req.body);
        const updated = await fetchCustomKPI(auth.orgId, kpiId);
        return res.status(200).json({
          ok: true,
          kpi: updated,
          isValid: result.isValid,
          validationError: result.validationError,
        });
      }

      case "DELETE": {
        await deleteCustomKPI(auth.orgId, kpiId);
        return res.status(200).json({ ok: true });
      }

      default:
        res.setHeader("Allow", "GET, PUT, PATCH, DELETE");
        return res.status(405).json({ error: "Method not allowed" });
    }
  } catch (error) {
    console.error(`[kpis/${kpiId}] failed`, error);
    const status = (error as { status?: number }).status ?? 500;
    const message = (error as Error).message ?? "Unexpected error";
    return res.status(status).json({ error: message });
  }
}
