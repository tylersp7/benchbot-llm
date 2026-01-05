import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";

const SNAPCHAT_SCOPES = ["snapchat-marketing-api"];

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

    const clientId = process.env.SNAPCHAT_CLIENT_ID;
    const redirectUri = process.env.SNAPCHAT_REDIRECT_URI;
    if (!clientId || !redirectUri) {
      return res.status(400).json({
        error:
          "Missing Snapchat OAuth env (SNAPCHAT_CLIENT_ID/SNAPCHAT_REDIRECT_URI)",
      });
    }

    const nonce = crypto.randomUUID();
    const state = encodeURIComponent(
      JSON.stringify({ source: "snapchat_ads", nonce })
    );
    res.setHeader(
      "Set-Cookie",
      `snapchat_oauth_state=${nonce}; Path=/; HttpOnly; Secure; SameSite=Lax`
    );

    const scope = encodeURIComponent(SNAPCHAT_SCOPES.join(" "));
    const url = `https://accounts.snapchat.com/login/oauth2/authorize?client_id=${encodeURIComponent(
      clientId
    )}&response_type=code&redirect_uri=${encodeURIComponent(redirectUri)}&scope=${scope}&state=${state}`;

    res.writeHead(307, { Location: url });
    res.end();
  } catch (error) {
    console.error("[connect/snapchat/authorize] failed", error);
    const status = (error as { status?: number }).status ?? 500;
    const message = (error as Error).message ?? "Unexpected error";
    return res.status(status).json({ error: message });
  }
}
