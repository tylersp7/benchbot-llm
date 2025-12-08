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
    if (!code) {
      return res.status(400).json({ error: "Missing code" });
    }

    const fakeToken = {
      access_token: "stub",
      refresh_token: "stub",
      expires_at: new Date(Date.now() + 55 * 60 * 1000).toISOString(),
      obtained_at: new Date().toISOString(),
      provider: "meta",
    };

    await setDataSourceCredentials(auth.orgId, "meta_ads", { credentials: fakeToken }, "connected");

    res.writeHead(307, { Location: `/?connector=meta_ads&status=connected` });
    res.end();
  } catch (error) {
    console.error("[connect/meta/callback] failed", error);
    const status = (error as { status?: number }).status ?? 500;
    const message = (error as Error).message ?? "Unexpected error";
    return res.status(status).json({ error: message });
  }
}
