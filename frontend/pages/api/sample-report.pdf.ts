import { NextApiRequest, NextApiResponse } from "next";
import { buildSampleReport } from "../../lib/sample-report";
import { buildPdfBuffer } from "./generate-pdf-report";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const report = buildSampleReport();
    const buffer = await buildPdfBuffer(report);
    const filename = `${report.client_slug}_${report.period_dates.current.split(" to ")[1]}_BenchBot_Report.pdf`;

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.setHeader("Cache-Control", "public, max-age=0, must-revalidate");
    return res.status(200).send(buffer);
  } catch (error) {
    console.error("Sample PDF generation error:", error);
    return res.status(500).json({ error: "Failed to build sample PDF" });
  }
}
