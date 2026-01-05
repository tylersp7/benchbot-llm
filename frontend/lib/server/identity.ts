// TEMP FIX: Disabled server-only causing Vercel runtime errors
// import 'server-only';
import type { PoolClient } from "pg";

export const ensureOrgRecord = async (
  client: PoolClient,
  orgId: string,
  orgName?: string | null,
  slug?: string | null
): Promise<void> => {
  await client.query(
    `INSERT INTO orgs (org_id, name, slug)
     VALUES ($1, $2, $3)
     ON CONFLICT (org_id)
     DO UPDATE SET
       name = COALESCE(EXCLUDED.name, orgs.name),
       slug = COALESCE(EXCLUDED.slug, orgs.slug)`,
    [orgId, orgName ?? null, slug ?? null]
  );
};

export const ensureUserProfile = async (
  client: PoolClient,
  userId: string,
  name?: string | null,
  email?: string | null
): Promise<void> => {
  await client.query(
    `INSERT INTO user_profiles (user_id, name, email)
     VALUES ($1, $2, $3)
     ON CONFLICT (user_id)
     DO UPDATE SET
       name = COALESCE(EXCLUDED.name, user_profiles.name),
       email = COALESCE(EXCLUDED.email, user_profiles.email)`,
    [userId, name ?? null, email ?? null]
  );
};

export const ensureOrgAndUser = async (
  client: PoolClient,
  orgId: string,
  userId: string,
  options?: {
    orgName?: string | null;
    orgSlug?: string | null;
    userName?: string | null;
    userEmail?: string | null;
  }
): Promise<void> => {
  await ensureOrgRecord(client, orgId, options?.orgName, options?.orgSlug);
  await ensureUserProfile(
    client,
    userId,
    options?.userName,
    options?.userEmail
  );
};
