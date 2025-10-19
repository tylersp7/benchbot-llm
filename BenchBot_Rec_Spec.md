Absolutely—here are four tight, implementation-ready specs for the ops visibility, analytics, worker polish, and job status API. They assume Clerk auth, your existing job_ledger table, and Vercel deploys.


---

1) Admin Ops Visibility (Dashboard + Retry)

Goals

Let admins see recent jobs with status/error.

Retry failed jobs safely.

Surface errors to Alerts/Log drains.


Backend

API: list jobs (admin-only)

Route: GET /api/admin/jobs?kind=report|ingest|forecast&status=...&limit=50
Auth: Clerk + role ADMIN|OWNER

// pages/api/admin/jobs.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import { requireRole } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') return res.status(405).end();
  const { orgId } = await requireRole(['ADMIN','OWNER']);
  const { kind, status, limit = '50' } = req.query;

  const rows = await prisma.jobLedger.findMany({
    where: { org_id: orgId, ...(kind ? { kind: String(kind) } : {}), ...(status ? { status: String(status) } : {}) },
    orderBy: { created_at: 'desc' },
    take: Math.min(Number(limit), 200),
    select: { id:true, kind:true, ref_id:true, status:true, error_message:true, created_at:true, updated_at:true, payload:true }
  });
  res.json({ jobs: rows });
}

API: retry job (admin-only, safe idempotent)

Route: POST /api/admin/jobs/[id]/retry
Body: { strategy?: 'requeue' | 'clone' } default requeue

// pages/api/admin/jobs/[id]/retry.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import { prisma } from '@/lib/prisma';
import { requireRole } from '@/lib/auth';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).end();
  const { orgId, userId } = await requireRole(['ADMIN','OWNER']);
  const id = String(req.query.id);

  const job = await prisma.jobLedger.findUnique({ where: { id }});
  if (!job || job.org_id !== orgId) return res.status(404).json({ error: 'Not found' });
  if (!['error','success'].includes(job.status)) {
    return res.status(409).json({ error: `Cannot retry from status: ${job.status}` });
  }

  const strategy = (req.body?.strategy ?? 'requeue') as 'requeue'|'clone';
  let newId = id;

  if (strategy === 'clone') {
    const clone = await prisma.jobLedger.create({
      data: {
        org_id: orgId, kind: job.kind, ref_id: job.ref_id,
        status: 'queued',
        payload: { ...job.payload, retried_from: id, retried_by: userId, at: new Date().toISOString() },
      }
    });
    newId = clone.id;
  } else {
    await prisma.jobLedger.update({
      where: { id },
      data: {
        status: 'queued',
        error_message: null,
        payload: { ...job.payload, retried_by: userId, at: new Date().toISOString() }
      }
    });
  }

  // Optional: ping worker webhook to wake up quickly
  // await fetch(process.env.WORKER_WAKE_URL!, { method: 'POST' }).catch(()=>{});

  res.json({ ok: true, jobId: newId });
}

Retry semantics

ingest/report/forecast/external_fetch must be idempotent. Use natural keys (upload_id / report_id / run_id) so replays don’t duplicate work.


Alerts / Log drain

Add a lightweight logger where you already write job_ledger errors:


function alertOps(message: string, context: any = {}) {
  console.error('[ops-alert]', message, context); // picked up by Vercel Log Drains
  // Optionally POST to Slack/Webhook here.
}

// Example on failure site:
await prisma.jobLedger.create({ data:{ org_id: orgId, kind: 'report', status: 'error', ref_id, error_message: e.message }});
alertOps('report snapshot failed', { orgId, ref_id, err: e.message });

Frontend

Component: AdminJobsCard

A small card you can place on an admin page.

// components/admin/AdminJobsCard.tsx
import useSWR from 'swr';

