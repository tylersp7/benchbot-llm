import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";
import { searchAnalystNotes } from "@/lib/server/analyst-notes";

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

    const query = getQueryParam("q");
    if (!query) {
      return res.status(400).json({ error: "Search query (q) is required" });
    }

    const limit = Math.min(Number(getQueryParam("limit")) || 20, 100);
    const mode = getQueryParam("mode");

    const notes = await searchAnalystNotes(auth.orgId, query, { limit, mode });
    return res.status(200).json({ ok: true, notes });
  } catch (error) {
    console.error("[analyst-notes/search] failed", error);
    const status = (error as { status?: number }).status ?? 500;
    const message = (error as Error).message ?? "Unexpected error";
    return res.status(status).json({ error: message });
  }
}
