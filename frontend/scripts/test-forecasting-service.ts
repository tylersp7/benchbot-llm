import { ForecastingService } from "../lib/forecasting";
import { withPgClient } from "../lib/server/db";

async function run() {
  const service = new ForecastingService();

  // Reuse one of the orgs created in the previous test
  const industry = "b2b_saas";
  const geo = "UK";
  // We need to find an orgId that matches this. In the previous script we generated them deterministically but with a timestamp.
  // So let's query the DB to find one.

  let orgId = "";
  await withPgClient(async client => {
    const res = await client.query(
      `SELECT org_id FROM user_onboarding_answers 
       WHERE industry = $1 AND geography->>'label' = $2 
       LIMIT 1`,
      [industry, geo]
    );
    if (res.rows.length > 0) {
      orgId = res.rows[0].org_id;
    }
  });

  if (!orgId) {
    console.error(
      "No test org found. Run test-benchmark-calculation.ts first."
    );
    process.exit(1);
  }

  console.log(
    `Testing ForecastingService for org: ${orgId} (${industry}, ${geo})`
  );

  const result = await service.generateForecast(orgId, industry, geo);

  console.log("Industry Benchmarks returned:");
  console.table(
    result.industry_benchmarks.map(b => ({
      metric: b.metric_name,
      industry: b.industry,
      percentile: b.percentile,
      p50: b.benchmark_data.p50,
      perf: b.performance_assessment,
    }))
  );

  // Validation
  const cpaBenchmark = result.industry_benchmarks.find(
    b => b.metric_name === "CPA"
  );
  if (cpaBenchmark && cpaBenchmark.benchmark_data.p50 === 120) {
    console.log(
      "SUCCESS: Fetched correct dynamic benchmark (p50=120) for CPA."
    );
  } else {
    console.log(
      "FAILURE: Did not fetch expected dynamic benchmark.",
      cpaBenchmark?.benchmark_data
    );
  }
}

run().catch(console.error);
