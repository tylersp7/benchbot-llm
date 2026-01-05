import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";

const ZOHO_SCOPES = ["ZohoCRM.modules.ALL", "ZohoCRM.settings.ALL"];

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

    const clientId = process.env.ZOHO_CLIENT_ID;
    const redirectUri = process.env.ZOHO_REDIRECT_URI;
    if (!clientId || !redirectUri) {
      return res.status(400).json({
        error: "Missing Zoho OAuth env (ZOHO_CLIENT_ID/ZOHO_REDIRECT_URI)",
      });
    }

    const nonce = crypto.randomUUID();
    const state = encodeURIComponent(
      JSON.stringify({ source: "zoho_crm", nonce })
    );
    res.setHeader(
      "Set-Cookie",
      `zoho_oauth_state=${nonce}; Path=/; HttpOnly; Secure; SameSite=Lax`
    );

    const scope = encodeURIComponent(ZOHO_SCOPES.join(","));
    const url = `https://accounts.zoho.com/oauth/v2/auth?client_id=${encodeURIComponent(
      clientId
    )}&response_type=code&redirect_uri=${encodeURIComponent(redirectUri)}&scope=${scope}&state=${state}&access_type=offline`;

    res.writeHead(307, { Location: url });
    res.end();
  } catch (error) {
    console.error("[connect/zoho/authorize] failed", error);
    const status = (error as { status?: number }).status ?? 500;
    const message = (error as Error).message ?? "Unexpected error";
    return res.status(status).json({ error: message });
  }
}
