/* eslint-disable no-console */
import { httpRequest } from "./http-client";
import {
  setDataSourceCredentials,
  markDataSourceError,
} from "./onboarding-config";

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

    console.info("[token-refresh] google success", {
      orgId,
      sourceType,
      expires_at,
    });
    return { access_token, refresh_token: refreshToken, expires_at };
  } catch (error) {
    console.error("[token-refresh] google failed", {
      orgId,
      sourceType,
      error: (error as Error).message,
    });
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
    const res = await httpRequest<{
      access_token: string;
      expires_in?: number;
    }>(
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

    console.info("[token-refresh] meta success", {
      orgId,
      sourceType,
      expires_at,
    });
    return { access_token, refresh_token: refreshToken, expires_at };
  } catch (error) {
    console.error("[token-refresh] meta failed", {
      orgId,
      sourceType,
      error: (error as Error).message,
    });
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
    const res = await httpRequest<{
      access_token: string;
      expires_in?: number;
    }>("https://www.linkedin.com/oauth/v2/accessToken", {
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

    console.info("[token-refresh] linkedin success", {
      orgId,
      sourceType,
      expires_at,
    });
    return { access_token, refresh_token: refreshToken, expires_at };
  } catch (error) {
    console.error("[token-refresh] linkedin failed", {
      orgId,
      sourceType,
      error: (error as Error).message,
    });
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
    const res = await httpRequest<{
      data?: {
        access_token?: string;
        expires_in?: number;
        refresh_token?: string;
        refresh_expires_in?: number;
      };
    }>("https://business-api.tiktok.com/open_api/v1.3/oauth2/refresh_token/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        app_id: clientId,
        secret: clientSecret,
        grant_type: "refresh_token",
        refresh_token: refreshToken,
      }),
      retries: 1,
    });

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

    console.info("[token-refresh] tiktok success", {
      orgId,
      sourceType,
      expires_at,
    });
    return {
      access_token: access_token as string,
      refresh_token: refresh_token as string,
      expires_at,
    };
  } catch (error) {
    console.error("[token-refresh] tiktok failed", {
      orgId,
      sourceType,
      error: (error as Error).message,
    });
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

    console.info("[token-refresh] hubspot success", {
      orgId,
      sourceType,
      expires_at,
    });
    return { access_token, refresh_token, expires_at };
  } catch (error) {
    console.error("[token-refresh] hubspot failed", {
      orgId,
      sourceType,
      error: (error as Error).message,
    });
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

  console.info("[token-refresh] mailchimp - tokens don't expire", {
    orgId,
    sourceType,
  });
  return { access_token };
}

