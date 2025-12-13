/* eslint-disable no-console */
import { httpRequest } from "./http-client";
import { setDataSourceCredentials, markDataSourceError } from "./onboarding-config";

type ProviderToken = {
  access_token: string;
  refresh_token?: string;
  expires_at?: string;
};

export async function refreshGoogleToken(
  orgId: string,
  sourceType: string,
  credentials: Record<string, unknown>
): Promise<ProviderToken> {
  const refreshToken = credentials.refresh_token as string | undefined;
  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;
  if (!refreshToken || !clientId || !clientSecret) {
    throw new Error("Missing Google refresh token or client config");
  }

  try {
    const res = await httpRequest<{
      access_token: string;
      expires_in?: number;
    }>("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: refreshToken,
        client_id: clientId,
        client_secret: clientSecret,
      }).toString(),
      retries: 1,
    });

    const access_token = res.data.access_token;
    const expires_at = res.data.expires_in
      ? new Date(Date.now() + res.data.expires_in * 1000).toISOString()
      : undefined;

    await setDataSourceCredentials(orgId, sourceType, {
      ...credentials,
      access_token,
      expires_at,
    });

    console.info("[token-refresh] google success", { orgId, sourceType, expires_at });
    return { access_token, refresh_token: refreshToken, expires_at };
  } catch (error) {
    console.error("[token-refresh] google failed", { orgId, sourceType, error: (error as Error).message });
    await markDataSourceError(orgId, sourceType, (error as Error).message);
    throw error;
  }
}

// Stubs for other providers; implement when app IDs/secrets are configured
export async function refreshMetaToken(
  orgId: string,
  sourceType: string,
  credentials: Record<string, unknown>
): Promise<ProviderToken> {
  const refreshToken = credentials.refresh_token as string | undefined;
  const clientId = process.env.META_APP_ID;
  const clientSecret = process.env.META_APP_SECRET;
  if (!refreshToken || !clientId || !clientSecret) {
    throw new Error("Missing Meta refresh token or client config");
  }

  try {
    const res = await httpRequest<{ access_token: string; expires_in?: number }>(
      `https://graph.facebook.com/v18.0/oauth/access_token?grant_type=fb_exchange_token&client_id=${clientId}&client_secret=${clientSecret}&fb_exchange_token=${refreshToken}`,
      {
        method: "GET",
        retries: 1,
      }
    );

    const access_token = res.data.access_token;
    const expires_at = res.data.expires_in
      ? new Date(Date.now() + res.data.expires_in * 1000).toISOString()
      : undefined;

    await setDataSourceCredentials(orgId, sourceType, {
      ...credentials,
      access_token,
      expires_at,
    });

    console.info("[token-refresh] meta success", { orgId, sourceType, expires_at });
    return { access_token, refresh_token: refreshToken, expires_at };
  } catch (error) {
    console.error("[token-refresh] meta failed", { orgId, sourceType, error: (error as Error).message });
    await markDataSourceError(orgId, sourceType, (error as Error).message);
    throw error;
  }
}

export async function refreshLinkedInToken(
  orgId: string,
  sourceType: string,
  credentials: Record<string, unknown>
): Promise<ProviderToken> {
  const refreshToken = credentials.refresh_token as string | undefined;
  const clientId = process.env.LINKEDIN_CLIENT_ID;
  const clientSecret = process.env.LINKEDIN_CLIENT_SECRET;
  const redirectUri = process.env.LINKEDIN_REDIRECT_URI;
  if (!refreshToken || !clientId || !clientSecret || !redirectUri) {
    throw new Error("Missing LinkedIn refresh token or client config");
  }

  try {
    const res = await httpRequest<{ access_token: string; expires_in?: number }>(
      "https://www.linkedin.com/oauth/v2/accessToken",
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "refresh_token",
          refresh_token: refreshToken,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: redirectUri,
        }).toString(),
        retries: 1,
      }
    );

    const access_token = res.data.access_token;
    const expires_at = res.data.expires_in
      ? new Date(Date.now() + res.data.expires_in * 1000).toISOString()
      : undefined;

    await setDataSourceCredentials(orgId, sourceType, {
      ...credentials,
      access_token,
      expires_at,
    });

    console.info("[token-refresh] linkedin success", { orgId, sourceType, expires_at });
    return { access_token, refresh_token: refreshToken, expires_at };
  } catch (error) {
    console.error("[token-refresh] linkedin failed", { orgId, sourceType, error: (error as Error).message });
    await markDataSourceError(orgId, sourceType, (error as Error).message);
    throw error;
  }
}

