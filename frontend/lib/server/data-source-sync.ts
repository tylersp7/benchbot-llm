import { withPgClient } from "@/lib/server/db";
import {
  fetchGoogleAdsData,
  fetchGA4Data,
  fetchMetaAdsData,
  fetchLinkedInAdsData,
  fetchTikTokAdsData,
} from "./provider-fetchers";
import { saveFactsDaily, type UnifiedFact } from "./etl";
import { markDataSourceError, setDataSourceCredentials } from "./onboarding-config";
import { refreshGoogleToken } from "./token-refresh";

type SyncResult = { source: string; inserted: number; error?: string };

const SOURCE_FETCHERS: Record<
  string,
  (orgId: string, credentials: Record<string, unknown>) => Promise<UnifiedFact[]>
> = {
  google_ads: fetchGoogleAdsData,
  ga4: fetchGA4Data,
  meta_ads: fetchMetaAdsData,
  linkedin_ads: fetchLinkedInAdsData,
  tiktok_ads: fetchTikTokAdsData,
};

export async function syncDataSources(orgId: string): Promise<SyncResult[]> {
  const sources = await loadCredentials(orgId);
  const results: SyncResult[] = [];

  for (const { source_type, metadata_json } of sources) {
    const fetcher = SOURCE_FETCHERS[source_type];
    if (!fetcher) continue;

    try {
      let creds = metadata_json?.credentials ?? {};
      if (source_type === "google_ads" || source_type === "ga4") {
        const expiresAt = creds?.expires_at as string | undefined;
        if (expiresAt && new Date(expiresAt).getTime() < Date.now()) {
          creds = await refreshGoogleToken(orgId, source_type, creds);
        }
      }

      const facts = await fetcher(orgId, creds);
      const inserted = await saveFactsDaily(facts);
      await setDataSourceCredentials(orgId, source_type, { ...(metadata_json ?? {}), credentials: creds }, "connected");
      results.push({ source: source_type, inserted });
    } catch (error) {
      const msg = (error as Error).message;
      await markDataSourceError(orgId, source_type, msg);
      results.push({ source: source_type, inserted: 0, error: msg });
    }
  }

  return results;
}

async function loadCredentials(orgId: string) {
  return withPgClient(async client => {
    const res = await client.query<{ source_type: string; metadata_json: Record<string, unknown> }>(
      `SELECT source_type, metadata_json FROM data_sources WHERE org_id = $1 AND status IN ('connected','pending')`,
      [orgId]
    );
    return res.rows;
  });
}
