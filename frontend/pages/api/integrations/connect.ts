import { NextApiRequest, NextApiResponse } from "next";
import { authenticateApiRequest } from "@/lib/server/auth";
import { withPgClient } from "@/lib/server/db";
import { createLogger } from "@/lib/logger";
import { canAddDataSource, getUpgradeCTA } from "@/lib/server/tier-limits";

const logger = createLogger("integrations-connect");

interface ConnectRequestBody {
  providerId: string;
  connectionType: "oauth" | "api_key";
  apiKey?: string; // Only for api_key type connections
}

const handler = async (req: NextApiRequest, res: NextApiResponse) => {
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  try {
    const { orgId } = await authenticateApiRequest(req);

    const { providerId, connectionType, apiKey } =
      req.body as ConnectRequestBody;

    if (!providerId || !connectionType) {
      return res
        .status(400)
        .json({ ok: false, error: "Missing providerId or connectionType" });
    }

    // Check tier limits before allowing connection
    const { allowed, reason } = await canAddDataSource(orgId);
    if (!allowed) {
      const cta = getUpgradeCTA("data_sources");
      return res.status(403).json({
        ok: false,
        error: reason,
        upgrade: {
          title: cta.title,
          description: cta.description,
          targetTier: cta.targetTier,
        },
      });
    }

    logger.info(
      `Attempting to connect to provider: ${providerId} (${connectionType}) for org: ${orgId}`
    );

    // In a real application, you'd fetch provider details from the 'providers' table
    // to get OAuth client IDs, secrets, redirect URIs, etc.

    if (connectionType === "oauth") {
      // Simulate initiating an OAuth flow
      // In a real scenario, you'd construct a URL like:
      // const oauthUrl = `https://accounts.google.com/o/oauth2/v2/auth?client_id=...&redirect_uri=...&scope=...`;
      // res.redirect(oauthUrl);

      // For now, we'll just mock a successful connection and save to DB
      await withPgClient(async client => {
        // Fetch provider_id from providers table using providerId (string code)
        const { rows: providerRows } = await client.query(
          `SELECT id FROM public.providers WHERE key = $1`,
          [providerId]
        );
        if (providerRows.length === 0) {
          throw new Error(`Provider with key ${providerId} not found`);
        }
        const dbProviderId = providerRows[0].id;

        await client.query(
          `INSERT INTO public.org_provider_connections (org_id, provider_id, status, auth_payload, last_sync_at)
           VALUES ($1, $2, $3, $4, NOW())
           ON CONFLICT (org_id, provider_id) DO UPDATE SET
             status = EXCLUDED.status,
             auth_payload = EXCLUDED.auth_payload,
             last_sync_at = NOW()
           RETURNING id`,
          [
            orgId,
            dbProviderId,
            "active",
            {
              accessToken: "mock-oauth-token",
              refreshToken: "mock-refresh-token",
            },
          ]
        );
      });

      res.status(200).json({
        ok: true,
        message: `OAuth flow initiated for ${providerId}. Please complete the authorization in your browser.`,
      });
    } else if (connectionType === "api_key") {
      if (!apiKey) {
        return res.status(400).json({
          ok: false,
          error: "apiKey is required for api_key connectionType",
        });
      }

      // Simulate saving API key to DB
      await withPgClient(async client => {
        // Fetch provider_id from providers table using providerId (string code)
        const { rows: providerRows } = await client.query(
          `SELECT id FROM public.providers WHERE key = $1`,
          [providerId]
        );
        if (providerRows.length === 0) {
          throw new Error(`Provider with key ${providerId} not found`);
        }
        const dbProviderId = providerRows[0].id;

        await client.query(
          `INSERT INTO public.org_provider_connections (org_id, provider_id, status, auth_payload, last_sync_at)
           VALUES ($1, $2, $3, $4, NOW())
           ON CONFLICT (org_id, provider_id) DO UPDATE SET
             status = EXCLUDED.status,
             auth_payload = EXCLUDED.auth_payload,
             last_sync_at = NOW()
           RETURNING id`,
          [orgId, dbProviderId, "active", { apiKey: "encrypted-" + apiKey }]
        );
      });

      res.status(200).json({
        ok: true,
        message: `${providerId} connected successfully with API key.`,
      });
    } else {
      return res
        .status(400)
        .json({ ok: false, error: "Invalid connectionType" });
    }
  } catch (error) {
    logger.error(
      "Error connecting to integration:",
      error instanceof Error ? error : undefined,
      { context: req.body }
    );
    const message =
      error instanceof Error ? error.message : "An unexpected error occurred";
    res.status(500).json({ ok: false, error: message });
  }
};

export default handler;
