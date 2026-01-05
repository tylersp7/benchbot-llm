import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";

const GOOGLE_SCOPES: Record<string, string[]> = {
  ga4: ["https://www.googleapis.com/auth/analytics.readonly"],
  google_ads: ["https://www.googleapis.com/auth/adwords"],
  gsc: ["https://www.googleapis.com/auth/webmasters.readonly"],
  gbp_insights: [
    "https://www.googleapis.com/auth/business.manage",
    "https://www.googleapis.com/auth/plus.business.manage",
  ],
};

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

    const source = Array.isArray(req.query.source)
      ? req.query.source[0]
      : req.query.source;
    if (!source || !(source in GOOGLE_SCOPES)) {
      return res.status(400).json({ error: "Invalid source" });
    }

    const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID;
    const redirectUri = process.env.GOOGLE_OAUTH_REDIRECT_URI;
    if (!clientId || !redirectUri) {
      return res.status(400).json({
        error:
          "Missing Google OAuth env (GOOGLE_OAUTH_CLIENT_ID/GOOGLE_OAUTH_REDIRECT_URI)",
      });
    }

    const nonce = crypto.randomUUID();
    const state = encodeURIComponent(JSON.stringify({ source, nonce }));
    res.setHeader(
      "Set-Cookie",
      `google_oauth_state=${nonce}; Path=/; HttpOnly; Secure; SameSite=Lax`
    );
    const scope = encodeURIComponent(GOOGLE_SCOPES[source].join(" "));

    const url = `https://accounts.google.com/o/oauth2/v2/auth?response_type=code&client_id=${encodeURIComponent(
      clientId
    )}&redirect_uri=${encodeURIComponent(redirectUri)}&scope=${scope}&state=${state}&access_type=offline&prompt=consent`;

    res.writeHead(307, { Location: url });
    res.end();
  } catch (error) {
    console.error("[connect/google/authorize] failed", error);
    const status = (error as { status?: number }).status ?? 500;
    const message = (error as Error).message ?? "Unexpected error";
    return res.status(status).json({ error: message });
  }
}
