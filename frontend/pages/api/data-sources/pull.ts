import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";
import { requireAccess } from "@/lib/server/authz";
import { syncDataSources } from "@/lib/server/data-source-sync";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const auth = await requireAuthOrg(req);
    await requireAccess(auth, "connector", "sync", {
      fallbackRoles: ["OWNER", "ADMIN"],
    });
    const { results, qualityWarnings } = await syncDataSources(
      auth.orgId,
      undefined
    );
    return res.status(200).json({ ok: true, results, qualityWarnings });
  } catch (error) {
    console.error("[data-sources/pull] failed", error);
    const status = (error as { status?: number }).status ?? 500;
    const message = (error as Error).message ?? "Unexpected error";
    return res.status(status).json({ error: message });
  }
}
