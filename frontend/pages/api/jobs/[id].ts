import type { NextApiRequest, NextApiResponse } from "next";
import { authenticateApiRequest } from "@/lib/server/auth";
import { requireAccess } from "@/lib/server/authz";
import { getJobById } from "@/lib/server/job-ledger";
import { withPgClient } from "@/lib/server/db";

type ReportArtifact = {
  id: string;
  pdfPath: string | null;
  xlsxPath: string | null;
  createdAt: string;
};

const loadReportArtifact = async (
  reportId: string,
  orgId: string
): Promise<ReportArtifact | null> => {
  return withPgClient(async client => {
    const result = await client.query<{
      id: string;
      pdf_path: string | null;
      xlsx_path: string | null;
      created_at: Date;
    }>(
      `SELECT id, pdf_path, xlsx_path, created_at
       FROM reports
       WHERE id = $1 AND org_id = $2`,
      [reportId, orgId]
    );

    if (result.rowCount === 0) {
      return null;
    }

    const row = result.rows[0];
    return {
      id: row.id,
      pdfPath: row.pdf_path,
      xlsxPath: row.xlsx_path,
      createdAt: row.created_at.toISOString(),
    };
  });
};

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  // Authenticate and authorize
  let authContext;
  try {
    authContext = await authenticateApiRequest(req, [
      "VIEWER",
      "ANALYST",
      "ADMIN",
      "OWNER",
    ]);
    await requireAccess(authContext, "job", "read", {
      fallbackRoles: ["VIEWER", "ANALYST", "ADMIN", "OWNER"],
    });
  } catch (error) {
    const err = error as { status?: number; message?: string };
    return res
      .status(err.status ?? 401)
      .json({ error: err.message ?? "Unauthorized" });
  }

  const { orgId } = authContext;
  const id = Array.isArray(req.query.id) ? req.query.id[0] : req.query.id;
  if (!id) {
    return res.status(400).json({ error: "Job id is required" });
  }

  const job = await getJobById(id);
  if (!job || job.orgId !== orgId) {
    return res.status(404).json({ error: "Not found" });
  }

  let artifacts: ReportArtifact | null = null;
  if (
    job.kind === "report_export" &&
    typeof job.refId === "string" &&
    job.refId.startsWith("report:")
  ) {
    const reportId = job.refId.slice("report:".length);
    if (reportId) {
      artifacts = await loadReportArtifact(reportId, orgId);
    }
  }

  return res.status(200).json({ job, artifacts });
}
