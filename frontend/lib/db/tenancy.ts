import crypto from "crypto";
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

const getValidApiKeys = (): string[] =>
  (process.env.VALID_API_KEYS ?? "")
    .split(",")
    .map(key => key.trim())
    .filter(Boolean);

const extractApiKey = (req: NextApiRequest): string | null => {
  const header = req.headers["x-api-key"] ?? req.headers.authorization;
  const value = Array.isArray(header) ? header[0] : header;
  if (!value) return null;
  if (value.startsWith("Bearer ")) {
    return value.slice(7).trim();
  }
  return value.trim();
};

const deriveApiContext = (apiKey: string): OrgContext => {
  const hash = crypto.createHash("sha256").update(apiKey).digest("hex").slice(0, 12);
  return {
    userId: `api-user-${hash}`,
    orgId: `api-org-${hash}`,
  };
};

const isPlaceholderValue = (value: string | undefined): boolean => {
  if (!value) return true;
  const normalized = value.toLowerCase();
  return normalized.includes("placeholder");
};

const isClerkConfigured = (): boolean => {
  const publishable = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  const secret = process.env.CLERK_SECRET_KEY;
  if (!publishable || !secret) {
    return false;
  }

  if (isPlaceholderValue(publishable) || isPlaceholderValue(secret)) {
    return false;
  }

  return true;
};

const getDefaultContext = (): OrgContext => ({
  userId: "demo-user",
  orgId: "demo-org",
});

export const resolveOrgContext = (req: NextApiRequest): OrgContext => {
  const apiKey = extractApiKey(req);
  const validApiKeys = getValidApiKeys();

  if (apiKey) {
    if (!validApiKeys.includes(apiKey)) {
      throw new OrgContextError("Invalid API key", 401);
    }
    return deriveApiContext(apiKey);
  }

  if (!isClerkConfigured()) {
    return getDefaultContext();
  }

  try {
    const { userId, orgId } = getAuth(req);

    if (!userId) {
      throw new OrgContextError("Unauthorized - Clerk session required", 401);
    }

    if (!orgId) {
      return {
        userId,
        orgId: `org-${userId}`,
      };
    }

    return { userId, orgId };
  } catch (error) {
    throw new OrgContextError(
      error instanceof Error ? error.message : "Failed to resolve organization context",
      401
    );
  }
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
