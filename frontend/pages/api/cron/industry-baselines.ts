import type { NextApiRequest, NextApiResponse } from "next";
import { upsertIndustryBaselines } from "@/lib/server/industry-baselines";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    // TODO: Replace with real fetch from BLS/Census/industry APIs.
    const rows = [
      { industry: "ecommerce", geo: "US", metric: "ctr", value: 0.025, source: "public_stub" },
      { industry: "ecommerce", geo: "US", metric: "cvr", value: 0.03, source: "public_stub" },
      { industry: "services", geo: "US", metric: "ctr", value: 0.018, source: "public_stub" },
      { industry: "services", geo: "US", metric: "cvr", value: 0.02, source: "public_stub" },
    ];
    const inserted = await upsertIndustryBaselines(rows);
    return res.status(200).json({ ok: true, inserted });
  } catch (error) {
    console.error("[cron/industry-baselines] failed", error);
    const status = (error as { status?: number }).status ?? 500;
    const message = (error as Error).message ?? "Unexpected error";
    return res.status(status).json({ error: message });
  }
}
