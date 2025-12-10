import type { NextApiRequest, NextApiResponse } from "next";
import { adaptReportToV2 } from "@/lib/report-dto";
import { buildPptxBuffer } from "@/lib/pptx-export";
import { authenticateApiRequest, validateOrgScopedRequest } from "@/lib/server/auth";
import { requireAccess, logAudit } from "@/lib/server/authz";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  let auth;
  try {
    auth = await authenticateApiRequest(req, ["VIEWER"]);
    await requireAccess(auth, "report", "download", {
      fallbackRoles: ["VIEWER", "ANALYST", "ADMIN", "OWNER"],
    });
  } catch (error) {
    const err = error as { status?: number; message?: string };
    return res
      .status(err.status ?? 401)
      .json({ error: err.message ?? "Unauthorized" });
  }

  try {
    const { report } = req.body || {};
    if (!report) {
      return res.status(400).json({ error: "Report data required" });
    }

    validateOrgScopedRequest(report, auth);

    const reportV2 = adaptReportToV2(report);
    const buffer = await buildPptxBuffer(reportV2);
    const filename = `${reportV2.client_slug ?? "benchbot"}_${new Date().toISOString().split("T")[0]}_BenchBot_Presentation.pptx`;

    await logAudit({
      orgId: auth.orgId,
      userId: auth.userId,
      action: "report.download",
      resource: "report",
      refId: reportV2.report_id ?? undefined,
      meta: {
        format: "pptx",
        filename,
      },
    });

    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.presentationml.presentation");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).send(buffer);
  } catch (error) {
    console.error("PPTX generation error:", error);
    return res.status(500).json({ error: "Failed to generate PowerPoint report" });
  }
}
