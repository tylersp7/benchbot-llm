import type { NextApiRequest, NextApiResponse } from "next";
import { resolveOrgContext, handleOrgContextError } from "../../lib/db/tenancy";
import { listJobs } from "../../lib/db/job-ledger";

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

  const limitParam = Array.isArray(req.query.limit) ? req.query.limit[0] : req.query.limit;
  const limit = Math.min(Math.max(parseInt(limitParam ?? "10", 10) || 10, 1), 25);

  try {
    const jobs = await listJobs(orgId, undefined, limit);
    return res.status(200).json({ jobs });
  } catch (error) {
    console.error("[BenchBot] Failed to load job ledger", error);
    return res.status(500).json({ error: "Failed to load job ledger" });
  }
}
