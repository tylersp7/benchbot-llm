import type { NextApiRequest, NextApiResponse } from "next";
import { authenticateApiRequest } from "@/lib/server/auth";
import { requireAccess } from "@/lib/server/authz";
import { listJobs } from "@/lib/server/job-ledger";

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
  const limitParam = Array.isArray(req.query.limit)
    ? req.query.limit[0]
    : req.query.limit;
  const limit = Math.min(
    Math.max(parseInt(limitParam ?? "10", 10) || 10, 1),
    25
  );

  try {
    const jobs = await listJobs(orgId, undefined, limit);
    return res.status(200).json({ jobs });
  } catch (error) {
    console.error("[BenchBot] Failed to load job ledger", error);
    return res.status(500).json({ error: "Failed to load job ledger" });
  }
}
