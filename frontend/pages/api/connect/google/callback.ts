import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";
import { setDataSourceCredentials } from "@/lib/server/onboarding-config";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const auth = await requireAuthOrg(req);
    const code = Array.isArray(req.query.code) ? req.query.code[0] : req.query.code;
    const stateParam = Array.isArray(req.query.state) ? req.query.state[0] : req.query.state;
    if (!code) {
      return res.status(400).json({ error: "Missing code" });
    }

    let sourceType = "ga4";
    try {
      if (stateParam) {
        const parsed = JSON.parse(decodeURIComponent(stateParam));
        if (parsed?.source) sourceType = parsed.source;
      }
    } catch {
      // ignore
    }

    // NOTE: In a production setup, exchange the code for tokens via Google's token endpoint.
    // Here we stub the token to mark the connector as linked.
    const fakeToken = {
      access_token: "stub",
      refresh_token: "stub",
      expires_at: new Date(Date.now() + 55 * 60 * 1000).toISOString(),
      obtained_at: new Date().toISOString(),
      provider: "google",
    };

    await setDataSourceCredentials(auth.orgId, sourceType, { credentials: fakeToken }, "connected");

    res.writeHead(307, { Location: `/?connector=${sourceType}&status=connected` });
    res.end();
  } catch (error) {
    console.error("[connect/google/callback] failed", error);
    const status = (error as { status?: number }).status ?? 500;
    const message = (error as Error).message ?? "Unexpected error";
    return res.status(status).json({ error: message });
  }
}
