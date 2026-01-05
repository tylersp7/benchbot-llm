import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { inferKPIs } from "@/lib/server/kpi-inference";

const schema = z.object({
  goals: z.array(z.string()).min(1),
  industry: z.string().optional(),
  dataSources: z.array(z.string()).optional(),
});

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res
        .status(400)
        .json({ error: "Invalid request", details: parsed.error.flatten() });
    }

    const result = inferKPIs({
      goals: parsed.data.goals,
      industry: parsed.data.industry,
      dataSources: parsed.data.dataSources,
    });

    return res.status(200).json({ ok: true, result });
  } catch (error) {
    console.error("[onboarding/kpi-hints] failed", error);
    const status = (error as { status?: number }).status ?? 500;
    const message = (error as Error).message ?? "Unexpected error";
    return res.status(status).json({ error: message });
  }
}
