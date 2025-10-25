Great—thanks for the files. I dug through them and the issue is exactly what Next’s error suggests: server-only code is reachable from a client bundle via your current import graph.

What’s happening (from your files)

recent.ts (your API handler) imports:

@/lib/auth  → your /mnt/data/auth.ts (uses @clerk/nextjs/server, which is server-only)

@/lib/authz → your /mnt/data/authz.ts (imports ./db/client and ./auth)

@/lib/db/job-ledger → your /mnt/data/job-ledger.ts (imports ./client)



None of these files declare import 'server-only', and they live under general lib/ paths that client components likely import too (e.g., types or helpers). Because at least one client file imported one of these modules (directly or through a barrel), Next marked them client-side, then your API route pulled them, and the server-only guard inside @clerk/nextjs/server exploded at runtime.


---

15-minute surgical fix

Goal: isolate all DB/Clerk/auth logic under lib/server/* (explicit server boundary), keep only types/pure helpers in lib/shared/*, and point API routes at the server paths.

1) Move server code behind a server path and mark it

Create these files (content = your existing logic, just moved):

/frontend/lib/server/prisma.ts

import 'server-only';
import { PrismaClient } from '@prisma/client';

declare global { var __prisma__: PrismaClient | undefined }
export const prisma = global.__prisma__ ?? new PrismaClient();
if (process.env.NODE_ENV !== 'production') global.__prisma__ = prisma;

/frontend/lib/server/auth.ts

import 'server-only';
// Move your authenticateApiRequest() here.
// Keep all Clerk imports (@clerk/nextjs/server) in this file ONLY.
export async function authenticateApiRequest(req: any, allowedRoles: string[]) {
  // … paste the implementation from auth.ts …
  // return { orgId, userId, role }
}

/frontend/lib/server/authz.ts

import 'server-only';
import { prisma } from './prisma';
import type { Role } from '@/lib/shared/types'; // move Role to shared types

export async function requireAccess(
  ctx: { orgId: string; userId: string; role?: Role },
  resource: string,
  action: string,
  opts?: { fallbackRoles?: Role[] }
) {
  const row = await prisma.authPolicies.findFirst({
    where: { org_id: ctx.orgId, role: ctx.role, resource, action, allowed: true },
  });
  if (!row) throw new Error('Forbidden');
}

/frontend/lib/server/job-ledger.ts

import 'server-only';
import { prisma } from './prisma';

export async function listJobs(orgId: string, kind?: string, limit = 10) {
  return prisma.jobLedger.findMany({
    where: { org_id: orgId, ...(kind ? { kind } : {}) },
    orderBy: { created_at: 'desc' },
    take: Math.min(Math.max(limit, 1), 25),
    select: { id:true, kind:true, status:true, ref_id:true, error_message:true, created_at:true, updated_at:true, payload:true }
  });
}

> Your original auth.ts, authz.ts, and job-ledger.ts can be split: move the serverful parts into the files above. Anything that’s just types and pure utils should go to lib/shared.



/frontend/lib/shared/types.ts

export type Role = 'OWNER'|'ADMIN'|'ANALYST'|'VIEWER'|'CLIENT';
export type JobRow = {
  id: string;
  kind: string;
  status: string;
  ref_id?: string | null;
  error_message?: string | null;
  created_at: string | Date;
  updated_at: string | Date;
  payload?: unknown;
};

2) Update the API route imports

In your API handler (the uploaded recent.ts), switch to server imports:

import type { NextApiRequest, NextApiResponse } from "next";
import { authenticateApiRequest } from "@/lib/server/auth";
import { requireAccess } from "@/lib/server/authz";
import { listJobs } from "@/lib/server/job-ledger";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  let authContext;
  try {
    authContext = await authenticateApiRequest(req, ["VIEWER", "ANALYST", "ADMIN", "OWNER"]);
    await requireAccess(authContext, "job", "read");
  } catch (e: any) {
    return res.status(401).json({ error: e?.message ?? "Unauthorized" });
  }

  const limitParam = Array.isArray(req.query.limit) ? req.query.limit[0] : req.query.limit;
  const limit = Math.min(Math.max(parseInt(limitParam ?? "10", 10) || 10, 1), 25);

  try {
    const jobs = await listJobs(authContext.orgId, undefined, limit);
    return res.status(200).json({ jobs });
  } catch (error) {
    console.error("[BenchBot] Failed to load job ledger", error);
    return res.status(500).json({ error: "Failed to load job ledger" });
  }
}

> If this route is under App Router (app/api/jobs/recent/route.ts), add:

export const runtime = 'nodejs';



3) Stop client code from ever touching server modules

Never import @/lib/server/* in components or files with "use client".

Client UI (e.g., AdminJobsCard.tsx) should use fetch('/api/admin/jobs') or useSWR—not call listJobs() directly.

Do not re-export server modules from a shared barrel like @/lib/index.ts.



---

Guardrails (prevent regressions)

ESLint rule

// .eslintrc.cjs
module.exports = {
  rules: {
    'no-restricted-imports': ['error', {
      patterns: ['@/lib/server/*'] // forbid server-only imports anywhere else
    }]
  }
};

Optional CI check (quick scanner)

// tools/check-client-server-imports.mjs
import fs from 'node:fs'; import path from 'node:path';
function all(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(d=>d.isDirectory()?all(path.join(dir,d.name)):[path.join(dir,d.name)])}
const files = all('frontend').filter(f=>/\.(ts|tsx)$/.test(f));
const bad = [];
for (const f of files) {
  const src = fs.readFileSync(f,'utf8');
  if (/["']use client["']/.test(src) && /from ['"]@\/lib\/server\//.test(src)) bad.push(f);
}
if (bad.length) { console.error('Client files importing server modules:\n'+bad.join('\n')); process.exit(1); }

Run in CI after build: node tools/check-client-server-imports.mjs.


---

Quick verification

Local: curl -i http://localhost:3000/api/jobs/recent → 200 with JSON.

Load admin jobs page: network tab shows 200; error about server-only is gone.

Vercel logs: no server-only/index.js stack trace.



---

Why this works

@clerk/nextjs/server (and your DB client) must stay server-side. By relocating them to lib/server/* with import 'server-only', API routes can use them safely, and client bundles cannot import them.

Keeping shared types/pure helpers in lib/shared/* lets UI reuse contracts without pulling server code.


If you want, send over the places where UI components were importing @/lib/auth/@/lib/authz/@/lib/db/job-ledger, and I’ll give you exact line edits to switch them to API fetches.

