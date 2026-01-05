import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";
import {
  markDataSourceError,
  setDataSourceCredentials,
} from "@/lib/server/onboarding-config";
import { parse } from "cookie";

const BIGCOMMERCE_TOKEN_URL = "https://login.bigcommerce.com/oauth2/token";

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
  const context = Array.isArray(req.query.context)
    ? req.query.context[0]
    : req.query.context;

  if (!code) return res.status(400).json({ error: "Missing code" });

  const sourceType = "bigcommerce";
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
  if (!expectedNonce || cookies.bigcommerce_oauth_state !== expectedNonce) {
    return res.status(400).json({ error: "Invalid OAuth state" });
  }

  const clientId = process.env.BIGCOMMERCE_CLIENT_ID;
  const clientSecret = process.env.BIGCOMMERCE_CLIENT_SECRET;
  const redirectUri = process.env.BIGCOMMERCE_REDIRECT_URI;

  if (!clientId || !clientSecret || !redirectUri) {
    return res.status(400).json({ error: "Missing BigCommerce OAuth env" });
  }

  try {
    const body = new URLSearchParams({
      grant_type: "authorization_code",
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      code,
      scope: "store_v2_orders_read_only store_v2_products_read_only",
      context: context || "",
    });

    const tokenRes = await fetch(BIGCOMMERCE_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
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
      `bigcommerce_oauth_state=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`
    );
    res.writeHead(307, {
      Location: `/?connector=${sourceType}&status=connected`,
    });
    res.end();
  } catch (error) {
    await markDataSourceError(auth.orgId, sourceType, (error as Error).message);
    console.error("[connect/bigcommerce/callback] failed", error);
    res.writeHead(307, { Location: `/?connector=${sourceType}&status=error` });
    res.end();
  }
}
