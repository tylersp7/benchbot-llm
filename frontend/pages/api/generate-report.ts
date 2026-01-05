import { NextApiRequest, NextApiResponse } from "next";
import { IncomingForm } from "formidable";
import { promises as fs } from "fs";
import Papa from "papaparse";
import { createLogger } from "../../lib/logger";
import { authenticateApiRequest } from "@/lib/server/auth";
import { runReportGeneration } from "../../lib/server/reporting";
import type { RawCSVRow } from "../../lib/server/reporting";

export const config = {
  api: {
    bodyParser: false,
  },
};

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const logger = createLogger();
  logger.setContext("route", "pages/api/generate-report");

  try {
    const { orgId, userId } = await authenticateApiRequest(req);

    const form = new IncomingForm();
    const [fields, files] = await form.parse(req);

    const clientName =
      (Array.isArray(fields.client_name)
        ? fields.client_name[0]
        : fields.client_name) || "Client";
    const analystNotes = Array.isArray(fields.analyst_notes)
      ? fields.analyst_notes[0]
      : fields.analyst_notes;
    const enableForecasting =
      (Array.isArray(fields.enable_forecasting)
        ? fields.enable_forecasting[0]
        : fields.enable_forecasting) === "true";
    const industry =
      (Array.isArray(fields.industry) ? fields.industry[0] : fields.industry) ||
      "b2b_saas";
    const mode =
      (Array.isArray(fields.mode) ? fields.mode[0] : fields.mode) || "pro";
    const file = Array.isArray(files.file) ? files.file[0] : files.file;

    if (!file) {
      return res.status(400).json({ error: "No file uploaded" });
    }

    const csvContent = await fs.readFile(file.filepath, "utf8");
    const parseResult = Papa.parse<RawCSVRow>(csvContent, { header: true });

    if (parseResult.errors.length > 0) {
      return res
        .status(400)
        .json({ error: "Invalid CSV format", details: parseResult.errors });
    }

    const reportOutput = await runReportGeneration(
      parseResult.data,
      clientName,
      analystNotes,
      enableForecasting,
      industry,
      mode,
      orgId,
      userId,
      logger
    );

    res.status(200).json({
      ...reportOutput,
      success: true,
      message: "Report generated successfully.",
    });
  } catch (error) {
    logger.error(
      "Error in report generation handler",
      error instanceof Error ? error : undefined
    );
    const message =
      error instanceof Error ? error.message : "An unexpected error occurred.";
    res.status(500).json({ success: false, error: message });
  }
}
