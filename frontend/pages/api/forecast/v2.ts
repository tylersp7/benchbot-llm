import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { requireAuthOrg } from "@/lib/server/auth";
import { runForecastV2 } from "@/lib/server/forecasting-v2";
import {
  checkRateLimit,
  sendRateLimitResponse,
  setRateLimitHeaders,
} from "@/lib/redis";

const bodySchema = z.object({
  metric: z.string(),
  mode: z.enum(["essentials", "pro"]).optional(),
  horizonDays: z.number().int().min(1).max(90).optional(),
  series: z
    .array(
      z.object({
        date: z.string(),
        value: z.number(),
      })
    )
    .min(1),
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
    const auth = await requireAuthOrg(req);

    // Check rate limit (20 req/60s for forecast endpoints)
    const rateLimitResult = await checkRateLimit(
      auth.userId ?? auth.orgId,
      "api/forecast/v2"
    );
    setRateLimitHeaders(res, rateLimitResult);
    if (!rateLimitResult.allowed) {
      return sendRateLimitResponse(res, rateLimitResult);
    }

    const parsed = bodySchema.safeParse(req.body);

    if (!parsed.success) {
      return res
        .status(400)
        .json({ error: "Invalid request", details: parsed.error.flatten() });
    }

    const { metric, mode, horizonDays, series } = parsed.data;
    const result = await runForecastV2(
      auth.orgId,
      metric,
      series,
      mode ?? "pro",
      horizonDays ?? 7
    );

    return res.status(200).json({ ok: true, forecast: result });
  } catch (error) {
    console.error("[forecast/v2] failed", error);
    const status = (error as { status?: number }).status ?? 500;
    const message = (error as Error).message ?? "Unexpected error";
    return res.status(status).json({ error: message });
  }
}
