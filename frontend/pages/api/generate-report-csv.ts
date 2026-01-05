import type { NextApiRequest, NextApiResponse } from "next";
import { adaptReportToV2, type ClientReportV2 } from "@/lib/report-dto";
import { getZipFilename, toCsvArtifacts, toZip } from "@/lib/csv-export";
import {
  authenticateApiRequest,
  validateOrgScopedRequest,
} from "@/lib/server/auth";
import { requireAccess, logAudit } from "@/lib/server/authz";
import {
  checkRateLimit,
  sendRateLimitResponse,
  setRateLimitHeaders,
} from "@/lib/redis";

type CsvExportResponse = {
  success: true;
  filename: string;
  contentType: "application/zip";
  base64: string;
};

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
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

  // Check rate limit (5 req/60s for export endpoints)
  const rateLimitResult = await checkRateLimit(
    auth.userId,
    "api/export/generate-report-csv"
  );
  setRateLimitHeaders(res, rateLimitResult);
  if (!rateLimitResult.allowed) {
    return sendRateLimitResponse(res, rateLimitResult);
  }

  try {
    const { report } = req.body || {};
    if (!report) {
      return res.status(400).json({ error: "Report data required" });
    }

    validateOrgScopedRequest(report, auth);

    const reportV2: ClientReportV2 = adaptReportToV2(report);
    const artifacts = toCsvArtifacts(reportV2);
    const zipBuffer = await toZip(artifacts);

    const response: CsvExportResponse = {
      success: true,
      filename: getZipFilename(reportV2),
      contentType: "application/zip",
      base64: zipBuffer.toString("base64"),
    };

    await logAudit({
      orgId: auth.orgId,
      userId: auth.userId,
      action: "report.download",
      resource: "report",
      refId: reportV2.report_id ?? undefined,
      meta: {
        format: "csv_zip",
        filename: response.filename,
        artifactCount: artifacts.length,
      },
    });

    return res.status(200).json(response);
  } catch (error) {
    console.error("CSV generation error:", error);
    return res.status(500).json({ error: "Failed to generate CSV export" });
  }
}
