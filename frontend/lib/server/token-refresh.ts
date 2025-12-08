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

    return { access_token, refresh_token: refreshToken, expires_at };
  } catch (error) {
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
  throw new Error("Meta token refresh not implemented");
}

export async function refreshLinkedInToken(
  orgId: string,
  sourceType: string,
  credentials: Record<string, unknown>
): Promise<ProviderToken> {
  throw new Error("LinkedIn token refresh not implemented");
}

export async function refreshTikTokToken(
  orgId: string,
  sourceType: string,
  credentials: Record<string, unknown>
): Promise<ProviderToken> {
  throw new Error("TikTok token refresh not implemented");
}
