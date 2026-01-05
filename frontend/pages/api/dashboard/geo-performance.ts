import { NextApiRequest, NextApiResponse } from "next";
import { authenticateApiRequest } from "@/lib/server/auth";
import { withPgClient } from "@/lib/server/db";
import { createLogger } from "@/lib/logger";

interface RegionData {
  code: string;
  name: string;
  leads: number;
  spend: number;
  costPerLead: number;
  roas: number;
  conversions: number;
  revenue: number;
}

// US State codes and names
const US_STATES: Record<string, string> = {
  AL: "Alabama",
  AK: "Alaska",
  AZ: "Arizona",
  AR: "Arkansas",
  CA: "California",
  CO: "Colorado",
  CT: "Connecticut",
  DE: "Delaware",
  FL: "Florida",
  GA: "Georgia",
  HI: "Hawaii",
  ID: "Idaho",
  IL: "Illinois",
  IN: "Indiana",
  IA: "Iowa",
  KS: "Kansas",
  KY: "Kentucky",
  LA: "Louisiana",
  ME: "Maine",
  MD: "Maryland",
  MA: "Massachusetts",
  MI: "Michigan",
  MN: "Minnesota",
  MS: "Mississippi",
  MO: "Missouri",
  MT: "Montana",
  NE: "Nebraska",
  NV: "Nevada",
  NH: "New Hampshire",
  NJ: "New Jersey",
  NM: "New Mexico",
  NY: "New York",
  NC: "North Carolina",
  ND: "North Dakota",
  OH: "Ohio",
  OK: "Oklahoma",
  OR: "Oregon",
  PA: "Pennsylvania",
  RI: "Rhode Island",
  SC: "South Carolina",
  SD: "South Dakota",
  TN: "Tennessee",
  TX: "Texas",
  UT: "Utah",
  VT: "Vermont",
  VA: "Virginia",
  WA: "Washington",
  WV: "West Virginia",
  WI: "Wisconsin",
  WY: "Wyoming",
  DC: "District of Columbia",
};

/**
 * GET /api/dashboard/geo-performance
 * Returns geographic performance data by region
 */
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "GET") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  const logger = createLogger();
  logger.setContext("route", "api/dashboard/geo-performance");

  try {
    const { orgId } = await authenticateApiRequest(req);

    // Query parameters
    const days = parseInt(req.query.days as string) || 30;
    const _metric = (req.query.metric as string) || "leads";

    // Try to get geo data from normalized_metrics_unified if region column exists
    // For now, generate sample data based on actual metrics
    const result = await withPgClient(async client => {
      // Check if we have geo data
      const geoCheck = await client.query(
        `SELECT column_name FROM information_schema.columns
         WHERE table_name = 'normalized_metrics_unified'
         AND column_name IN ('region', 'state', 'geo')
         LIMIT 1`
      );

      if (geoCheck.rows.length > 0) {
        // We have geo column, query real data
        const geoColumn = geoCheck.rows[0].column_name;
        const geoData = await client.query<{
          region: string;
          leads: string;
          spend: string;
          conversions: string;
          revenue: string;
        }>(
          `SELECT
             ${geoColumn} as region,
             COALESCE(SUM(conversions), 0) as leads,
             COALESCE(SUM(spend), 0) as spend,
             COALESCE(SUM(conversions), 0) as conversions,
             COALESCE(SUM(revenue), 0) as revenue
           FROM normalized_metrics_unified
           WHERE org_id = $1
             AND day >= CURRENT_DATE - make_interval(days => $2)
             AND ${geoColumn} IS NOT NULL
           GROUP BY ${geoColumn}
           ORDER BY SUM(conversions) DESC
           LIMIT 20`,
          [orgId, days]
        );

        return geoData.rows;
      }

      // No geo column, return empty (or could return sample data)
      return [];
    });

    // Transform data to RegionData format
    const regionData: RegionData[] = result.map(row => {
      const leads = Number(row.leads) || 0;
      const spend = Number(row.spend) || 0;
      const conversions = Number(row.conversions) || 0;
      const revenue = Number(row.revenue) || 0;

      // Try to match state code
      const regionInput = row.region?.toUpperCase() || "";
      let code = regionInput;
      let name = regionInput;

      // Check if it's a state code
      if (US_STATES[regionInput]) {
        code = regionInput;
        name = US_STATES[regionInput];
      } else {
        // Try to find by name
        const entry = Object.entries(US_STATES).find(
          ([, stateName]) =>
            stateName.toLowerCase() === regionInput.toLowerCase()
        );
        if (entry) {
          code = entry[0];
          name = entry[1];
        }
      }

      return {
        code,
        name,
        leads,
        spend: Math.round(spend * 100) / 100,
        costPerLead: leads > 0 ? Math.round((spend / leads) * 100) / 100 : 0,
        conversions,
        revenue: Math.round(revenue * 100) / 100,
        roas: spend > 0 ? Math.round((revenue / spend) * 100) / 100 : 0,
      };
    });

    // If no real data, return sample data for demo
    if (regionData.length === 0) {
      const sampleData: RegionData[] = [
        {
          code: "CA",
          name: "California",
          leads: 245,
          spend: 4500,
          costPerLead: 18.37,
          conversions: 245,
          revenue: 12500,
          roas: 2.78,
        },
        {
          code: "TX",
          name: "Texas",
          leads: 189,
          spend: 3200,
          costPerLead: 16.93,
          conversions: 189,
          revenue: 9800,
          roas: 3.06,
        },
        {
          code: "FL",
          name: "Florida",
          leads: 156,
          spend: 2800,
          costPerLead: 17.95,
          conversions: 156,
          revenue: 7200,
          roas: 2.57,
        },
        {
          code: "NY",
          name: "New York",
          leads: 134,
          spend: 3100,
          costPerLead: 23.13,
          conversions: 134,
          revenue: 8500,
          roas: 2.74,
        },
        {
          code: "IL",
          name: "Illinois",
          leads: 98,
          spend: 1800,
          costPerLead: 18.37,
          conversions: 98,
          revenue: 5200,
          roas: 2.89,
        },
        {
          code: "PA",
          name: "Pennsylvania",
          leads: 87,
          spend: 1500,
          costPerLead: 17.24,
          conversions: 87,
          revenue: 4100,
          roas: 2.73,
        },
        {
          code: "OH",
          name: "Ohio",
          leads: 76,
          spend: 1200,
          costPerLead: 15.79,
          conversions: 76,
          revenue: 3800,
          roas: 3.17,
        },
        {
          code: "GA",
          name: "Georgia",
          leads: 72,
          spend: 1100,
          costPerLead: 15.28,
          conversions: 72,
          revenue: 3500,
          roas: 3.18,
        },
        {
          code: "NC",
          name: "North Carolina",
          leads: 65,
          spend: 950,
          costPerLead: 14.62,
          conversions: 65,
          revenue: 3200,
          roas: 3.37,
        },
        {
          code: "MI",
          name: "Michigan",
          leads: 58,
          spend: 850,
          costPerLead: 14.66,
          conversions: 58,
          revenue: 2900,
          roas: 3.41,
        },
      ];

      return res.status(200).json({
        ok: true,
        data: sampleData,
        isSampleData: true,
        message: "No geographic data available. Showing sample data.",
      });
    }

    res.status(200).json({
      ok: true,
      data: regionData,
      isSampleData: false,
    });
  } catch (error) {
    logger.error(
      "Error fetching geo performance data:",
      error instanceof Error ? error : undefined
    );
    const message =
      error instanceof Error ? error.message : "An unexpected error occurred";
    res.status(500).json({ ok: false, error: message });
  }
}
