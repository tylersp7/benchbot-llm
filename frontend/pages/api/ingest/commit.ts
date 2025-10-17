import type { NextApiRequest, NextApiResponse } from "next";
import { resolveOrgContext, handleOrgContextError } from "../../../lib/db/tenancy";
import { ingestForecastReport } from "../../../lib/ingest/orchestrator";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  let orgId: string;
  let userId: string;

  try {
    const ctx = resolveOrgContext(req);
    orgId = ctx.orgId;
    userId = ctx.userId;
  } catch (error) {
    handleOrgContextError(error, res);
    return;
  }

  const { uploadId, clientSlug } = req.body ?? {};

  if (typeof uploadId !== "string" || uploadId.length === 0) {
    return res.status(400).json({ error: "uploadId is required" });
  }

  try {
    const result = await ingestForecastReport({
      orgId,
      uploadId,
      userId,
      clientSlug: typeof clientSlug === "string" ? clientSlug : undefined,
    });
    return res.status(200).json(result);
  } catch (error) {
    console.error("[BenchBot] ingest/commit failed", error);
    return res.status(500).json({ error: "Ingestion pipeline failed" });
  }
}
