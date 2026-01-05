import type { NextApiRequest, NextApiResponse } from "next";
import { authenticateApiRequest } from "@/lib/server/auth";
import { requireAccess, logAudit } from "@/lib/server/authz";
import { ingestForecastReport } from "../../../lib/ingest/orchestrator";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  // Authenticate and authorize
  let authContext;
  try {
    authContext = await authenticateApiRequest(req, [
      "ANALYST",
      "ADMIN",
      "OWNER",
    ]);
    await requireAccess(authContext, "ingest", "write", {
      fallbackRoles: ["ANALYST", "ADMIN", "OWNER"],
    });
  } catch (error) {
    const err = error as { status?: number; message?: string };
    return res
      .status(err.status ?? 401)
      .json({ error: err.message ?? "Unauthorized" });
  }

  const { orgId, userId } = authContext;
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

    // Audit log the ingestion
    await logAudit({
      orgId,
      userId,
      action: "ingest.commit",
      resource: "upload",
      refId: uploadId,
      meta: {
        clientSlug: clientSlug ?? null,
        recordsInserted: result.inserted ?? 0,
        recordsUpdated: result.updated ?? 0,
      },
    });

    return res.status(200).json(result);
  } catch (error) {
    console.error("[BenchBot] ingest/commit failed", error);
    return res.status(500).json({ error: "Ingestion pipeline failed" });
  }
}
