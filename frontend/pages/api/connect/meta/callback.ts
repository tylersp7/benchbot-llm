import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";
import {
  markDataSourceError,
  setDataSourceCredentials,
} from "@/lib/server/onboarding-config";
import { parse } from "cookie";

const META_TOKEN_URL = "https://graph.facebook.com/v18.0/oauth/access_token";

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

  const clientId = process.env.META_APP_ID;
  const clientSecret = process.env.META_APP_SECRET;
  const redirectUri = process.env.META_OAUTH_REDIRECT_URI;
  if (!clientId || !clientSecret || !redirectUri) {
    return res.status(400).json({ error: "Missing Meta OAuth env" });
  }

  const cookies = req.headers.cookie ? parse(req.headers.cookie) : {};
  const stateParam = Array.isArray(req.query.state)
    ? req.query.state[0]
    : req.query.state;
  if (!stateParam) return res.status(400).json({ error: "Missing state" });
  try {
    const parsed = JSON.parse(decodeURIComponent(stateParam));
    if (!parsed?.nonce || cookies.meta_oauth_state !== parsed.nonce) {
      return res.status(400).json({ error: "Invalid OAuth state" });
    }
  } catch {
    return res.status(400).json({ error: "Invalid OAuth state" });
  }

  try {
    const tokenUrl = `${META_TOKEN_URL}?client_id=${encodeURIComponent(clientId)}&redirect_uri=${encodeURIComponent(
      redirectUri
    )}&client_secret=${encodeURIComponent(clientSecret)}&code=${encodeURIComponent(code)}`;

    const tokenRes = await fetch(tokenUrl, { method: "GET" });
    if (!tokenRes.ok) {
      const text = await tokenRes.text();
      await markDataSourceError(
        auth.orgId,
        "meta_ads",
        `token_exchange_failed: ${text}`
      );
      res.writeHead(307, { Location: `/?connector=meta_ads&status=error` });
      return res.end();
    }
    const tokenJson = (await tokenRes.json()) as Record<string, unknown>;
    await setDataSourceCredentials(
      auth.orgId,
      "meta_ads",
      { credentials: tokenJson },
      "connected"
    );
    res.writeHead(307, { Location: `/?connector=meta_ads&status=connected` });
    res.end();
  } catch (error) {
    await markDataSourceError(auth.orgId, "meta_ads", (error as Error).message);
    console.error("[connect/meta/callback] failed", error);
    res.writeHead(307, { Location: `/?connector=meta_ads&status=error` });
    res.end();
  }
}
