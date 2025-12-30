import { getAuth } from "@clerk/nextjs/server";
import { NextApiRequest, NextApiResponse } from "next";

export function resolveOrgContext(req: NextApiRequest) {
  const { userId, orgId } = getAuth(req);
  if (!userId || !orgId) {
    throw new Error("Unauthorized or no organization selected");
  }
  return { userId, orgId };
}

export function handleOrgContextError(error: unknown, res: NextApiResponse) {
  console.error("Org context error:", error);
  res.status(401).json({ error: "Unauthorized" });
}
