import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";
import {
  markDataSourceError,
  setDataSourceCredentials,
} from "@/lib/server/onboarding-config";
import { parse } from "cookie";

const LINKEDIN_TOKEN_URL = "https://www.linkedin.com/oauth/v2/accessToken";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const auth = await requireAuthOrg(req);
  const code = Array.isArray(req.query.code)
    ? req.query.code[0]
    : req.query.code;
  if (!code) return res.status(400).json({ error: "Missing code" });

  const clientId = process.env.LINKEDIN_CLIENT_ID;
  const clientSecret = process.env.LINKEDIN_CLIENT_SECRET;
  const redirectUri = process.env.LINKEDIN_REDIRECT_URI;
  if (!clientId || !clientSecret || !redirectUri) {
    return res.status(400).json({ error: "Missing LinkedIn OAuth env" });
  }

  const cookies = req.headers.cookie ? parse(req.headers.cookie) : {};
  const stateParam = Array.isArray(req.query.state)
    ? req.query.state[0]
    : req.query.state;
  if (!stateParam) return res.status(400).json({ error: "Missing state" });
  try {
    const parsed = JSON.parse(decodeURIComponent(stateParam));
    if (!parsed?.nonce || cookies.linkedin_oauth_state !== parsed.nonce) {
      return res.status(400).json({ error: "Invalid OAuth state" });
    }
  } catch {
    return res.status(400).json({ error: "Invalid OAuth state" });
  }

  try {
    const body = new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri,
      client_id: clientId,
      client_secret: clientSecret,
    });

    const tokenRes = await fetch(LINKEDIN_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });

    if (!tokenRes.ok) {
      const text = await tokenRes.text();
      await markDataSourceError(
        auth.orgId,
        "linkedin_ads",
        `token_exchange_failed: ${text}`
      );
      res.writeHead(307, { Location: `/?connector=linkedin_ads&status=error` });
      return res.end();
    }

    const tokenJson = (await tokenRes.json()) as Record<string, unknown>;
    await setDataSourceCredentials(
      auth.orgId,
      "linkedin_ads",
      { credentials: tokenJson },
      "connected"
    );
    res.writeHead(307, {
      Location: `/?connector=linkedin_ads&status=connected`,
    });
    res.end();
  } catch (error) {
    await markDataSourceError(
      auth.orgId,
      "linkedin_ads",
      (error as Error).message
    );
    console.error("[connect/linkedin/callback] failed", error);
    res.writeHead(307, { Location: `/?connector=linkedin_ads&status=error` });
    res.end();
  }
}
