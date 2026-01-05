import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";

const LINKEDIN_SCOPE = "r_ads r_ads_reporting";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  await requireAuthOrg(req);

  const clientId = process.env.LINKEDIN_CLIENT_ID;
  const redirectUri = process.env.LINKEDIN_REDIRECT_URI;
  if (!clientId || !redirectUri) {
    return res.status(400).json({ error: "Missing LinkedIn OAuth env" });
  }

  const nonce = crypto.randomUUID();
  const state = encodeURIComponent(
    JSON.stringify({ source: "linkedin_ads", nonce })
  );
  res.setHeader(
    "Set-Cookie",
    `linkedin_oauth_state=${nonce}; Path=/; HttpOnly; Secure; SameSite=Lax`
  );
  const url = `https://www.linkedin.com/oauth/v2/authorization?response_type=code&client_id=${encodeURIComponent(
    clientId
  )}&redirect_uri=${encodeURIComponent(redirectUri)}&scope=${encodeURIComponent(LINKEDIN_SCOPE)}&state=${state}`;

  res.writeHead(307, { Location: url });
  res.end();
}
