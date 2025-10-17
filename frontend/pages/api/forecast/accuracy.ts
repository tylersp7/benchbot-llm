import type { NextApiRequest, NextApiResponse } from "next";
import { resolveOrgContext, handleOrgContextError } from "../../../lib/db/tenancy";
import { processForecastAccuracy } from "../../../lib/ingest/accuracy";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    resolveOrgContext(req);
  } catch (error) {
    handleOrgContextError(error, res);
    return;
  }

  try {
    const result = await processForecastAccuracy();
    return res.status(200).json(result);
  } catch (error) {
    console.error("[BenchBot] forecast accuracy job failed", error);
    return res.status(500).json({ error: "Forecast accuracy job failed" });
  }
}
