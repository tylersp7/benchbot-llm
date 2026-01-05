import { NextApiRequest, NextApiResponse } from "next";
import { withPgClient } from "@/lib/server/db";
import { createLogger } from "@/lib/logger";

const logger = createLogger("integrations-callback");

const handler = async (req: NextApiRequest, res: NextApiResponse) => {
  const { query } = req;
  const provider = query.provider as string;

  if (!provider) {
    logger.warn("OAuth callback: Missing provider in query", {
      context: { query },
    });
    return res.redirect("/dashboard?error=integration_failed");
  }

  try {
    // In a real OAuth flow, you would exchange the authorization code for an access token.
    // For this mock, we'll directly mark the connection as active.

    // You'd also likely need to retrieve the orgId and userId from a session or state parameter
    // For simplicity, we'll assume the last modified connection for this provider (which is not robust).
    // A robust implementation would involve storing state during the initial /connect redirect.

    await withPgClient(async client => {
      // Find the provider's ID
      const { rows: providerRows } = await client.query(
        `SELECT id FROM public.providers WHERE key = $1`,
        [provider]
      );
      if (providerRows.length === 0) {
        throw new Error(`Provider with key ${provider} not found`);
      }
      const dbProviderId = providerRows[0].id;

      // For demo purposes, we're just setting a mock org_id
      // In a real app, you'd get the org_id from the OAuth state parameter
      const mockOrgId = "org_placeholder"; // Replace with dynamic orgId retrieval

      await client.query(
        `UPDATE public.org_provider_connections
         SET status = $1, auth_payload = $2, last_sync_at = NOW(), updated_at = NOW()
         WHERE provider_id = $3 AND org_id = $4 -- More robust: AND org_id = retrievedOrgId
         RETURNING id`,
        [
          "active",
          { accessToken: "mock-oauth-token-from-callback" }, // In reality, the actual token
          dbProviderId,
          mockOrgId, // Use the mockOrgId for now
        ]
      );
    });

    logger.info(`OAuth callback successful for provider: ${provider}`, {
      context: { provider },
    });
    // Redirect to the dashboard or a success page
    return res.redirect("/dashboard?integration_status=success");
  } catch (error) {
    logger.error(
      "Error in OAuth callback:",
      error instanceof Error ? error : undefined,
      { context: { provider, query } }
    );
    return res.redirect(
      `/dashboard?integration_status=error&message=${encodeURIComponent(error instanceof Error ? error.message : "unknown error")}`
    );
  }
};

export default handler;
