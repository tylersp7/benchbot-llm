import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { requireAuthOrg } from "@/lib/server/auth";
import { fetchGeoMetrics, fetchPublicOverlays } from "@/lib/server/geo";

const querySchema = z.object({
  geoType: z.string().optional(),
  category: z.string().optional(),
  geoPrefix: z.string().optional(),
  resolution: z.enum(["state", "county", "zip"]).optional(),
  metric: z.string().optional(),
});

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
    const parsed = querySchema.safeParse(req.query);
    if (!parsed.success) {
      return res
        .status(400)
        .json({ error: "Invalid query", details: parsed.error.flatten() });
    }

    const { geoType, category, geoPrefix, resolution, metric } = parsed.data;
    const [geoMetrics, overlays] = await Promise.all([
      fetchGeoMetrics(
        auth.orgId,
        resolution ?? geoType,
        200,
        metric,
        geoPrefix
      ),
      category ? fetchPublicOverlays(category, geoPrefix) : Promise.resolve([]),
    ]);

    return res.status(200).json({
      ok: true,
      geoMetrics,
      overlays,
    });
  } catch (error) {
    console.error("[geo/metrics] failed", error);
    const status = (error as { status?: number }).status ?? 500;
    const message = (error as Error).message ?? "Unexpected error";
    return res.status(status).json({ error: message });
  }
}
