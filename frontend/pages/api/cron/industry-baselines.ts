import type { NextApiRequest, NextApiResponse } from "next";
import { upsertIndustryBaselines } from "@/lib/server/industry-baselines";
import { httpRequest } from "@/lib/server/http-client";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    // Placeholder: replace with real baselines from public/industry sources
    const rows = [
      { industry: "ecommerce", geo: "US", metric: "ctr", value: 0.025, source: "public" },
      { industry: "ecommerce", geo: "US", metric: "cvr", value: 0.03, source: "public" },
      { industry: "services", geo: "US", metric: "ctr", value: 0.018, source: "public" },
      { industry: "services", geo: "US", metric: "cvr", value: 0.02, source: "public" },
    ];

    // Example FRED pull for CPI as macro baseline, if key provided
    if (process.env.FRED_API_KEY) {
      try {
        const fred = await httpRequest<any>(
          `https://api.stlouisfed.org/fred/series/observations?series_id=CPIAUCSL&api_key=${process.env.FRED_API_KEY}&file_type=json&limit=1`
        );
        const obs = fred.data?.observations?.[0];
        if (obs?.value) {
          rows.push({
            industry: "macro",
            geo: "US",
            metric: "cpi",
            value: Number(obs.value),
            source: "FRED",
          });
        }
      } catch {
        // ignore
      }
    }

    const inserted = await upsertIndustryBaselines(rows);
    return res.status(200).json({ ok: true, inserted });
  } catch (error) {
    console.error("[cron/industry-baselines] failed", error);
    const status = (error as { status?: number }).status ?? 500;
    const message = (error as Error).message ?? "Unexpected error";
    return res.status(status).json({ error: message });
  }
}
