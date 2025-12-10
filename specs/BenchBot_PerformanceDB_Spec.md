Absolutely—these additions will boost both **performance** (faster queries, smoother PDFs/XLSX) and **accuracy/trust** (data-quality guards \+ confidence that adapts). Here’s a compact, drop-in pack you can apply now.

---

# **A) Performance Pack**

## **A1) Targeted indexes**

\-- facts: common filters  
CREATE INDEX IF NOT EXISTS facts\_org\_day ON facts\_daily(org\_id, day);  
CREATE INDEX IF NOT EXISTS facts\_campaign\_range ON facts\_daily(org\_id, campaign\_id, day);

\-- big tables: BRIN on dates (huge speedups on range scans)  
CREATE INDEX IF NOT EXISTS facts\_day\_brin ON facts\_daily USING BRIN(day);  
CREATE INDEX IF NOT EXISTS ext\_series\_day\_brin ON ext\_series\_points USING BRIN(ts);

\-- reports list  
CREATE INDEX IF NOT EXISTS reports\_org\_created ON reports(org\_id, created\_at DESC);

## **A2) Pre-aggregated materialized views (daily rollups)**

\-- org-level daily KPIs  
CREATE MATERIALIZED VIEW IF NOT EXISTS mv\_org\_kpis\_daily AS  
SELECT org\_id, day,  
       SUM(spend)        AS spend,  
       SUM(impressions)  AS impressions,  
       SUM(clicks)       AS clicks,  
       SUM(leads)        AS leads,  
       SUM(conversions)  AS conversions,  
       SUM(revenue)      AS revenue  
FROM facts\_daily  
GROUP BY org\_id, day;

CREATE UNIQUE INDEX IF NOT EXISTS mv\_org\_kpis\_daily\_pk  
  ON mv\_org\_kpis\_daily(org\_id, day);

\-- campaign-level daily KPIs (for drivers)  
CREATE MATERIALIZED VIEW IF NOT EXISTS mv\_campaign\_kpis\_daily AS  
SELECT org\_id, campaign\_id, day,  
       SUM(spend) AS spend,  
       SUM(clicks) AS clicks,  
       SUM(leads) AS leads,  
       SUM(conversions) AS conversions  
FROM facts\_daily  
GROUP BY org\_id, campaign\_id, day;

CREATE UNIQUE INDEX IF NOT EXISTS mv\_campaign\_kpis\_daily\_pk  
  ON mv\_campaign\_kpis\_daily(org\_id, campaign\_id, day);

### **Refresh helpers**

CREATE OR REPLACE FUNCTION refresh\_kpi\_matviews\_concurrently() RETURNS void  
LANGUAGE sql AS $$  
  REFRESH MATERIALIZED VIEW CONCURRENTLY mv\_org\_kpis\_daily;  
  REFRESH MATERIALIZED VIEW CONCURRENTLY mv\_campaign\_kpis\_daily;  
$$;

Schedule a refresh:

* after each ingest commit (small orgs), **or**  
* via cron (e.g., every 30–60 min) for larger data.

---

# **B) Accuracy & Trust Pack**

## **B1) Auto data-quality rule engine (post-ingest)**

CREATE OR REPLACE FUNCTION apply\_dq\_rules(\_org\_id text, \_start date, \_end date)  
RETURNS void LANGUAGE plpgsql AS $$  
DECLARE  
  r RECORD;  
BEGIN  
  \-- Rule 1: CVR unreliable if clicks \< 200 in period  
  FOR r IN  
    SELECT SUM(clicks) AS clicks  
    FROM mv\_org\_kpis\_daily  
    WHERE org\_id=\_org\_id AND day BETWEEN \_start AND \_end  
  LOOP  
    IF COALESCE(r.clicks,0) \< 200 THEN  
      INSERT INTO data\_quality\_flags(org\_id, scope, metric, period\_start, period\_end, severity, reason)  
      VALUES (\_org\_id,'metric','cvr',\_start,\_end,'warn','Only '||COALESCE(r.clicks,0)||' clicks — wait for 200+ to trust CVR');  
    END IF;  
  END LOOP;

  \-- Rule 2: Leads tracking missing → block  
  FOR r IN  
    SELECT SUM(leads) AS leads  
    FROM mv\_org\_kpis\_daily  
    WHERE org\_id=\_org\_id AND day BETWEEN \_start AND \_end  
  LOOP  
    IF COALESCE(r.leads,0)=0 THEN  
      INSERT INTO data\_quality\_flags(org\_id, scope, metric, period\_start, period\_end, severity, reason)  
      VALUES (\_org\_id,'metric','leads',\_start,\_end,'block','Lead tracking shows 0 — verify tracking; show “gathering data”.');  
    END IF;  
  END LOOP;  
