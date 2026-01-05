import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";
import {
  markDataSourceError,
  setDataSourceCredentials,
} from "@/lib/server/onboarding-config";
import { parse } from "cookie";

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
  const stateParam = Array.isArray(req.query.state)
    ? req.query.state[0]
    : req.query.state;

  if (!code) return res.status(400).json({ error: "Missing code" });

  const sourceType = "paypal";
  let expectedNonce: string | undefined;

  try {
    if (stateParam) {
      const parsed = JSON.parse(decodeURIComponent(stateParam));
      expectedNonce = parsed?.nonce;
    }
  } catch {
    /* ignore */
  }

  const cookies = req.headers.cookie ? parse(req.headers.cookie) : {};
  if (!expectedNonce || cookies.paypal_oauth_state !== expectedNonce) {
    return res.status(400).json({ error: "Invalid OAuth state" });
  }

  const clientId = process.env.PAYPAL_CLIENT_ID;
  const clientSecret = process.env.PAYPAL_CLIENT_SECRET;
  const redirectUri = process.env.PAYPAL_REDIRECT_URI;

  if (!clientId || !clientSecret || !redirectUri) {
    return res.status(400).json({ error: "Missing PayPal OAuth env" });
  }

  try {
    const body = new URLSearchParams({
      grant_type: "authorization_code",
      code,
    });

    const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString(
      "base64"
    );
    // Use sandbox URL for testing, production URL for live
    const tokenUrl =
      process.env.PAYPAL_SANDBOX === "true"
        ? "https://api-m.sandbox.paypal.com/v1/oauth2/token"
        : "https://api-m.paypal.com/v1/oauth2/token";

    const tokenRes = await fetch(tokenUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: `Basic ${basicAuth}`,
      },
      body,
    });

    if (!tokenRes.ok) {
      const text = await tokenRes.text();
      await markDataSourceError(
        auth.orgId,
        sourceType,
        `token_exchange_failed: ${text}`
      );
      res.writeHead(307, {
        Location: `/?connector=${sourceType}&status=error`,
      });
      return res.end();
    }

    const tokenJson = (await tokenRes.json()) as Record<string, unknown>;
    await setDataSourceCredentials(
      auth.orgId,
      sourceType,
      { credentials: tokenJson },
      "connected"
    );

    res.setHeader(
      "Set-Cookie",
      `paypal_oauth_state=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`
    );
    res.writeHead(307, {
      Location: `/?connector=${sourceType}&status=connected`,
    });
    res.end();
  } catch (error) {
    await markDataSourceError(auth.orgId, sourceType, (error as Error).message);
    console.error("[connect/paypal/callback] failed", error);
    res.writeHead(307, { Location: `/?connector=${sourceType}&status=error` });
    res.end();
  }
}
