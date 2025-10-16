import { NextApiRequest, NextApiResponse } from "next";
import { getAuth } from "@clerk/nextjs/server";
import { adaptReportToV2 } from "../../lib/report-dto";
import { buildXlsxBuffer } from "../../lib/xlsx-export";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  // Verify Clerk session authentication
  const { userId } = getAuth(req);
  if (!userId) {
    return res.status(401).json({ error: "Unauthorized - Please sign in" });
  }

  try {
    const { report } = req.body || {};
    if (!report) {
      return res.status(400).json({ error: "Report data required" });
    }

    const reportV2 = adaptReportToV2(report);
    const buffer = await buildXlsxBuffer(reportV2);
    const filename = `${reportV2.client_slug ?? "benchbot"}_${new Date().toISOString().split("T")[0]}_BenchBot_Report.xlsx`;

    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).send(buffer);
  } catch (error) {
    console.error("XLSX generation error:", error);
    return res.status(500).json({ error: "Failed to generate Excel report" });
  }
}
