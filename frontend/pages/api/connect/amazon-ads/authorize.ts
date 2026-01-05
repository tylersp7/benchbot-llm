import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";

// Amazon Ads API scopes
// advertising::campaign_management - Read/write access to campaigns
// profile - Access to user profile info
const AMAZON_ADS_SCOPE = "advertising::campaign_management profile";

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

    const clientId = process.env.AMAZON_ADS_CLIENT_ID;
    const redirectUri = process.env.AMAZON_ADS_OAUTH_REDIRECT_URI;
    if (!clientId || !redirectUri) {
      return res.status(400).json({
        error:
          "Missing Amazon Ads OAuth env (AMAZON_ADS_CLIENT_ID/AMAZON_ADS_OAUTH_REDIRECT_URI)",
      });
    }

    const nonce = crypto.randomUUID();
    const state = encodeURIComponent(
      JSON.stringify({ source: "amazon_ads", nonce })
    );
    res.setHeader(
      "Set-Cookie",
      `amazon_ads_oauth_state=${nonce}; Path=/; HttpOnly; Secure; SameSite=Lax`
    );

    // Amazon Login with Amazon (LWA) authorization endpoint
    const url = new URL("https://www.amazon.com/ap/oa");
    url.searchParams.set("client_id", clientId);
    url.searchParams.set("scope", AMAZON_ADS_SCOPE);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("state", state);

    res.writeHead(307, { Location: url.toString() });
    res.end();
  } catch (error) {
    console.error("[connect/amazon-ads/authorize] failed", error);
    const status = (error as { status?: number }).status ?? 500;
    const message = (error as Error).message ?? "Unexpected error";
    return res.status(status).json({ error: message });
  }
}
