/**
 * Providers API
 *
 * Returns all available data source providers with their connection status
 * for the authenticated organization.
 *
 * GET /api/integrations/providers
 * - Returns grouped providers with connection status
 * - Optional ?category=advertising filter
 *
 * @module pages/api/integrations/providers
 */

import { NextApiRequest, NextApiResponse } from "next";
import { authenticateApiRequest } from "../../../lib/server/auth";
import { withPgClient } from "../../../lib/server/db";
import {
  PROVIDER_REGISTRY,
  CATEGORY_INFO,
  getSortedCategories,
  type ProviderCategory,
  type ProviderInfo,
} from "../../../lib/provider-registry";

interface ConnectedSource {
  source_type: string;
  status: string;
  last_synced_at: string | null;
  error_message?: string | null;
}

interface ProviderWithStatus extends ProviderInfo {
  isConnected: boolean;
  status: "active" | "error" | "pending" | "disconnected";
  lastSyncAt: string | null;
  errorMessage?: string | null;
}

interface CategoryGroup {
  category: ProviderCategory;
  label: string;
  providers: ProviderWithStatus[];
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const auth = await authenticateApiRequest(req, [
      "VIEWER",
      "ANALYST",
      "ADMIN",
      "OWNER",
    ]);
    const { orgId } = auth;

    // Optional category filter
    const categoryFilter = req.query.category as ProviderCategory | undefined;

    // Fetch connected data sources for this org
    let connectedSources: ConnectedSource[] = [];
    try {
      connectedSources = await withPgClient(async client => {
        const result = await client.query<ConnectedSource>(
          `SELECT source_type, status, last_synced_at,
                  metadata_json->>'error_message' as error_message
           FROM data_sources
           WHERE org_id = $1`,
          [orgId]
        );
        return result.rows;
      });
    } catch (dbError) {
      console.warn(
        "Providers API warning: failed to load connected sources, returning defaults.",
        dbError
      );
    }

    // Create a lookup map for quick access
    const connectionMap = new Map<string, ConnectedSource>();
    for (const source of connectedSources) {
      connectionMap.set(source.source_type, source);
    }

    // Merge provider registry with connection status
    const providersWithStatus: ProviderWithStatus[] = PROVIDER_REGISTRY.filter(
      provider => !categoryFilter || provider.category === categoryFilter
    ).map(provider => {
      const connection = connectionMap.get(provider.dataSourceType);
      return {
        ...provider,
        isConnected: !!connection && connection.status === "active",
        status:
          (connection?.status as ProviderWithStatus["status"]) ||
          "disconnected",
        lastSyncAt: connection?.last_synced_at || null,
        errorMessage: connection?.error_message || null,
      };
    });

    // Group by category
    const sortedCategories = getSortedCategories();
    const groupedProviders: CategoryGroup[] = sortedCategories
      .filter(category => !categoryFilter || category === categoryFilter)
      .map(category => ({
        category,
        label: CATEGORY_INFO[category].label,
        providers: providersWithStatus.filter(p => p.category === category),
      }))
      .filter(group => group.providers.length > 0);

    // Calculate summary stats
    const totalProviders = providersWithStatus.length;
    const connectedCount = providersWithStatus.filter(
      p => p.isConnected
    ).length;
    const errorCount = providersWithStatus.filter(
      p => p.status === "error"
    ).length;

    return res.status(200).json({
      providers: providersWithStatus,
      grouped: groupedProviders,
      summary: {
        total: totalProviders,
        connected: connectedCount,
        errors: errorCount,
      },
    });
  } catch (error) {
    console.error("Providers API Error:", error);

    if ((error as Error).message?.includes("Unauthorized")) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    return res.status(500).json({ error: "Internal server error" });
  }
}
