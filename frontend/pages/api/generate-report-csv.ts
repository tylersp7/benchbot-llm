import { NextApiRequest, NextApiResponse } from "next";
import { getAuth } from "@clerk/nextjs/server";
import { adaptReportToV2, ClientReportV2 } from "../../lib/report-dto";
import { getZipFilename, toCsvArtifacts, toZip } from "../../lib/csv-export";

type CsvExportResponse = {
  success: true;
  filename: string;
  contentType: "application/zip";
  base64: string;
};

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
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

    const reportV2: ClientReportV2 = adaptReportToV2(report);
    const artifacts = toCsvArtifacts(reportV2);
    const zipBuffer = await toZip(artifacts);

    const response: CsvExportResponse = {
      success: true,
      filename: getZipFilename(reportV2),
      contentType: "application/zip",
      base64: zipBuffer.toString("base64"),
    };

    return res.status(200).json(response);
  } catch (error) {
    console.error("CSV generation error:", error);
    return res.status(500).json({ error: "Failed to generate CSV export" });
  }
}
