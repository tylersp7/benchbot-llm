import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";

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

    const clientId = process.env.PIPEDRIVE_CLIENT_ID;
    const redirectUri = process.env.PIPEDRIVE_REDIRECT_URI;
    if (!clientId || !redirectUri) {
      return res.status(400).json({
        error:
          "Missing Pipedrive OAuth env (PIPEDRIVE_CLIENT_ID/PIPEDRIVE_REDIRECT_URI)",
      });
    }

    const nonce = crypto.randomUUID();
    const state = encodeURIComponent(
      JSON.stringify({ source: "pipedrive", nonce })
    );
    res.setHeader(
      "Set-Cookie",
      `pipedrive_oauth_state=${nonce}; Path=/; HttpOnly; Secure; SameSite=Lax`
    );

    const url = `https://oauth.pipedrive.com/oauth/authorize?client_id=${encodeURIComponent(
      clientId
    )}&redirect_uri=${encodeURIComponent(redirectUri)}&state=${state}`;

    res.writeHead(307, { Location: url });
    res.end();
  } catch (error) {
    console.error("[connect/pipedrive/authorize] failed", error);
    const status = (error as { status?: number }).status ?? 500;
    const message = (error as Error).message ?? "Unexpected error";
    return res.status(status).json({ error: message });
  }
}
