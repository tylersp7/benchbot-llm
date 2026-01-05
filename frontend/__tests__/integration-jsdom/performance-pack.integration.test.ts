import { Pool } from "pg";
import fs from "fs";
import path from "path";

const TEST_DB_URL = process.env.TEST_DATABASE_URL;

const migrationFiles = [
  "001_core_schema.sql",
  "002_merge_function.sql",
  "003_external_signals.sql",
  "004_additional_tables.sql",
  "005_performance_pack.sql",
];

describe("Postgres performance pack", () => {
  if (!TEST_DB_URL) {
    it("skips because TEST_DATABASE_URL is not set", () => {
      expect(true).toBe(true);
    });
    return;
  }

  const pool = new Pool({ connectionString: TEST_DB_URL });

  beforeAll(async () => {
    for (const file of migrationFiles) {
      const sql = fs.readFileSync(
        path.join(__dirname, "../../..", "postgres/migrations", file),
        "utf8"
      );
      await pool.query(sql);
    }
  }, 60_000);

  beforeEach(async () => {
    await pool.query("TRUNCATE data_quality_flags RESTART IDENTITY CASCADE");
    await pool.query("TRUNCATE mv_org_kpis_daily");
    await pool.query("TRUNCATE mv_campaign_kpis_daily");
    await pool.query("TRUNCATE facts_daily RESTART IDENTITY CASCADE");
    await pool.query("TRUNCATE dim_campaigns RESTART IDENTITY CASCADE");
    await pool.query("TRUNCATE dim_accounts RESTART IDENTITY CASCADE");
    await pool.query("TRUNCATE orgs RESTART IDENTITY CASCADE");
  });

  afterAll(async () => {
    await pool.end();
  });

  it("refresh_kpi_matviews_concurrently aggregates daily KPIs", async () => {
    await pool.query("INSERT INTO orgs (org_id, name) VALUES ($1, $2)", [
      "org_perf",
      "Perf Org",
    ]);
    const account = await pool.query(
      `INSERT INTO dim_accounts (org_id, platform, external_account_id)
       VALUES ($1, 'google', 'acc-1') RETURNING id`,
      ["org_perf"]
    );
    const accountId = account.rows[0].id;
    const campaign = await pool.query(
      `INSERT INTO dim_campaigns (org_id, account_id, external_campaign_id)
       VALUES ($1, $2, 'camp-1') RETURNING id`,
      ["org_perf", accountId]
    );
    const campaignId = campaign.rows[0].id;

    await pool.query(
      `INSERT INTO facts_daily (org_id, account_id, campaign_id, day, spend, impressions, clicks, leads, conversions, source)
       VALUES
       ('org_perf', $1, $2, '2025-01-01', 100, 1000, 50, 10, 5, 'manual_csv'),
       ('org_perf', $1, $2, '2025-01-02', 120, 800, 40, 5, 3, 'manual_csv')`,
      [accountId, campaignId]
    );

    await pool.query("SELECT refresh_kpi_matviews_concurrently()");

    const orgTotals = await pool.query(
      `SELECT spend, clicks, leads
       FROM mv_org_kpis_daily
       WHERE org_id = 'org_perf'
       ORDER BY day`
    );

    expect(orgTotals.rows).toHaveLength(2);
    expect(Number(orgTotals.rows[0].spend)).toBeCloseTo(100);
    expect(Number(orgTotals.rows[1].spend)).toBeCloseTo(120);

    const campaignTotals = await pool.query(
      `SELECT spend, clicks
       FROM mv_campaign_kpis_daily
       WHERE org_id = 'org_perf' AND campaign_id = $1
       ORDER BY day`,
      [campaignId]
    );

    expect(campaignTotals.rows).toHaveLength(2);
    expect(Number(campaignTotals.rows[0].clicks)).toBeCloseTo(50);
    expect(Number(campaignTotals.rows[1].clicks)).toBeCloseTo(40);
  });

  it("apply_dq_rules inserts quality flags based on thresholds", async () => {
    await pool.query("INSERT INTO orgs (org_id, name) VALUES ($1, $2)", [
      "org_dq",
      "DQ Org",
    ]);
    const account = await pool.query(
      `INSERT INTO dim_accounts (org_id, platform, external_account_id)
       VALUES ($1, 'meta', 'acc-2') RETURNING id`,
      ["org_dq"]
    );
    const accountId = account.rows[0].id;
    const campaign = await pool.query(
      `INSERT INTO dim_campaigns (org_id, account_id, external_campaign_id)
       VALUES ($1, $2, 'camp-2') RETURNING id`,
      ["org_dq", accountId]
    );
    const campaignId = campaign.rows[0].id;

    await pool.query(
      `INSERT INTO facts_daily (org_id, account_id, campaign_id, day, spend, impressions, clicks, leads, conversions, source)
       VALUES
       ('org_dq', $1, $2, '2025-01-01', 50, 500, 60, 0, 0, 'manual_csv'),
       ('org_dq', $1, $2, '2025-01-02', 40, 400, 30, 0, 0, 'manual_csv')`,
      [accountId, campaignId]
    );

    await pool.query("SELECT apply_dq_rules($1::text, $2::date, $3::date)", [
      "org_dq",
      "2025-01-01",
      "2025-01-07",
    ]);

    const flags = await pool.query(
      `SELECT metric, severity
       FROM data_quality_flags
       WHERE org_id = 'org_dq'
       ORDER BY metric`
    );

    expect(flags.rows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ metric: "cvr", severity: "warn" }),
        expect.objectContaining({ metric: "leads", severity: "block" }),
      ])
    );
  });
});
