import type { NextApiRequest, NextApiResponse } from "next";
import { resolveOrgContext, handleOrgContextError } from "@/lib/db/tenancy";
import { getJobById } from "@/lib/db/job-ledger";
import { withPgClient } from "@/lib/db/client";

type ReportArtifact = {
  id: string;
  pdfPath: string | null;
  xlsxPath: string | null;
  createdAt: string;
};

const loadReportArtifact = async (reportId: string, orgId: string): Promise<ReportArtifact | null> => {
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

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  let orgId: string;
  try {
    const ctx = resolveOrgContext(req);
    orgId = ctx.orgId;
  } catch (error) {
    handleOrgContextError(error, res);
    return;
  }

  const id = Array.isArray(req.query.id) ? req.query.id[0] : req.query.id;
  if (!id) {
    return res.status(400).json({ error: "Job id is required" });
  }

  const job = await getJobById(id);
  if (!job || job.orgId !== orgId) {
    return res.status(404).json({ error: "Not found" });
  }

  let artifacts: ReportArtifact | null = null;
  if (job.kind === "report_export" && typeof job.refId === "string" && job.refId.startsWith("report:")) {
    const reportId = job.refId.slice("report:".length);
    if (reportId) {
      artifacts = await loadReportArtifact(reportId, orgId);
    }
  }

  return res.status(200).json({ job, artifacts });
}