export async function refreshBingToken(
  orgId: string,
  sourceType: string,
  credentials: Record<string, unknown>
): Promise<ProviderToken> {
  const refreshToken = credentials.refresh_token as string | undefined;
  const clientId = process.env.BING_ADS_CLIENT_ID;
  const clientSecret = process.env.BING_ADS_CLIENT_SECRET;
  if (!refreshToken || !clientId || !clientSecret) {
    throw new Error("Missing Bing Ads refresh token or client config");
  }

  try {
    const res = await httpRequest<{
      access_token: string;
      refresh_token?: string;
      expires_in?: number;
    }>("https://login.microsoftonline.com/common/oauth2/v2.0/token", {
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

    console.info("[token-refresh] bing success", {
      orgId,
      sourceType,
      expires_at,
    });
    return { access_token, refresh_token, expires_at };
  } catch (error) {
    console.error("[token-refresh] bing failed", {
      orgId,
      sourceType,
      error: (error as Error).message,
    });
    await markDataSourceError(orgId, sourceType, (error as Error).message);
    throw error;
  }
}

export async function refreshSnapchatToken(
  orgId: string,
  sourceType: string,
  credentials: Record<string, unknown>
): Promise<ProviderToken> {
  const refreshToken = credentials.refresh_token as string | undefined;
  const clientId = process.env.SNAPCHAT_CLIENT_ID;
  const clientSecret = process.env.SNAPCHAT_CLIENT_SECRET;
  if (!refreshToken || !clientId || !clientSecret) {
    throw new Error("Missing Snapchat refresh token or client config");
  }

  try {
    const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString(
      "base64"
    );
    const res = await httpRequest<{
      access_token: string;
      refresh_token?: string;
      expires_in?: number;
    }>("https://accounts.snapchat.com/login/oauth2/access_token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: `Basic ${basicAuth}`,
      },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: refreshToken,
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

    console.info("[token-refresh] snapchat success", {
      orgId,
      sourceType,
      expires_at,
    });
    return { access_token, refresh_token, expires_at };
  } catch (error) {
    console.error("[token-refresh] snapchat failed", {
      orgId,
      sourceType,
      error: (error as Error).message,
    });
    await markDataSourceError(orgId, sourceType, (error as Error).message);
    throw error;
  }
}

export async function refreshPinterestToken(
  orgId: string,
  sourceType: string,
  credentials: Record<string, unknown>
): Promise<ProviderToken> {
  const refreshToken = credentials.refresh_token as string | undefined;
  const clientId = process.env.PINTEREST_CLIENT_ID;
  const clientSecret = process.env.PINTEREST_CLIENT_SECRET;
  if (!refreshToken || !clientId || !clientSecret) {
    throw new Error("Missing Pinterest refresh token or client config");
  }

  try {
    const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString(
      "base64"
    );
    const res = await httpRequest<{
      access_token: string;
      refresh_token?: string;
      expires_in?: number;
    }>("https://api.pinterest.com/v5/oauth/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: `Basic ${basicAuth}`,
      },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: refreshToken,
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

    console.info("[token-refresh] pinterest success", {
      orgId,
      sourceType,
      expires_at,
    });
    return { access_token, refresh_token, expires_at };
  } catch (error) {
    console.error("[token-refresh] pinterest failed", {
      orgId,
      sourceType,
      error: (error as Error).message,
    });
    await markDataSourceError(orgId, sourceType, (error as Error).message);
    throw error;
  }
}

export async function refreshRedditToken(
  orgId: string,
  sourceType: string,
  credentials: Record<string, unknown>
): Promise<ProviderToken> {
  const refreshToken = credentials.refresh_token as string | undefined;
  const clientId = process.env.REDDIT_CLIENT_ID;
  const clientSecret = process.env.REDDIT_CLIENT_SECRET;
  if (!refreshToken || !clientId || !clientSecret) {
    throw new Error("Missing Reddit refresh token or client config");
  }

  try {
    const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString(
      "base64"
    );
    const res = await httpRequest<{
      access_token: string;
      refresh_token?: string;
      expires_in?: number;
    }>("https://www.reddit.com/api/v1/access_token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: `Basic ${basicAuth}`,
      },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: refreshToken,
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

    console.info("[token-refresh] reddit success", {
      orgId,
      sourceType,
      expires_at,
    });
    return { access_token, refresh_token, expires_at };
  } catch (error) {
    console.error("[token-refresh] reddit failed", {
      orgId,
      sourceType,
      error: (error as Error).message,
    });
    await markDataSourceError(orgId, sourceType, (error as Error).message);
    throw error;
  }
}

export async function refreshBigCommerceToken(
  orgId: string,
  sourceType: string,
  credentials: Record<string, unknown>
): Promise<ProviderToken> {
  // BigCommerce uses permanent access tokens, no refresh needed
  const access_token = credentials.access_token as string | undefined;
  if (!access_token) {
    throw new Error("Missing BigCommerce access token");
  }

  console.info("[token-refresh] bigcommerce - tokens don't expire", {
    orgId,
    sourceType,
  });
  return { access_token };
}

export async function refreshSalesforceToken(
  orgId: string,
  sourceType: string,
  credentials: Record<string, unknown>
): Promise<ProviderToken> {
  const refreshToken = credentials.refresh_token as string | undefined;
  const clientId = process.env.SALESFORCE_CLIENT_ID;
  const clientSecret = process.env.SALESFORCE_CLIENT_SECRET;
  if (!refreshToken || !clientId || !clientSecret) {
    throw new Error("Missing Salesforce refresh token or client config");
  }

  try {
    const res = await httpRequest<{
      access_token: string;
      expires_in?: number;
    }>("https://login.salesforce.com/services/oauth2/token", {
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

    console.info("[token-refresh] salesforce success", {
      orgId,
      sourceType,
      expires_at,
    });
    return { access_token, refresh_token: refreshToken, expires_at };
  } catch (error) {
    console.error("[token-refresh] salesforce failed", {
      orgId,
      sourceType,
      error: (error as Error).message,
    });
    await markDataSourceError(orgId, sourceType, (error as Error).message);
    throw error;
  }
}

export async function refreshZohoToken(
  orgId: string,
  sourceType: string,
  credentials: Record<string, unknown>
): Promise<ProviderToken> {
  const refreshToken = credentials.refresh_token as string | undefined;
  const clientId = process.env.ZOHO_CLIENT_ID;
  const clientSecret = process.env.ZOHO_CLIENT_SECRET;
  if (!refreshToken || !clientId || !clientSecret) {
    throw new Error("Missing Zoho refresh token or client config");
  }

  try {
    const res = await httpRequest<{
      access_token: string;
      expires_in?: number;
    }>("https://accounts.zoho.com/oauth/v2/token", {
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

    console.info("[token-refresh] zoho success", {
      orgId,
      sourceType,
      expires_at,
    });
    return { access_token, refresh_token: refreshToken, expires_at };
  } catch (error) {
    console.error("[token-refresh] zoho failed", {
      orgId,
      sourceType,
      error: (error as Error).message,
    });
    await markDataSourceError(orgId, sourceType, (error as Error).message);
    throw error;
  }
}

export async function refreshPipedriveToken(
  orgId: string,
  sourceType: string,
  credentials: Record<string, unknown>
): Promise<ProviderToken> {
  const refreshToken = credentials.refresh_token as string | undefined;
  const clientId = process.env.PIPEDRIVE_CLIENT_ID;
  const clientSecret = process.env.PIPEDRIVE_CLIENT_SECRET;
  if (!refreshToken || !clientId || !clientSecret) {
    throw new Error("Missing Pipedrive refresh token or client config");
  }

  try {
    const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString(
      "base64"
    );
    const res = await httpRequest<{
      access_token: string;
      refresh_token?: string;
      expires_in?: number;
    }>("https://oauth.pipedrive.com/oauth/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: `Basic ${basicAuth}`,
      },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: refreshToken,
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

    console.info("[token-refresh] pipedrive success", {
      orgId,
      sourceType,
      expires_at,
    });
    return { access_token, refresh_token, expires_at };
  } catch (error) {
    console.error("[token-refresh] pipedrive failed", {
      orgId,
      sourceType,
      error: (error as Error).message,
    });
    await markDataSourceError(orgId, sourceType, (error as Error).message);
    throw error;
  }
}

export async function refreshActiveCampaignToken(
  orgId: string,
  sourceType: string,
  credentials: Record<string, unknown>
): Promise<ProviderToken> {
  const refreshToken = credentials.refresh_token as string | undefined;
  const clientId = process.env.ACTIVECAMPAIGN_CLIENT_ID;
  const clientSecret = process.env.ACTIVECAMPAIGN_CLIENT_SECRET;
  if (!refreshToken || !clientId || !clientSecret) {
    throw new Error("Missing ActiveCampaign refresh token or client config");
  }

  try {
    const res = await httpRequest<{
      access_token: string;
      refresh_token?: string;
      expires_in?: number;
    }>("https://www.activecampaign.com/oauth2/token", {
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

    console.info("[token-refresh] activecampaign success", {
      orgId,
      sourceType,
      expires_at,
    });
    return { access_token, refresh_token, expires_at };
  } catch (error) {
    console.error("[token-refresh] activecampaign failed", {
      orgId,
      sourceType,
      error: (error as Error).message,
    });
    await markDataSourceError(orgId, sourceType, (error as Error).message);
    throw error;
  }
}

export async function refreshConstantContactToken(
  orgId: string,
  sourceType: string,
  credentials: Record<string, unknown>
): Promise<ProviderToken> {
  const refreshToken = credentials.refresh_token as string | undefined;
  const clientId = process.env.CONSTANTCONTACT_CLIENT_ID;
  const clientSecret = process.env.CONSTANTCONTACT_CLIENT_SECRET;
  if (!refreshToken || !clientId || !clientSecret) {
    throw new Error("Missing Constant Contact refresh token or client config");
  }

  try {
    const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString(
      "base64"
    );
    const res = await httpRequest<{
      access_token: string;
      refresh_token?: string;
      expires_in?: number;
    }>("https://authz.constantcontact.com/oauth2/default/v1/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: `Basic ${basicAuth}`,
      },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: refreshToken,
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

    console.info("[token-refresh] constantcontact success", {
      orgId,
      sourceType,
      expires_at,
    });
    return { access_token, refresh_token, expires_at };
  } catch (error) {
    console.error("[token-refresh] constantcontact failed", {
      orgId,
      sourceType,
      error: (error as Error).message,
    });
    await markDataSourceError(orgId, sourceType, (error as Error).message);
    throw error;
  }
}

export async function refreshQuickBooksToken(
  orgId: string,
  sourceType: string,
  credentials: Record<string, unknown>
): Promise<ProviderToken> {
  const refreshToken = credentials.refresh_token as string | undefined;
  const clientId = process.env.QUICKBOOKS_CLIENT_ID;
  const clientSecret = process.env.QUICKBOOKS_CLIENT_SECRET;
  if (!refreshToken || !clientId || !clientSecret) {
    throw new Error("Missing QuickBooks refresh token or client config");
  }

  try {
    const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString(
      "base64"
    );
    const res = await httpRequest<{
      access_token: string;
      refresh_token?: string;
      expires_in?: number;
    }>("https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: `Basic ${basicAuth}`,
        Accept: "application/json",
      },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: refreshToken,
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

    console.info("[token-refresh] quickbooks success", {
      orgId,
      sourceType,
      expires_at,
    });
    return { access_token, refresh_token, expires_at };
  } catch (error) {
    console.error("[token-refresh] quickbooks failed", {
      orgId,
      sourceType,
      error: (error as Error).message,
    });
    await markDataSourceError(orgId, sourceType, (error as Error).message);
    throw error;
  }
}

export async function refreshXeroToken(
  orgId: string,
  sourceType: string,
  credentials: Record<string, unknown>
): Promise<ProviderToken> {
  const refreshToken = credentials.refresh_token as string | undefined;
  const clientId = process.env.XERO_CLIENT_ID;
  const clientSecret = process.env.XERO_CLIENT_SECRET;
  if (!refreshToken || !clientId || !clientSecret) {
    throw new Error("Missing Xero refresh token or client config");
  }

  try {
    const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString(
      "base64"
    );
    const res = await httpRequest<{
      access_token: string;
      refresh_token?: string;
      expires_in?: number;
    }>("https://identity.xero.com/connect/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: `Basic ${basicAuth}`,
      },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: refreshToken,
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

    console.info("[token-refresh] xero success", {
      orgId,
      sourceType,
      expires_at,
    });
    return { access_token, refresh_token, expires_at };
  } catch (error) {
    console.error("[token-refresh] xero failed", {
      orgId,
      sourceType,
      error: (error as Error).message,
    });
    await markDataSourceError(orgId, sourceType, (error as Error).message);
    throw error;
  }
}

export async function refreshStripeToken(
  orgId: string,
  sourceType: string,
  credentials: Record<string, unknown>
): Promise<ProviderToken> {
  // Stripe Connect access tokens don't expire for connected accounts
  // They last until the user disconnects the app
  const access_token = credentials.access_token as string | undefined;
  if (!access_token) {
    throw new Error("Missing Stripe access token");
  }

  console.info(
    "[token-refresh] stripe - connected account tokens don't expire",
    { orgId, sourceType }
  );
  return { access_token };
}

export async function refreshPayPalToken(
  orgId: string,
  sourceType: string,
  credentials: Record<string, unknown>
): Promise<ProviderToken> {
  const refreshToken = credentials.refresh_token as string | undefined;
  const clientId = process.env.PAYPAL_CLIENT_ID;
  const clientSecret = process.env.PAYPAL_CLIENT_SECRET;
  if (!refreshToken || !clientId || !clientSecret) {
    throw new Error("Missing PayPal refresh token or client config");
  }

  try {
    const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString(
      "base64"
    );
    const tokenUrl =
      process.env.PAYPAL_SANDBOX === "true"
        ? "https://api-m.sandbox.paypal.com/v1/oauth2/token"
        : "https://api-m.paypal.com/v1/oauth2/token";

    const res = await httpRequest<{
      access_token: string;
      refresh_token?: string;
      expires_in?: number;
    }>(tokenUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: `Basic ${basicAuth}`,
      },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: refreshToken,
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

    console.info("[token-refresh] paypal success", {
      orgId,
      sourceType,
      expires_at,
    });
    return { access_token, refresh_token, expires_at };
  } catch (error) {
    console.error("[token-refresh] paypal failed", {
      orgId,
      sourceType,
      error: (error as Error).message,
    });
    await markDataSourceError(orgId, sourceType, (error as Error).message);
    throw error;
  }
}
