import { calculateBenchmarks } from "../lib/server/benchmarks";
import { withPgClient } from "../lib/server/db";

async function run() {
  console.log("Seeding test data...");

  await withPgClient(async client => {
    // 1. Create test orgs
    const industries = ["b2b_saas", "ecommerce"];
    const geos = ["US", "UK"];

    for (const industry of industries) {
      for (const geo of geos) {
        // Create 5 orgs per group
        for (let i = 0; i < 5; i++) {
          const orgId = `test_org_${industry}_${geo}_${i}_${Date.now()}`;
          const userId = `test_user_${orgId}`;

          await client.query(
            `INSERT INTO orgs (org_id, name) VALUES ($1, $2)`,
            [orgId, `Test Org ${i}`]
          );
          await client.query(
            `INSERT INTO user_profiles (user_id, email) VALUES ($1, $2)`,
            [userId, `${userId}@example.com`]
          );

          await client.query(
            `INSERT INTO user_onboarding_answers (user_id, org_id, industry, geography, goals, experience_level)
             VALUES ($1, $2, $3, $4, $5, $6)`,
            [
              userId,
              orgId,
              industry,
              { label: geo },
              ["growth"],
              "intermediate",
            ]
          );

          // Insert random metrics for the last 30 days
          const baseValue = industry === "b2b_saas" ? 100 : 50;
          const variance = i * 10;

          await client.query(
            `INSERT INTO normalized_metrics_unified (org_id, date, channel, metric_type, metric_value, source_provider_id)
             VALUES ($1, CURRENT_DATE - INTERVAL '1 day', 'google_ads', 'CPA', $2, NULL)`,
            [orgId, baseValue + variance]
          );
          await client.query(
            `INSERT INTO normalized_metrics_unified (org_id, date, channel, metric_type, metric_value, source_provider_id)
             VALUES ($1, CURRENT_DATE - INTERVAL '1 day', 'google_ads', 'CTR', $2, NULL)`,
            [orgId, (baseValue + variance) / 1000] // Small decimal
          );
        }
      }
    }
  });

  console.log("Running benchmark calculation...");
  const rows = await calculateBenchmarks();
  console.log(`Calculated benchmarks. Rows affected: ${rows}`);

  console.log("Verifying results...");
  await withPgClient(async client => {
    const res = await client.query(`SELECT * FROM industry_benchmarks`);
    console.table(res.rows);
  });
}

run().catch(console.error);
