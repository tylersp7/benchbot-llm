import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";
import { fetchLatestAnalystNotes } from "@/lib/server/analyst-notes";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const auth = await requireAuthOrg(req);

    const getQueryParam = (key: string): string | undefined => {
      const val = req.query[key];
      return Array.isArray(val) ? val[0] : val;
    };

    const limit = Math.min(Number(getQueryParam("limit")) || 10, 50);
    const reportId = getQueryParam("reportId");
    const mode = getQueryParam("mode") as
      | "essentials"
      | "pro"
      | "simplified"
      | undefined;
    const pinnedOnly = getQueryParam("pinnedOnly") === "true";
    const tagsParam = getQueryParam("tags");
    const tags = tagsParam ? tagsParam.split(",") : undefined;

    const notes = await fetchLatestAnalystNotes(auth.orgId, {
      limit,
      reportId,
      mode,
      tags,
      pinnedOnly,
    });

    return res.status(200).json({ ok: true, notes });
  } catch (error) {
    console.error("[analyst-notes/latest] failed", error);
    const status = (error as { status?: number }).status ?? 500;
    const message = (error as Error).message ?? "Unexpected error";
    return res.status(status).json({ error: message });
  }
}
