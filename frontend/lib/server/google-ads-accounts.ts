/**
 * Google Ads Account Listing
 * Fetches accessible Google Ads customer accounts for account selection
 */

const GOOGLE_ADS_API_VERSION = "v18";
const GOOGLE_ADS_API_BASE = `https://googleads.googleapis.com/${GOOGLE_ADS_API_VERSION}`;

export interface GoogleAdsCustomer {
  resourceName: string;
  id: string;
  descriptiveName: string;
  currencyCode?: string;
  timeZone?: string;
  manager?: boolean;
}

/**
 * List all accessible Google Ads customer accounts for the authenticated user
 */
export async function listAccessibleCustomers(
  accessToken: string,
  developerToken: string
): Promise<string[]> {
  const url = `${GOOGLE_ADS_API_BASE}/customers:listAccessibleCustomers`;

  const response = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "developer-token": developerToken,
      "Content-Type": "application/json",
    },
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error("[google-ads] listAccessibleCustomers failed:", errorText);
    throw new Error(`Failed to list accessible customers: ${response.status}`);
  }

  const data = (await response.json()) as { resourceNames?: string[] };
  // resourceNames are in format "customers/1234567890"
  return (data.resourceNames || []).map(rn => rn.replace("customers/", ""));
}

/**
 * Get details for a specific Google Ads customer account
 */
export async function getCustomerDetails(
  accessToken: string,
  developerToken: string,
  customerId: string
): Promise<GoogleAdsCustomer | null> {
  // Remove dashes from customer ID if present
  const cleanId = customerId.replace(/-/g, "");

  const url = `${GOOGLE_ADS_API_BASE}/customers/${cleanId}`;

  const response = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "developer-token": developerToken,
      "Content-Type": "application/json",
    },
  });

  if (!response.ok) {
    // Customer might not be accessible directly (e.g., manager account)
    console.warn(
      `[google-ads] getCustomerDetails failed for ${cleanId}:`,
      response.status
    );
    return null;
  }

  const data = (await response.json()) as {
    resourceName?: string;
    id?: string;
    descriptiveName?: string;
    currencyCode?: string;
    timeZone?: string;
    manager?: boolean;
  };

  return {
    resourceName: data.resourceName || `customers/${cleanId}`,
    id: data.id || cleanId,
    descriptiveName: data.descriptiveName || `Account ${cleanId}`,
    currencyCode: data.currencyCode,
    timeZone: data.timeZone,
    manager: data.manager,
  };
}

/**
 * Get details for multiple Google Ads customer accounts
 */
export async function getMultipleCustomerDetails(
  accessToken: string,
  developerToken: string,
  customerIds: string[]
): Promise<GoogleAdsCustomer[]> {
  const results: GoogleAdsCustomer[] = [];

  for (const customerId of customerIds) {
    try {
      const details = await getCustomerDetails(
        accessToken,
        developerToken,
        customerId
      );
      if (details) {
        results.push(details);
      } else {
        // If we can't get details, still include it with basic info
        results.push({
          resourceName: `customers/${customerId}`,
          id: customerId,
          descriptiveName: `Account ${formatCustomerId(customerId)}`,
        });
      }
    } catch {
      // Include account even if we can't get details
      results.push({
        resourceName: `customers/${customerId}`,
        id: customerId,
        descriptiveName: `Account ${formatCustomerId(customerId)}`,
      });
    }
  }

  return results;
}

/**
 * Format customer ID with dashes (123-456-7890)
 */
export function formatCustomerId(id: string): string {
  const clean = id.replace(/-/g, "");
  if (clean.length === 10) {
    return `${clean.slice(0, 3)}-${clean.slice(3, 6)}-${clean.slice(6)}`;
  }
  return id;
}
