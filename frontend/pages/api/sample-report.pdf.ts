import type { NextApiRequest, NextApiResponse } from "next";
import { buildSampleReport } from "../../lib/sample-report";
import { buildPdfBuffer } from "./generate-pdf-report";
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
    await requireAccess(authContext, "report", "download", {
      fallbackRoles: ["VIEWER", "ANALYST", "ADMIN", "OWNER"],
    });

    const report = buildSampleReport();
    const buffer = await buildPdfBuffer(report);
    const filename = `${report.client_slug}_${report.period_dates.current.split(" to ")[1]}_FunnelLIFT_AI_Report.pdf`;

    await logAudit({
      orgId: authContext.orgId,
      userId: authContext.userId,
      action: "report.sample",
      resource: "report",
      refId: report.report_id,
      meta: { format: "pdf_sample", filename },
    });

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.setHeader("Cache-Control", "public, max-age=0, must-revalidate");
    return res.status(200).send(buffer);
  } catch (error) {
    console.error("Sample PDF generation error:", error);
    return res.status(500).json({ error: "Failed to build sample PDF" });
  }
}
