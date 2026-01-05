import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";
import {
  markDataSourceError,
  setDataSourceCredentials,
} from "@/lib/server/onboarding-config";
import { parse } from "cookie";

// Amazon LWA token endpoint
const AMAZON_TOKEN_URL = "https://api.amazon.com/auth/o2/token";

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

  const clientId = process.env.AMAZON_ADS_CLIENT_ID;
  const clientSecret = process.env.AMAZON_ADS_CLIENT_SECRET;
  const redirectUri = process.env.AMAZON_ADS_OAUTH_REDIRECT_URI;
  if (!clientId || !clientSecret || !redirectUri) {
    return res.status(400).json({ error: "Missing Amazon Ads OAuth env" });
  }

  // Validate OAuth state to prevent CSRF
  const cookies = req.headers.cookie ? parse(req.headers.cookie) : {};
  const stateParam = Array.isArray(req.query.state)
    ? req.query.state[0]
    : req.query.state;
  if (!stateParam) return res.status(400).json({ error: "Missing state" });

  try {
    const parsed = JSON.parse(decodeURIComponent(stateParam));
    if (!parsed?.nonce || cookies.amazon_ads_oauth_state !== parsed.nonce) {
      return res.status(400).json({ error: "Invalid OAuth state" });
    }
  } catch {
    return res.status(400).json({ error: "Invalid OAuth state" });
  }

  try {
    // Exchange authorization code for tokens
    const tokenRes = await fetch(AMAZON_TOKEN_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
        client_id: clientId,
        client_secret: clientSecret,
      }).toString(),
    });

    if (!tokenRes.ok) {
      const text = await tokenRes.text();
      await markDataSourceError(
        auth.orgId,
        "amazon_ads",
        `token_exchange_failed: ${text}`
      );
      res.writeHead(307, { Location: `/?connector=amazon_ads&status=error` });
      return res.end();
    }

    const tokenJson = (await tokenRes.json()) as {
      access_token: string;
      refresh_token: string;
      token_type: string;
      expires_in: number;
    };

    // Store credentials with expiration info
    await setDataSourceCredentials(
      auth.orgId,
      "amazon_ads",
      {
        credentials: {
          access_token: tokenJson.access_token,
          refresh_token: tokenJson.refresh_token,
          token_type: tokenJson.token_type,
          expires_in: tokenJson.expires_in,
          expires_at: Date.now() + tokenJson.expires_in * 1000,
        },
      },
      "connected"
    );

    res.writeHead(307, { Location: `/?connector=amazon_ads&status=connected` });
    res.end();
  } catch (error) {
    await markDataSourceError(
      auth.orgId,
      "amazon_ads",
      (error as Error).message
    );
    console.error("[connect/amazon-ads/callback] failed", error);
    res.writeHead(307, { Location: `/?connector=amazon_ads&status=error` });
    res.end();
  }
}
