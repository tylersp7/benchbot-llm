import type { NextApiRequest, NextApiResponse } from "next";
import { buildSampleReport } from "../../lib/sample-report";
import { buildXlsxBuffer } from "../../lib/xlsx-export";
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
    const buffer = await buildXlsxBuffer(report);
    const filename = `${report.client_slug ?? "funnellift-ai"}_${report.period_dates.current.split(" to ")[1]}_FunnelLIFT_AI_Report.xlsx`;

    await logAudit({
      orgId: authContext.orgId,
      userId: authContext.userId,
      action: "report.sample",
      resource: "report",
      refId: report.report_id,
      meta: { format: "xlsx_sample", filename },
    });

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.setHeader("Cache-Control", "public, max-age=0, must-revalidate");
    return res.status(200).send(buffer);
  } catch (error) {
    console.error("Sample XLSX generation error:", error);
    return res.status(500).json({ error: "Failed to generate sample Excel" });
  }
}
