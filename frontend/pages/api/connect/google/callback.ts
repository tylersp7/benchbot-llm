import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";
import { markDataSourceError, setDataSourceCredentials } from "@/lib/server/onboarding-config";
import { parse } from "cookie";

const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const auth = await requireAuthOrg(req);
  const code = Array.isArray(req.query.code) ? req.query.code[0] : req.query.code;
  const stateParam = Array.isArray(req.query.state) ? req.query.state[0] : req.query.state;
  if (!code) return res.status(400).json({ error: "Missing code" });

  let sourceType = "ga4";
  let expectedNonce: string | undefined;
  try {
    if (stateParam) {
      const parsed = JSON.parse(decodeURIComponent(stateParam));
      if (parsed?.source) sourceType = parsed.source;
      expectedNonce = parsed?.nonce;
    }
  } catch {
    // ignore
  }

  const cookies = req.headers.cookie ? parse(req.headers.cookie) : {};
  if (!expectedNonce || cookies.google_oauth_state !== expectedNonce) {
    return res.status(400).json({ error: "Invalid OAuth state" });
  }

  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_OAUTH_REDIRECT_URI;
  if (!clientId || !clientSecret || !redirectUri) {
    return res.status(400).json({ error: "Missing Google OAuth env" });
  }

  try {
    const body = new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
      access_type: "offline",
      prompt: "consent",
    });

    const tokenRes = await fetch(GOOGLE_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });

    if (!tokenRes.ok) {
      const text = await tokenRes.text();
      await markDataSourceError(auth.orgId, sourceType, `token_exchange_failed: ${text}`);
      res.writeHead(307, { Location: `/?connector=${sourceType}&status=error` });
      return res.end();
    }

    const tokenJson = (await tokenRes.json()) as Record<string, unknown>;
    await setDataSourceCredentials(auth.orgId, sourceType, { credentials: tokenJson }, "connected");
    res.writeHead(307, { Location: `/?connector=${sourceType}&status=connected` });
    res.end();
  } catch (error) {
    await markDataSourceError(auth.orgId, sourceType, (error as Error).message);
    console.error("[connect/google/callback] failed", error);
    res.writeHead(307, { Location: `/?connector=${sourceType}&status=error` });
    res.end();
  }
}
