import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";

const TIKTOK_SCOPE = "user.info.basic,ad.account,ad.report";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  await requireAuthOrg(req);

  const clientId = process.env.TIKTOK_CLIENT_ID;
  const redirectUri = process.env.TIKTOK_REDIRECT_URI;
  if (!clientId || !redirectUri) {
    return res.status(400).json({ error: "Missing TikTok OAuth env" });
  }

  const nonce = crypto.randomUUID();
  const state = encodeURIComponent(
    JSON.stringify({ source: "tiktok_ads", nonce })
  );
  res.setHeader(
    "Set-Cookie",
    `tiktok_oauth_state=${nonce}; Path=/; HttpOnly; Secure; SameSite=Lax`
  );
  const url = `https://ads.tiktok.com/marketing_api/auth?app_id=${encodeURIComponent(
    clientId
  )}&redirect_uri=${encodeURIComponent(redirectUri)}&state=${state}&scope=${encodeURIComponent(TIKTOK_SCOPE)}`;

  res.writeHead(307, { Location: url });
  res.end();
}
