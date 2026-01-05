import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";

const QUICKBOOKS_SCOPES = ["com.intuit.quickbooks.accounting"];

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

    const clientId = process.env.QUICKBOOKS_CLIENT_ID;
    const redirectUri = process.env.QUICKBOOKS_REDIRECT_URI;
    if (!clientId || !redirectUri) {
      return res.status(400).json({
        error:
          "Missing QuickBooks OAuth env (QUICKBOOKS_CLIENT_ID/QUICKBOOKS_REDIRECT_URI)",
      });
    }

    const nonce = crypto.randomUUID();
    const state = encodeURIComponent(
      JSON.stringify({ source: "quickbooks", nonce })
    );
    res.setHeader(
      "Set-Cookie",
      `quickbooks_oauth_state=${nonce}; Path=/; HttpOnly; Secure; SameSite=Lax`
    );

    const scope = encodeURIComponent(QUICKBOOKS_SCOPES.join(" "));
    const url = `https://appcenter.intuit.com/connect/oauth2?client_id=${encodeURIComponent(
      clientId
    )}&response_type=code&redirect_uri=${encodeURIComponent(redirectUri)}&scope=${scope}&state=${state}`;

    res.writeHead(307, { Location: url });
    res.end();
  } catch (error) {
    console.error("[connect/quickbooks/authorize] failed", error);
    const status = (error as { status?: number }).status ?? 500;
    const message = (error as Error).message ?? "Unexpected error";
    return res.status(status).json({ error: message });
  }
}
