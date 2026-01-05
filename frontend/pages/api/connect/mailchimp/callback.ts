import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";
import {
  markDataSourceError,
  setDataSourceCredentials,
} from "@/lib/server/onboarding-config";
import { parse } from "cookie";

const MAILCHIMP_TOKEN_URL = "https://login.mailchimp.com/oauth2/token";
const MAILCHIMP_METADATA_URL = "https://login.mailchimp.com/oauth2/metadata";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const auth = await requireAuthOrg(req);
  const code = Array.isArray(req.query.code)
    ? req.query.code[0]
    : req.query.code;
  const stateParam = Array.isArray(req.query.state)
    ? req.query.state[0]
    : req.query.state;

  if (!code) {
    return res.status(400).json({ error: "Missing code" });
  }

  const sourceType = "mailchimp";
  let expectedNonce: string | undefined;

  try {
    if (stateParam) {
      const parsed = JSON.parse(decodeURIComponent(stateParam));
      expectedNonce = parsed?.nonce;
    }
  } catch {
    // ignore parse errors
  }

  const cookies = req.headers.cookie ? parse(req.headers.cookie) : {};
  if (!expectedNonce || cookies.mailchimp_oauth_state !== expectedNonce) {
    return res.status(400).json({ error: "Invalid OAuth state" });
  }

  const clientId = process.env.MAILCHIMP_CLIENT_ID;
  const clientSecret = process.env.MAILCHIMP_CLIENT_SECRET;
  const redirectUri = process.env.MAILCHIMP_REDIRECT_URI;

  if (!clientId || !clientSecret || !redirectUri) {
    return res.status(400).json({ error: "Missing Mailchimp OAuth env" });
  }

  try {
    // Step 1: Exchange code for access token
    const body = new URLSearchParams({
      grant_type: "authorization_code",
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      code,
    });

    const tokenRes = await fetch(MAILCHIMP_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });

    if (!tokenRes.ok) {
      const text = await tokenRes.text();
      await markDataSourceError(
        auth.orgId,
        sourceType,
        `token_exchange_failed: ${text}`
      );
      res.writeHead(307, {
        Location: `/?connector=${sourceType}&status=error`,
      });
      return res.end();
    }

    const tokenJson = (await tokenRes.json()) as {
      access_token: string;
      [key: string]: unknown;
    };

    // Step 2: Get metadata (API endpoint URL) using the access token
    const metadataRes = await fetch(MAILCHIMP_METADATA_URL, {
      method: "GET",
      headers: {
        Authorization: `OAuth ${tokenJson.access_token}`,
      },
    });

    let apiEndpoint = "";
    if (metadataRes.ok) {
      const metadata = (await metadataRes.json()) as {
        api_endpoint?: string;
        dc?: string;
      };
      apiEndpoint = metadata.api_endpoint || "";
    }

    // Store credentials including the API endpoint
    await setDataSourceCredentials(
      auth.orgId,
      sourceType,
      {
        credentials: {
          ...tokenJson,
          api_endpoint: apiEndpoint,
        },
      },
      "connected"
    );

    // Clear the state cookie
    res.setHeader(
      "Set-Cookie",
      `mailchimp_oauth_state=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`
    );

    res.writeHead(307, {
      Location: `/?connector=${sourceType}&status=connected`,
    });
    res.end();
  } catch (error) {
    await markDataSourceError(auth.orgId, sourceType, (error as Error).message);
    console.error("[connect/mailchimp/callback] failed", error);
    res.writeHead(307, { Location: `/?connector=${sourceType}&status=error` });
    res.end();
  }
}
