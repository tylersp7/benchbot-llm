import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";
import {
  markDataSourceError,
  setDataSourceCredentials,
} from "@/lib/server/onboarding-config";
import { parse } from "cookie";

const TIKTOK_TOKEN_URL = "https://ads.tiktok.com/marketing_api/auth/token";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const auth = await requireAuthOrg(req);
  const code = Array.isArray(req.query.auth_code)
    ? req.query.auth_code[0]
    : req.query.auth_code;
  if (!code) return res.status(400).json({ error: "Missing code" });

  const clientId = process.env.TIKTOK_CLIENT_ID;
  const clientSecret = process.env.TIKTOK_CLIENT_SECRET;
  const redirectUri = process.env.TIKTOK_REDIRECT_URI;
  if (!clientId || !clientSecret || !redirectUri) {
    return res.status(400).json({ error: "Missing TikTok OAuth env" });
  }

  const cookies = req.headers.cookie ? parse(req.headers.cookie) : {};
  const stateParam = Array.isArray(req.query.state)
    ? req.query.state[0]
    : req.query.state;
  if (!stateParam) return res.status(400).json({ error: "Missing state" });
  try {
    const parsed = JSON.parse(decodeURIComponent(stateParam));
    if (!parsed?.nonce || cookies.tiktok_oauth_state !== parsed.nonce) {
      return res.status(400).json({ error: "Invalid OAuth state" });
    }
  } catch {
    return res.status(400).json({ error: "Invalid OAuth state" });
  }

  try {
    const body = new URLSearchParams({
      app_id: clientId,
      secret: clientSecret,
      auth_code: code,
      grant_type: "authorized_code",
      redirect_uri: redirectUri,
    });

    const tokenRes = await fetch(TIKTOK_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });

    if (!tokenRes.ok) {
      const text = await tokenRes.text();
      await markDataSourceError(
        auth.orgId,
        "tiktok_ads",
        `token_exchange_failed: ${text}`
      );
      res.writeHead(307, { Location: `/?connector=tiktok_ads&status=error` });
      return res.end();
    }
    const tokenJson = (await tokenRes.json()) as Record<string, unknown>;
    await setDataSourceCredentials(
      auth.orgId,
      "tiktok_ads",
      { credentials: tokenJson },
      "connected"
    );
    res.writeHead(307, { Location: `/?connector=tiktok_ads&status=connected` });
    res.end();
  } catch (error) {
    await markDataSourceError(
      auth.orgId,
      "tiktok_ads",
      (error as Error).message
    );
    console.error("[connect/tiktok/callback] failed", error);
    res.writeHead(307, { Location: `/?connector=tiktok_ads&status=error` });
    res.end();
  }
}
