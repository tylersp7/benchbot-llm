import { NextApiRequest, NextApiResponse } from "next";
import { buildSampleReport } from "../../lib/sample-report";
import { buildXlsxBuffer } from "../../lib/xlsx-export";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const report = buildSampleReport();
    const buffer = await buildXlsxBuffer(report);
    const filename = `${report.client_slug ?? "benchbot"}_${report.period_dates.current.split(" to ")[1]}_BenchBot_Report.xlsx`;

    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.setHeader("Cache-Control", "public, max-age=0, must-revalidate");
    return res.status(200).send(buffer);
  } catch (error) {
    console.error("Sample XLSX generation error:", error);
    return res.status(500).json({ error: "Failed to generate sample Excel" });
  }
}
