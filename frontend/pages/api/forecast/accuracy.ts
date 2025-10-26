import type { NextApiRequest, NextApiResponse } from "next";
import { authenticateApiRequest } from "@/lib/server/auth";
import { requireAccess, logAudit } from "@/lib/server/authz";
import { processForecastAccuracy } from "../../../lib/ingest/accuracy";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  // Authenticate and authorize
  let authContext;
  try {
    authContext = await authenticateApiRequest(req, ["ADMIN", "OWNER"]);
    await requireAccess(authContext, "forecast", "write", {
      fallbackRoles: ["ADMIN", "OWNER"],
    });
  } catch (error) {
    const err = error as { status?: number; message?: string };
    return res
      .status(err.status ?? 401)
      .json({ error: err.message ?? "Unauthorized" });
  }

  try {
    const result = await processForecastAccuracy();

    // Audit log the operation
    await logAudit({
      orgId: authContext.orgId,
      userId: authContext.userId,
      action: "forecast.accuracy.process",
      resource: "forecast",
      meta: {
        samplesProcessed: result.samplesProcessed ?? null,
      },
    });

    return res.status(200).json(result);
  } catch (error) {
    console.error("[BenchBot] forecast accuracy job failed", error);
    return res.status(500).json({ error: "Forecast accuracy job failed" });
  }
}
