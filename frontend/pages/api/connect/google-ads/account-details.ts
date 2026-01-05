import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";
import { getDataSourceCredentials } from "@/lib/server/onboarding-config";
import {
  getMultipleCustomerDetails,
  formatCustomerId,
} from "@/lib/server/google-ads-accounts";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const auth = await requireAuthOrg(req);
  const { accountIds } = req.body;

  if (!accountIds || !Array.isArray(accountIds)) {
    return res.status(400).json({ error: "Missing or invalid accountIds" });
  }

  try {
    // Get the pending credentials to get the access token
    const existing = await getDataSourceCredentials(auth.orgId, "google_ads");

    if (!existing?.credentials?.access_token) {
      // If no credentials, just return the IDs formatted
      return res.json({
        accounts: accountIds.map(id => ({
          id,
          displayName: `Account ${formatCustomerId(id)}`,
        })),
      });
    }

    const developerToken = process.env.GOOGLE_ADS_DEVELOPER_TOKEN;
    if (!developerToken) {
      // Fallback to just IDs
      return res.json({
        accounts: accountIds.map(id => ({
          id,
          displayName: `Account ${formatCustomerId(id)}`,
        })),
      });
    }

    // Fetch details for each account
    const details = await getMultipleCustomerDetails(
      existing.credentials.access_token as string,
      developerToken,
      accountIds
    );

    return res.json({
      accounts: details.map(d => ({
        id: d.id,
        displayName: d.descriptiveName || `Account ${formatCustomerId(d.id)}`,
        isManager: d.manager,
      })),
    });
  } catch (error) {
    console.error("[connect/google-ads/account-details] failed:", error);
    // Fallback to just returning the IDs
    return res.json({
      accounts: accountIds.map((id: string) => ({
        id,
        displayName: `Account ${formatCustomerId(id)}`,
      })),
    });
  }
}
