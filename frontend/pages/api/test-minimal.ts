import type { NextApiRequest, NextApiResponse } from "next";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  return res.status(200).json({
    message: "Minimal test route works!",
    timestamp: new Date().toISOString(),
  });
}
