import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";
import {
  markDataSourceError,
  setDataSourceCredentials,
} from "@/lib/server/onboarding-config";
import { parse } from "cookie";
import { listAccessibleCustomers } from "@/lib/server/google-ads-accounts";

const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";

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
  if (!code) return res.status(400).json({ error: "Missing code" });

  let sourceType = "ga4";
  let expectedNonce: string | undefined;
  try {
    if (stateParam) {
      const parsed = JSON.parse(decodeURIComponent(stateParam));
      if (parsed?.source) sourceType = parsed.source;
      expectedNonce = parsed?.nonce;
    }
  } catch {
    // ignore
  }

  const cookies = req.headers.cookie ? parse(req.headers.cookie) : {};
  if (!expectedNonce || cookies.google_oauth_state !== expectedNonce) {
    return res.status(400).json({ error: "Invalid OAuth state" });
  }

  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_OAUTH_REDIRECT_URI;
  if (!clientId || !clientSecret || !redirectUri) {
    return res.status(400).json({ error: "Missing Google OAuth env" });
  }

  try {
    const body = new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
      access_type: "offline",
      prompt: "consent",
    });

    const tokenRes = await fetch(GOOGLE_TOKEN_URL, {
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

    const tokenJson = (await tokenRes.json()) as Record<string, unknown>;

    // For Google Ads, we need to fetch accessible accounts and let user select one
    if (sourceType === "google_ads") {
      const developerToken = process.env.GOOGLE_ADS_DEVELOPER_TOKEN;
      if (!developerToken) {
        await markDataSourceError(
          auth.orgId,
          sourceType,
          "Missing GOOGLE_ADS_DEVELOPER_TOKEN"
        );
        res.writeHead(307, {
          Location: `/?connector=${sourceType}&status=error&message=missing_developer_token`,
        });
        return res.end();
      }

      try {
        const accessToken = tokenJson.access_token as string;
        const customerIds = await listAccessibleCustomers(
          accessToken,
          developerToken
        );

        if (customerIds.length === 0) {
          await markDataSourceError(
            auth.orgId,
            sourceType,
            "No accessible Google Ads accounts found"
          );
          res.writeHead(307, {
            Location: `/?connector=${sourceType}&status=error&message=no_accounts`,
          });
          return res.end();
        }

        // Store tokens temporarily (without customer_id yet)
        await setDataSourceCredentials(
          auth.orgId,
          sourceType,
          { credentials: tokenJson },
          "pending"
        );

        if (customerIds.length === 1) {
          // Only one account - auto-select it
          await setDataSourceCredentials(
            auth.orgId,
            sourceType,
            { credentials: { ...tokenJson, customer_id: customerIds[0] } },
            "connected"
          );
          res.writeHead(307, {
            Location: `/?connector=${sourceType}&status=connected`,
          });
          return res.end();
        }

        // Multiple accounts - redirect to account selection page
        const accountsParam = encodeURIComponent(customerIds.join(","));
        res.writeHead(307, {
          Location: `/connect/google-ads/select-account?accounts=${accountsParam}`,
        });
        return res.end();
      } catch (adsError) {
        console.error(
          "[connect/google/callback] Google Ads API error:",
          adsError
        );
        // Still save the credentials but mark as pending
        await setDataSourceCredentials(
          auth.orgId,
          sourceType,
          { credentials: tokenJson },
          "pending"
        );
        await markDataSourceError(
          auth.orgId,
          sourceType,
          `Failed to list accounts: ${(adsError as Error).message}`
        );
        res.writeHead(307, {
          Location: `/?connector=${sourceType}&status=error&message=api_error`,
        });
        return res.end();
      }
    }

    // For other Google services, just save and redirect
    await setDataSourceCredentials(
      auth.orgId,
      sourceType,
      { credentials: tokenJson },
      "connected"
    );
    res.writeHead(307, {
      Location: `/?connector=${sourceType}&status=connected`,
    });
    res.end();
  } catch (error) {
    await markDataSourceError(auth.orgId, sourceType, (error as Error).message);
    console.error("[connect/google/callback] failed", error);
    res.writeHead(307, { Location: `/?connector=${sourceType}&status=error` });
    res.end();
  }
}