export default function AdminJobsCard() {
  const { data, isLoading, mutate } = useSWR('/api/admin/jobs?limit=50', (u)=>fetch(u).then(r=>r.json()));
  if (isLoading) return <div className="p-4">Loading jobs…</div>;

  return (
    <div className="rounded-xl border bg-white p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-base font-semibold">Recent Jobs</h3>
        <button onClick={()=>mutate()} className="text-sm text-blue-600">Refresh</button>
      </div>
      <div className="max-h-96 overflow-auto">
        {data?.jobs?.map((j:any)=>(
          <div key={j.id} className="flex items-start justify-between border-b py-2 text-sm">
            <div className="mr-3">
              <div className="font-medium">{j.kind} • {j.status}</div>
              <div className="text-gray-500">{j.ref_id ?? '-'}</div>
              {j.error_message && <div className="text-red-600">{j.error_message}</div>}
            </div>
            {j.status==='error' && (
              <button
                onClick={async ()=>{
                  await fetch(`/api/admin/jobs/${j.id}/retry`, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ strategy:'requeue' })});
                  mutate();
                }}
                className="rounded-md border px-3 py-1 text-xs hover:bg-gray-50"
              >Retry</button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}


---

2) Analytics Follow-Through (Funnels & Custom Events)

Goals

Explicitly chart CSV → Ingest → Forecast → Report.

Measure queue times & success/failure rates.


Events (names + payloads)

csv_upload_started { uploadId, bytes, rows }

csv_upload_failed { uploadId, reason }

csv_upload_succeeded { uploadId, rows }

ingest_committed { uploadId, inserted, updated, periodStart, periodEnd, ms }

forecast_runs_issued { runCount, metrics, horizons, ms }

report_snapshot_succeeded { reportId, pdf: !!, xlsx: !!, ms }

report_snapshot_failed { reportId, reason }

job_duration_observed { jobId, kind, ms }


Client helper

// lib/analytics.ts
export function track(event: string, props: Record<string, any> = {}) {
  try { (window as any).analytics?.track?.(event, props); } catch {}
}

Usage (example)

track('csv_upload_started',{ uploadId, rows, bytes });

Server helper (Node)

If you need server-side events, expose a tiny API or use your analytics SDK’s server library.


---

3) Worker Polish (batching, timing, scaling)

Goals

Control batch size via env.

Log duration per job to compare performance.

Allow horizontal scaling by concurrent invocations.


Env

REPORT_WORKER_BATCH=5
WORKER_MAX_CONCURRENCY=2

Worker loop

// workers/reportWorker.ts (serverless function or cron-triggered)
import { prisma } from '@/lib/prisma';

const BATCH = Number(process.env.REPORT_WORKER_BATCH ?? 5);

export async function handler() {
  const jobs = await prisma.$queryRawUnsafe<{ id:string }[]>(
    `SELECT id FROM job_ledger
     WHERE status='queued' AND kind='report'
     ORDER BY created_at ASC
     LIMIT $1`, BATCH
  );

  for (const j of jobs) {
    const started = Date.now();
    await prisma.jobLedger.update({ where:{ id: j.id }, data:{ status: 'running', updated_at: new Date() }});
    try {
      await buildAndUploadReportFromJob(j.id); // your function
      const ms = Date.now() - started;
      await prisma.jobLedger.update({
        where:{ id: j.id },
        data:{ status: 'success', updated_at: new Date(), payload: { ...(await payloadOf(j.id)), duration_ms: ms } }
      });
      // optional analytics
      // track server-side or log
      console.log(JSON.stringify({ evt:'job_duration_observed', jobId: j.id, kind:'report', ms }));
    } catch(e:any) {
      await prisma.jobLedger.update({ where:{ id: j.id }, data:{ status: 'error', error_message: String(e.message), updated_at: new Date() }});
      console.error('[report-worker-error]', j.id, e);
    }
  }
}

Scaling

Trigger this worker with multiple cron schedules (staggered minutes) or invoke as a Vercel Function multiple times in parallel (honor WORKER_MAX_CONCURRENCY via a DB advisory lock if needed).

For strict concurrency control, take jobs with a single SQL UPDATE .. WHERE status='queued' RETURNING * to lock rows atomically.



---

4) Expose Job Data via API (frontend polling)

Goals

Let the UI poll a specific job id and display live status.

Return linked artifact ids (reportId, pdf/xlsx paths) when available.


API: GET /api/jobs/[id]

// pages/api/jobs/[id].ts
import type { NextApiRequest, NextApiResponse } from 'next';
import { prisma } from '@/lib/prisma';
import { requireOrg } from '@/lib/auth'; // ensures same org; no role elevation needed

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') return res.status(405).end();
  const { orgId } = await requireOrg(); // any signed-in user in the org
  const id = String(req.query.id);

  const job = await prisma.jobLedger.findUnique({
    where: { id },
    select: { id:true, org_id:true, kind:true, ref_id:true, status:true, error_message:true, payload:true, created_at:true, updated_at:true }
  });
  if (!job || job.org_id !== orgId) return res.status(404).json({ error: 'Not found' });

  let artifacts: any = null;
  // if job relates to a report, you can resolve latest report by ref_id or payload
  if (job.kind === 'report' && job.ref_id?.startsWith('report:')) {
    const reportId = job.ref_id.split(':')[1];
    const report = await prisma.report.findUnique({
      where: { id: reportId },
      select: { id:true, pdf_path:true, xlsx_path:true, created_at:true }
    });
    artifacts = report;
  }

  res.json({ job, artifacts });
}

Frontend polling hook

// hooks/useJobPoll.ts
import useSWR from 'swr';
export function useJobPoll(jobId: string | null, intervalMs=1500) {
  const { data, error, mutate } = useSWR(jobId ? `/api/jobs/${jobId}` : null, (u)=>fetch(u).then(r=>r.json()), {
    refreshInterval: jobId ? intervalMs : 0
  });
  const done = data?.job?.status && ['success','error'].includes(data.job.status);
  return { data, error, done, refetch: mutate };
}

Usage

const { data, done } = useJobPoll(jobId);
{!done && <p>Building your report…</p>}
{done && data?.artifacts?.pdf_path && (
  <a href={data.artifacts.pdf_path} className="btn">Download PDF</a>
)}


---

Optional DB niceties

Add an index to speed job lists:


CREATE INDEX IF NOT EXISTS job_ledger_org_status_created
  ON job_ledger(org_id, status, created_at DESC);

Ensure job_ledger.updated_at auto-touches (we already added a trigger in prior specs).



---

Quick rollout checklist

[ ] Add the two admin routes (/api/admin/jobs, /api/admin/jobs/[id]/retry) with Clerk role guard.

[ ] Drop AdminJobsCard on your internal admin page.

[ ] Emit analytics events in UI + server where noted.

[ ] Parameterize worker batch with REPORT_WORKER_BATCH; log duration_ms.

[ ] Add /api/jobs/[id] and the useJobPoll hook; wire to your report creation flow.

[ ] (Optional) Add a Slack/Webhook in alertOps().


If you want, I can bundle these into a single PR plan with exact files/paths matched to your repo (Pages vs App Router).

