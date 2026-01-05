import type { NextApiRequest, NextApiResponse } from "next";
import crypto from "crypto";
import { requireAuthOrg } from "@/lib/server/auth";

const SHOPIFY_SCOPES = ["read_orders", "read_products", "read_customers"];
const SHOP_DOMAIN_REGEX = /^[a-z0-9-]+\.myshopify\.com$/;

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    await requireAuthOrg(req);

    const rawShop = Array.isArray(req.query.shop)
      ? req.query.shop[0]
      : req.query.shop;
    if (!rawShop) {
      return res.status(400).json({ error: "Missing shop parameter" });
    }

    const shop = rawShop.trim().toLowerCase();
    if (!SHOP_DOMAIN_REGEX.test(shop)) {
      return res
        .status(400)
        .json({ error: "Shop domain must end with .myshopify.com" });
    }

    const clientId = process.env.SHOPIFY_API_KEY;
    const redirectUri = process.env.SHOPIFY_OAUTH_REDIRECT_URI;
    if (!clientId || !redirectUri) {
      return res.status(400).json({
        error:
          "Missing Shopify OAuth config (SHOPIFY_API_KEY/SHOPIFY_OAUTH_REDIRECT_URI)",
      });
    }

    const nonce = crypto.randomUUID();
    const state = encodeURIComponent(JSON.stringify({ shop, nonce }));
    res.setHeader(
      "Set-Cookie",
      `shopify_oauth_state=${nonce}; Path=/; HttpOnly; Secure; SameSite=Lax`
    );

    const params = new URLSearchParams({
      client_id: clientId,
      scope: SHOPIFY_SCOPES.join(","),
      redirect_uri: redirectUri,
      state,
    });
    const url = `https://${shop}/admin/oauth/authorize?${params.toString()}`;

    res.writeHead(307, { Location: url });
    res.end();
  } catch (error) {
    console.error("[connect/shopify/authorize] failed", error);
    const status = (error as { status?: number }).status ?? 500;
    const message = (error as Error).message ?? "Unexpected error";
    return res.status(status).json({ error: message });
  }
}