export async function refreshTikTokToken(
  orgId: string,
  sourceType: string,
  credentials: Record<string, unknown>
): Promise<ProviderToken> {
  const refreshToken = credentials.refresh_token as string | undefined;
  const clientId = process.env.TIKTOK_CLIENT_ID;
  const clientSecret = process.env.TIKTOK_CLIENT_SECRET;
  if (!refreshToken || !clientId || !clientSecret) {
    throw new Error("Missing TikTok refresh token or client config");
  }

  try {
    const res = await httpRequest<{ data?: { access_token?: string; expires_in?: number; refresh_token?: string; refresh_expires_in?: number } }>(
      "https://business-api.tiktok.com/open_api/v1.3/oauth2/refresh_token/",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          app_id: clientId,
          secret: clientSecret,
          grant_type: "refresh_token",
          refresh_token: refreshToken,
        }),
        retries: 1,
      }
    );

    const tokenData = res.data?.data ?? {};
    const access_token = tokenData.access_token ?? credentials.access_token;
    const refresh_token = tokenData.refresh_token ?? refreshToken;
    const expires_at = tokenData.expires_in
      ? new Date(Date.now() + tokenData.expires_in * 1000).toISOString()
      : undefined;

    await setDataSourceCredentials(orgId, sourceType, {
      ...credentials,
      access_token,
      refresh_token,
      expires_at,
    });

    console.info("[token-refresh] tiktok success", { orgId, sourceType, expires_at });
    return { access_token: access_token as string, refresh_token: refresh_token as string, expires_at };
  } catch (error) {
    console.error("[token-refresh] tiktok failed", { orgId, sourceType, error: (error as Error).message });
    await markDataSourceError(orgId, sourceType, (error as Error).message);
    throw error;
  }
}

export async function refreshHubSpotToken(
  orgId: string,
  sourceType: string,
  credentials: Record<string, unknown>
): Promise<ProviderToken> {
  const refreshToken = credentials.refresh_token as string | undefined;
  const clientId = process.env.HUBSPOT_CLIENT_ID;
  const clientSecret = process.env.HUBSPOT_CLIENT_SECRET;
  if (!refreshToken || !clientId || !clientSecret) {
    throw new Error("Missing HubSpot refresh token or client config");
  }

  try {
    const res = await httpRequest<{
      access_token: string;
      refresh_token?: string;
      expires_in?: number;
    }>("https://api.hubapi.com/oauth/v1/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: refreshToken,
        client_id: clientId,
        client_secret: clientSecret,
      }).toString(),
      retries: 1,
    });

    const access_token = res.data.access_token;
    const refresh_token = res.data.refresh_token ?? refreshToken;
    const expires_at = res.data.expires_in
      ? new Date(Date.now() + res.data.expires_in * 1000).toISOString()
      : undefined;

    await setDataSourceCredentials(orgId, sourceType, {
      ...credentials,
      access_token,
      refresh_token,
      expires_at,
    });

    console.info("[token-refresh] hubspot success", { orgId, sourceType, expires_at });
    return { access_token, refresh_token, expires_at };
  } catch (error) {
    console.error("[token-refresh] hubspot failed", { orgId, sourceType, error: (error as Error).message });
    await markDataSourceError(orgId, sourceType, (error as Error).message);
    throw error;
  }
}

export async function refreshMailchimpToken(
  orgId: string,
  sourceType: string,
  credentials: Record<string, unknown>
): Promise<ProviderToken> {
  // Mailchimp access tokens don't expire and don't have refresh tokens
  // They last until the user disconnects the app
  // Just return the existing token
  const access_token = credentials.access_token as string | undefined;
  if (!access_token) {
    throw new Error("Missing Mailchimp access token");
  }

  console.info("[token-refresh] mailchimp - tokens don't expire", { orgId, sourceType });
  return { access_token };
}
