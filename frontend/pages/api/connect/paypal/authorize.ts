import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";

// PayPal uses OAuth 2.0 for REST API access
const PAYPAL_SCOPES = [
  "openid",
  "email",
  "https://uri.paypal.com/services/reporting/search/read",
];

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

    const clientId = process.env.PAYPAL_CLIENT_ID;
    const redirectUri = process.env.PAYPAL_REDIRECT_URI;
    if (!clientId || !redirectUri) {
      return res.status(400).json({
        error:
          "Missing PayPal OAuth env (PAYPAL_CLIENT_ID/PAYPAL_REDIRECT_URI)",
      });
    }

    const nonce = crypto.randomUUID();
    const state = encodeURIComponent(
      JSON.stringify({ source: "paypal", nonce })
    );
    res.setHeader(
      "Set-Cookie",
      `paypal_oauth_state=${nonce}; Path=/; HttpOnly; Secure; SameSite=Lax`
    );

    const scope = encodeURIComponent(PAYPAL_SCOPES.join(" "));
    // Use sandbox URL for testing, production URL for live
    const baseUrl =
      process.env.PAYPAL_SANDBOX === "true"
        ? "https://www.sandbox.paypal.com"
        : "https://www.paypal.com";
    const url = `${baseUrl}/signin/authorize?client_id=${encodeURIComponent(
      clientId
    )}&response_type=code&redirect_uri=${encodeURIComponent(redirectUri)}&scope=${scope}&state=${state}`;

    res.writeHead(307, { Location: url });
    res.end();
  } catch (error) {
    console.error("[connect/paypal/authorize] failed", error);
    const status = (error as { status?: number }).status ?? 500;
    const message = (error as Error).message ?? "Unexpected error";
    return res.status(status).json({ error: message });
  }
}
