import type { NextApiRequest, NextApiResponse } from "next";
import { parse } from "cookie";
import { requireAuthOrg } from "@/lib/server/auth";
import {
  markDataSourceError,
  setDataSourceCredentials,
} from "@/lib/server/onboarding-config";

const SHOP_DOMAIN_REGEX = /^[a-z0-9-]+\.myshopify\.com$/;
const SHOPIFY_DEFAULT_SCOPES = [
  "read_orders",
  "read_products",
  "read_customers",
];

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
  const shop = Array.isArray(req.query.shop)
    ? req.query.shop[0]?.toLowerCase()
    : req.query.shop?.toLowerCase();
  const stateParam = Array.isArray(req.query.state)
    ? req.query.state[0]
    : req.query.state;
  const cookies = req.headers.cookie ? parse(req.headers.cookie) : {};

  if (!code || !shop) {
    return res.status(400).json({ error: "Missing code or shop parameter" });
  }
  if (!SHOP_DOMAIN_REGEX.test(shop)) {
    return res.status(400).json({ error: "Invalid shop domain" });
  }

  let expectedShop: string | undefined;
  let expectedNonce: string | undefined;
  if (stateParam) {
    try {
      const decoded = JSON.parse(decodeURIComponent(stateParam));
      expectedShop = decoded?.shop;
      expectedNonce = decoded?.nonce;
    } catch {
      // ignore
    }
  }

  if (
    !expectedNonce ||
    cookies.shopify_oauth_state !== expectedNonce ||
    expectedShop !== shop
  ) {
    return res.status(400).json({ error: "Invalid OAuth state" });
  }

  const clientId = process.env.SHOPIFY_API_KEY;
  const clientSecret = process.env.SHOPIFY_API_SECRET;
  const redirectUri = process.env.SHOPIFY_OAUTH_REDIRECT_URI;
  if (!clientId || !clientSecret || !redirectUri) {
    return res
      .status(400)
      .json({ error: "Missing Shopify OAuth configuration" });
  }

  try {
    const tokenResponse = await fetch(
      `https://${shop}/admin/oauth/access_token`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client_id: clientId,
          client_secret: clientSecret,
          code,
        }),
      }
    );

    if (!tokenResponse.ok) {
      const text = await tokenResponse.text();
      await markDataSourceError(
        auth.orgId,
        "shopify",
        `token_exchange_failed: ${text}`
      );
      res.writeHead(307, { Location: `/?connector=shopify&status=error` });
      return res.end();
    }

    const tokenJson = (await tokenResponse.json()) as Record<string, unknown>;
    await setDataSourceCredentials(
      auth.orgId,
      "shopify",
      {
        credentials: tokenJson,
        shop_domain: shop,
        scope:
          (tokenJson.scope as string | undefined) ??
          SHOPIFY_DEFAULT_SCOPES.join(","),
      },
      "connected"
    );

    res.writeHead(307, { Location: `/?connector=shopify&status=connected` });
    res.end();
  } catch (error) {
    await markDataSourceError(auth.orgId, "shopify", (error as Error).message);
    console.error("[connect/shopify/callback] failed", error);
    res.writeHead(307, { Location: `/?connector=shopify&status=error` });
    res.end();
  }
}
