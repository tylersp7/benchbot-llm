import { getAuth } from "@clerk/nextjs/server";
import type { NextApiRequest, NextApiResponse } from "next";

export interface OrgContext {
  orgId: string;
  userId: string;
}

export class OrgContextError extends Error {
  status: number;

  constructor(message: string, status = 401) {
    super(message);
    this.name = "OrgContextError";
    this.status = status;
  }
}

export const resolveOrgContext = (req: NextApiRequest): OrgContext => {
  const { userId, orgId } = getAuth(req);

  if (!userId) {
    throw new OrgContextError("Unauthorized - Clerk session required", 401);
  }

  if (!orgId) {
    throw new OrgContextError(
      "No active organization. Select an organization in Clerk before continuing.",
      400
    );
  }

  return { userId, orgId };
};

export const handleOrgContextError = (
  error: unknown,
  res: NextApiResponse
): void => {
  if (error instanceof OrgContextError) {
    res.status(error.status).json({ error: error.message });
    return;
  }

  throw error;
};
