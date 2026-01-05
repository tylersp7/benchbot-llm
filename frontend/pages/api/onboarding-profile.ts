import { NextApiRequest, NextApiResponse } from "next";
import { getAuth } from "@clerk/nextjs/server";
import { withPgClient } from "@/lib/server/db";
import { isObject } from "@/lib/type-guards";

// Define the shape of the expected request body
interface OnboardingProfileRequestBody {
  experienceLevel: string;
  goals: string[];
  industry?: string;
  geography?: string;
}

// Type guard to validate the request body - more lenient for onboarding
const isValidOnboardingProfile = (
  body: unknown
): body is OnboardingProfileRequestBody => {
  return (
    isObject(body) &&
    typeof body.experienceLevel === "string" &&
    Array.isArray(body.goals)
  );
};

const handler = async (req: NextApiRequest, res: NextApiResponse) => {
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  try {
    // Use getAuth directly to handle users who may not have an org yet
    const { userId, orgId } = getAuth(req);

    if (!userId) {
      return res
        .status(401)
        .json({ ok: false, error: "Authentication required - please sign in" });
    }

    if (!orgId) {
      return res.status(403).json({
        ok: false,
        error:
          "Organization required - please create or select an organization first",
        code: "NO_ORGANIZATION",
      });
    }

    const { body } = req;
    if (!isValidOnboardingProfile(body)) {
      return res.status(400).json({ ok: false, error: "Invalid request body" });
    }

    // Determine plan_tier based on experience level
    const planTier = body.experienceLevel === "advanced" ? "pro" : "essentials";

    // Persist the data to the database
    const result = await withPgClient(async client => {
      const { rows } = await client.query(
        `UPDATE public.orgs
         SET
           onboarding_answers = $1,
           plan_tier = $2
         WHERE id = $3
         RETURNING id`,
        [JSON.stringify(body), planTier, orgId]
      );
      return rows[0];
    });

    if (!result) {
      return res
        .status(404)
        .json({ ok: false, error: "Organization not found" });
    }

    res
      .status(200)
      .json({ ok: true, message: "Onboarding profile saved successfully" });
  } catch (error) {
    console.error("Error saving onboarding profile:", error);
    const message =
      error instanceof Error ? error.message : "Internal server error";
    res.status(500).json({ ok: false, error: message });
  }
};

export default handler;
