import type { NextApiRequest, NextApiResponse } from "next";
import { getPool } from "@/lib/server/db";
import { fetchGTrends } from "@/lib/external/gtrends";
import { fetchFred } from "@/lib/external/fred";
import { saveExternalSignals } from "@/lib/external/signals-db";
import type { TermSetDescriptor } from "@/lib/external/signals-db";

interface ApiResponse {
  success: boolean;
  data?: {
    orgsProcessed: number;
    signalsSaved: number;
    errors: number;
  };
  error?: string;
}

const getLastSunday = (): string => {
  const today = new Date();
  const day = today.getUTCDay();
  const diff = (day + 7 - 0) % 7; // 0 = Sunday
  const sunday = new Date(today);
  sunday.setUTCDate(today.getUTCDate() - diff);
  return sunday.toISOString().slice(0, 10);
};

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<ApiResponse>
) {
  const authHeader = req.headers.authorization;
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).json({ success: false, error: "Unauthorized" });
  }

  if (req.method !== "POST" && req.method !== "GET") {
    return res
      .status(405)
      .json({ success: false, error: "Method not allowed" });
  }

  const pool = getPool();
  const weekEnd = (req.query.weekEnd as string) || getLastSunday();

  try {
    const { rows: orgs } = await pool.query<{ org_id: string }>(
      "SELECT org_id FROM orgs ORDER BY created_at DESC LIMIT 20"
    );

    let orgsProcessed = 0;
    let errors = 0;
    let signalsSaved = 0;

    for (const org of orgs) {
      try {
        const { rows: termSets } = await pool.query<{
          terms: string[];
          geo: string | null;
        }>(
          `SELECT terms, geo
           FROM ext_term_sets
           WHERE org_id = $1 AND kind = 'category'
           ORDER BY updated_at DESC
           LIMIT 1`,
          [org.org_id]
        );

        const categoryTerms = termSets[0]?.terms ?? [
          "marketing",
          "advertising",
        ];
        const geo = termSets[0]?.geo ?? "US";

        // Google Trends signals (mock-friendly)
        const gtrendSignals = await fetchGTrends({
          categoryTerms,
          brandTerms: [],
          weekEnd,
          geo,
        });

        // FRED macro signals (mock-friendly)
        const fredSignals = await fetchFred({ weekEnd });

        const termSetDescriptor: TermSetDescriptor = {
          kind: "category",
          terms: categoryTerms,
          geo,
        };

        if (gtrendSignals.length) {
          await saveExternalSignals({
            orgId: org.org_id,
            source: "gtrends",
            weekEnd,
            termSet: termSetDescriptor,
            signals: gtrendSignals.map(s => ({
              metric: s.metric,
              label: s.label,
              value: s.value,
              changeWk: s.changeWk ?? null,
              changeYr: s.changeYr ?? null,
              reliability: s.reliability ?? null,
              raw: s.raw ?? {},
            })),
            series: [],
            rawSample: {},
            params: { geo },
          });
          signalsSaved += gtrendSignals.length;
        }

        if (fredSignals.length) {
          await saveExternalSignals({
            orgId: org.org_id,
            source: "fred",
            weekEnd,
            termSet: null,
            signals: fredSignals.map(s => ({
              metric: s.metric,
              label: s.label,
              value: s.value,
              changeWk: s.changeWk ?? null,
              changeYr: s.changeYr ?? null,
              reliability: s.reliability ?? null,
              raw: s.raw ?? {},
            })),
            series: [],
            rawSample: {},
            params: {},
          });
          signalsSaved += fredSignals.length;
        }

        orgsProcessed++;
      } catch (orgError) {
        errors++;
        console.error(
          "[public-data] Error processing org",
          org.org_id,
          orgError
        );
      }
    }

    return res.status(200).json({
      success: true,
      data: { orgsProcessed, signalsSaved, errors },
    });
  } catch (error) {
    console.error("[public-data] Fatal error", error);
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }
}
