import { NextApiRequest, NextApiResponse } from "next";
import { Webhook } from "svix";
import { buffer } from "micro";
import { withPgClient } from "../../../lib/server/db";

export const config = {
  api: {
    bodyParser: false,
  },
};

// Helper to map Clerk roles to internal roles
// Logic mirrored from frontend/lib/server/auth.ts
function mapClerkRoleToAppRole(clerkRole: string): string {
  if (clerkRole === "admin" || clerkRole === "org:admin") return "OWNER";
  if (clerkRole === "basic_member" || clerkRole === "org:member")
    return "ANALYST";
  return "VIEWER"; // Default
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const WEBHOOK_SECRET = process.env.CLERK_WEBHOOK_SECRET;

  if (!WEBHOOK_SECRET) {
    console.error("Missing CLERK_WEBHOOK_SECRET");
    return res.status(500).json({ error: "Server configuration error" });
  }

  // Get the headers
  const svix_id = req.headers["svix-id"] as string;
  const svix_timestamp = req.headers["svix-timestamp"] as string;
  const svix_signature = req.headers["svix-signature"] as string;

  // If there are no headers, error out
  if (!svix_id || !svix_timestamp || !svix_signature) {
    return res.status(400).json({ error: "Error occured -- no svix headers" });
  }

  // Get the body
  const body = (await buffer(req)).toString();

  // Create a new Svix instance with your secret.
  const wh = new Webhook(WEBHOOK_SECRET);

  let evt: any;

  // Verify the payload with the headers
  try {
    evt = wh.verify(body, {
      "svix-id": svix_id,
      "svix-timestamp": svix_timestamp,
      "svix-signature": svix_signature,
    });
  } catch (err) {
    console.error("Error verifying webhook:", err);
    return res.status(400).json({ error: "Error occured" });
  }

  const eventType = evt.type;
  console.log(`Received webhook event: ${eventType}`);

  try {
    await withPgClient(async client => {
      // Handle Organization Events
      if (eventType === "organization.created") {
        const { id, name, slug } = evt.data;
        await client.query(
          `INSERT INTO orgs (org_id, name, slug) VALUES ($1, $2, $3)
           ON CONFLICT (org_id) DO UPDATE SET name = $2, slug = $3`,
          [id, name, slug]
        );
        console.log(`Synced org: ${id}`);
      } else if (eventType === "organization.updated") {
        const { id, name, slug } = evt.data;
        await client.query(
          `UPDATE orgs SET name = $2, slug = $3 WHERE org_id = $1`,
          [id, name, slug]
        );
        console.log(`Updated org: ${id}`);
      } else if (eventType === "organization.deleted") {
        const { id } = evt.data;
        if (id) {
          console.log(`Processing anonymization for orgId: ${id}`);
          await client.query("SELECT anonymize_organization($1)", [id]);
          console.log(`Anonymized org: ${id}`);
        }
      }

      // Handle User Events
      else if (eventType === "user.created" || eventType === "user.updated") {
        const { id, first_name, last_name, email_addresses } = evt.data;
        const email =
          email_addresses && email_addresses.length > 0
            ? email_addresses[0].email_address
            : null;
        const name = [first_name, last_name].filter(Boolean).join(" ");

        await client.query(
          `INSERT INTO user_profiles (user_id, email, name) VALUES ($1, $2, $3)
           ON CONFLICT (user_id) DO UPDATE SET email = $2, name = $3`,
          [id, email, name]
        );
        console.log(`Synced user: ${id}`);
      } else if (eventType === "user.deleted") {
        const { id } = evt.data;
        if (id) {
          // We might want to keep the record but anonymize it, or just delete it.
          // Given the schema is just a mirror, deleting it is cleaner.
          await client.query("DELETE FROM user_profiles WHERE user_id = $1", [
            id,
          ]);
          console.log(`Deleted user profile: ${id}`);
        }
      }

      // Handle Membership Events
      else if (
        eventType === "organizationMembership.created" ||
        eventType === "organizationMembership.updated"
      ) {
        const { organization_id, public_user_data, role } = evt.data;
        const userId = public_user_data?.user_id;
        const appRole = mapClerkRoleToAppRole(role);

        if (organization_id && userId) {
          await client.query(
            `INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, $3)
             ON CONFLICT (org_id, user_id) DO UPDATE SET role = $3`,
            [organization_id, userId, appRole]
          );
          console.log(
            `Synced membership: ${userId} in ${organization_id} as ${appRole}`
          );
        }
      } else if (eventType === "organizationMembership.deleted") {
        const { organization_id, public_user_data } = evt.data;
        const userId = public_user_data?.user_id;

        if (organization_id && userId) {
          await client.query(
            `DELETE FROM memberships WHERE org_id = $1 AND user_id = $2`,
            [organization_id, userId]
          );
          console.log(`Removed membership: ${userId} from ${organization_id}`);
        }
      }
    });

    return res.status(200).json({ message: "Webhook processed" });
  } catch (err) {
    console.error(`Error processing webhook ${eventType}:`, err);
    return res.status(500).json({ error: "Error processing webhook" });
  }
}
