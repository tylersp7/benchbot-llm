import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";

// Stripe Connect uses OAuth for connecting merchant accounts
const STRIPE_SCOPES = ["read_write"];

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

    const clientId = process.env.STRIPE_CLIENT_ID;
    const redirectUri = process.env.STRIPE_REDIRECT_URI;
    if (!clientId || !redirectUri) {
      return res.status(400).json({
        error:
          "Missing Stripe OAuth env (STRIPE_CLIENT_ID/STRIPE_REDIRECT_URI)",
      });
    }

    const nonce = crypto.randomUUID();
    const state = encodeURIComponent(
      JSON.stringify({ source: "stripe", nonce })
    );
    res.setHeader(
      "Set-Cookie",
      `stripe_oauth_state=${nonce}; Path=/; HttpOnly; Secure; SameSite=Lax`
    );

    const scope = STRIPE_SCOPES.join(" ");
    const url = `https://connect.stripe.com/oauth/authorize?client_id=${encodeURIComponent(
      clientId
    )}&response_type=code&redirect_uri=${encodeURIComponent(redirectUri)}&scope=${scope}&state=${state}`;

    res.writeHead(307, { Location: url });
    res.end();
  } catch (error) {
    console.error("[connect/stripe/authorize] failed", error);
    const status = (error as { status?: number }).status ?? 500;
    const message = (error as Error).message ?? "Unexpected error";
    return res.status(status).json({ error: message });
  }
}
