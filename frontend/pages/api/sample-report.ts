import type { NextApiRequest, NextApiResponse } from "next";
import { SAMPLE_REPORT } from "../../lib/sample-report";
import { authenticateApiRequest } from "@/lib/server/auth";
import { requireAccess, logAudit } from "@/lib/server/authz";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const authContext = await authenticateApiRequest(req, ["VIEWER"]);
    await requireAccess(authContext, "report", "read", {
      fallbackRoles: ["VIEWER", "ANALYST", "ADMIN", "OWNER"],
    });

    await logAudit({
      orgId: authContext.orgId,
      userId: authContext.userId,
      action: "report.sample",
      resource: "report",
      refId: SAMPLE_REPORT.report_id,
      meta: { format: "json_sample" },
    });
  } catch (error) {
    const err = error as { status?: number; message?: string };
    return res
      .status(err.status ?? 401)
      .json({ error: err.message ?? "Unauthorized" });
  }

  res.setHeader("Cache-Control", "public, max-age=0, must-revalidate");
  return res.status(200).json(SAMPLE_REPORT);
}