END $$;

**Wire into your ingest orchestrator** right after `merge_upload`:

await prisma.$executeRawUnsafe(  
  \`SELECT apply\_dq\_rules($1::text, $2::date, $3::date)\`,  
  orgId, periodStart, periodEnd  
);

## **B2) Confidence adjuster that reads accuracy & DQ flags**

// src/server/report/confidence.ts  
type Inputs \= { kpis: any; accuracy: { smape?: number|null; coverage?: number|null }|null; dq: Array\<{severity:string}\> };

export async function computeConfidence({ kpis, accuracy, dq }: Inputs) {  
  let base \= 70;

  // penalize low sample size  
  const clicks \= Number(kpis?.clicks || 0);  
  if (clicks \< 200\) base \-= 10;  
  if (clicks \< 100\) base \-= 10;

  // penalize DQ flags  
  for (const f of dq) {  
    if (f.severity \=== 'block') base \-= 25;  
    if (f.severity \=== 'warn')  base \-= 10;  
  }

  // adapt with recent forecast accuracy  
  if (accuracy?.smape \!= null) {  
    if (accuracy.smape \<= 0.2) base \+= 5;  
    else if (accuracy.smape \>= 0.4) base \-= 10;  
  }  
  if (accuracy?.coverage \!= null) {  
    if (accuracy.coverage \< 0.6) base \-= 5;  
  }

  const adjusted \= Math.max(5, Math.min(95, Math.round(base)));  
  const reasons \= \[  
    clicks \< 200 ? \`Low clicks (${clicks})\` : null,  
    dq.find(d=\>d.severity==='block') ? 'Critical data quality issue' : null,  
    dq.find(d=\>d.severity==='warn') ? 'Data quality warning' : null,  
    accuracy?.smape \!= null ? \`Recent forecast sMAPE ${Math.round(100\*accuracy.smape)}%\` : null  
  \].filter(Boolean) as string\[\];

  return { base, adjusted, reasons };  
}

Pull DQ \+ accuracy in your DTO builder:

const dq \= await prisma.$queryRawUnsafe\<any\[\]\>(  
  \`SELECT severity FROM data\_quality\_flags WHERE org\_id=$1 AND period\_start=$2 AND period\_end=$3\`,  
  orgId, periodStart, periodEnd  
);  
const accuracy \= await prisma.$queryRawUnsafe\<any\[\]\>(  
  \`SELECT smape::float8 AS smape, interval\_coverage::float8 AS coverage  
   FROM forecast\_accuracy\_samples fas  
   JOIN forecast\_runs fr ON fr.id=fas.run\_id  
   WHERE fr.org\_id=$1  
   ORDER BY fas.computed\_at DESC LIMIT 1\`,  
  orgId  
).then(r=\>r\[0\]||null);

const { base, adjusted, reasons } \= await computeConfidence({ kpis, accuracy, dq });

---

# **C) Orchestrator touch-ups**

Add **job ledger breadcrumbs** and **MV refresh** to your existing `ingestForecastReport`:

await prisma.jobLedger.create({ data: {  
  org\_id: orgId, kind: 'ingest', ref\_id: \`upload:${uploadId}\`, status: 'running',  
  payload: { inserted, updated, periodStart, periodEnd }  
}});

// refresh matviews so UI/PDF read fast  
await prisma.$executeRawUnsafe(\`SELECT refresh\_kpi\_matviews\_concurrently()\`);

// after forecast+report success:  
await prisma.jobLedger.create({ data: {  
  org\_id: orgId, kind: 'report', ref\_id: \`report:${report.id}\`, status: 'success',  
  payload: { forecastRunIds: runIds }  
}});

---

## **Why this helps**

* **Materialized views \+ indexes**: your report DTO queries become **index-only scans** off pre-aggregates → faster pages and exports.  
* **DQ engine**: consistent, automatic warnings (“don’t trust this yet”) without manual checks.  
* **Confidence adjuster**: trust score reflects both **sample size** and **recent forecast accuracy**.  
* **Job ledger**: quick diagnosis when something stalls (ingest/forecast/report).

If you’d like, I can bundle these into a single migration file and a tiny PR checklist (files to add/modify) based on your repo layout.

