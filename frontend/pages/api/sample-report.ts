import { NextApiRequest, NextApiResponse } from "next";
import { SAMPLE_REPORT } from "../../lib/sample-report";

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  res.setHeader("Cache-Control", "public, max-age=0, must-revalidate");
  return res.status(200).json(SAMPLE_REPORT);
}
