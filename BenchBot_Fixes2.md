Gotcha—this error is classic Next.js “server-only imported from a client bundle” fallout. Your GET /api/jobs/recent is a server route, but something it imports (directly or transitively) is flagged with import 'server-only' and is also imported by a Client Component (or lives in a file marked "use client"), so Next’s bundler throws at runtime.

Here’s how to fix it quickly and make it hard to regress.


---

🔥 Fast triage (10–15 min)

1. Find who’s importing server-only:



# in frontend/
git grep -n "import 'server-only'"

2. Find shared imports that leak into client code:



# which files import the modules from step 1?
git grep -n "from '@/lib/.*\(prisma\|authz\|server\)" frontend
git grep -n "\"use client\"" frontend | cut -d: -f1 | sort -u > /tmp/client_files.txt
# eyeball: do any 'client' files import the server modules?

3. Confirm the API route hasn’t pulled client code: Open pages/api/jobs/recent.ts (or app/api/jobs/recent/route.ts) and verify it does not import any React component, hooks, useSWR, or files with "use client" at the top.




---

✅ Structural fix (safe pattern)

1) Split server and shared libraries

Create server-only entry points (these may import 'server-only'):


frontend/lib/server/prisma.ts

import 'server-only';
import { PrismaClient } from '@prisma/client';

declare global { var __prisma__: PrismaClient | undefined }
export const prisma = global.__prisma__ ?? new PrismaClient();
if (process.env.NODE_ENV !== 'production') global.__prisma__ = prisma;

frontend/lib/server/authz.ts

import 'server-only';
import { prisma } from './prisma';

export async function requireAccess(ctx:{orgId:string,userId:string,role:string}, resource:string, action:string) {
  const row = await prisma.authPolicies.findFirst({ where:{ org_id:ctx.orgId, role:ctx.role, resource, action, allowed:true }});
  if (!row) throw new Error('Forbidden');
}

Create shared modules for types & pure functions (no DB, no server-only):


frontend/lib/shared/types.ts

export type JobRow = { id:string; kind:string; status:string; ref_id?:string|null; error_message?:string|null; created_at:string; updated_at:string; payload?:unknown };

Any client component (e.g., AdminJobsCard) should only import from lib/shared/* or API routes—not from lib/server/*.

2) Make API routes explicitly Node runtime

If you use the App Router: app/api/jobs/recent/route.ts

export const runtime = 'nodejs'; // avoid edge where some Node libs/assumptions break
import { prisma } from '@/lib/server/prisma';
import { NextResponse } from 'next/server';

export async function GET(req: Request) {
  // ... read orgId from auth, query prisma ...
  return NextResponse.json({ jobs });
}

If you use Pages Router (pages/api/...), you don’t need runtime, but still ensure you import only server libs.

3) Fix the API handler’s imports

pages/api/jobs/recent.ts (or equivalent)

import type { NextApiRequest, NextApiResponse } from 'next';
import { prisma } from '@/lib/server/prisma';           // ✅ server-only import (ok here)
import type { JobRow } from '@/lib/shared/types';       // ✅ safe for both sides
// ❌ do NOT import components, hooks, or any file with "use client"

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') return res.status(405).end();
  // ... auth ...
  const jobs = await prisma.jobLedger.findMany({ /* ... */ });
  res.status(200).json({ jobs: jobs as JobRow[] });
}

4) Ensure client UI doesn’t import server code

components/admin/AdminJobsCard.tsx must NOT import prisma/authz or any lib/server/*. It should fetch from /api/admin/jobs (SWR/fetch), not reuse server helpers.


---

🛡️ Add guardrails (so this doesn’t come back)

A) ESLint rule to forbid lib/server/* in client files

.eslintrc.cjs

module.exports = {
  rules: {
    'no-restricted-imports': ['error', {
      paths: [{
        name: '@/lib/server/prisma',
        message: 'Do not import server-only modules in client or shared code.'
      }, {
        name: '@/lib/server/authz',
        message: 'Do not import server-only modules in client or shared code.'
      }],
      patterns: ['@/lib/server/*']
    }]
  },
  overrides: [{
    files: ['**/*.{ts,tsx}'],
    parserOptions: { sourceType: 'module' }
  }]
};

B) Simple build-time detector (optional)

Add a script that scans for "use client" files importing @/lib/server/* and fails CI.

tools/check-client-server-imports.mjs

import fs from 'node:fs'; import path from 'node:path';
const root = 'frontend';
function walk(dir){ return fs.readdirSync(dir,{withFileTypes:true}).flatMap(d=> d.isDirectory()? walk(path.join(dir,d.name)) : [path.join(dir,d.name)]); }
const files = walk(root).filter(f=>/\.(ts|tsx)$/.test(f));
let bad = [];
for (const f of files) {
  const src = fs.readFileSync(f,'utf8');
  if (/["']use client["']/.test(src) && /from ['"]@\/lib\/server\//.test(src)) bad.push(f);
}
if (bad.length){ console.error('Client files importing server modules:\n' + bad.join('\n')); process.exit(1); }

Add to CI after build: node tools/check-client-server-imports.mjs


---

🧪 Quick local confirmation

curl -i http://localhost:3000/api/jobs/recent → Should return 200 JSON.

Load your admin page; verify there’s no network error in devtools.

In Vercel logs, the previous stack trace from server-only/index.js should be gone.



---

🧰 Common gotchas checklist

A file with "use client" at the top cascades to everything it imports. Ensure no route handler or utility used by routes has "use client".

Don’t import components inside API routes. Keep them pure server.

Avoid re-exporting server utils through a shared index.ts that client code imports—keep server code under a clear lib/server/ path.

If any Edge Runtime route imports Node-only libs (like pg/prisma), set export const runtime = 'nodejs'.



---

If you paste your current pages/api/jobs/recent.ts (or app/api/.../route.ts) imports list, I can pinpoint the exact offender. But applying the split above (server vs shared) typically resolves this entire class of 500s in one go.

Thanks for the file! The crash you’re seeing:

Error: This module cannot be imported from a Client Component module. It should only be used from a Server Component.
    at ... node_modules/server-only/index.js

means one of the modules in the import chain for this API route is tangled with a client bundle. In your recent.ts I see:

import { authenticateApiRequest } from "@/lib/auth";
import { requireAccess } from "@/lib/authz";
import { listJobs } from "@/lib/db/job-ledger";

One (or more) of these is likely:

importing server-only (good for server files) and

also being imported somewhere in client code (e.g., a component with "use client"), or

living in a path that Next treats as shared (e.g., lib/auth.ts used by both client & server).


That’s exactly what triggers the runtime guard.

Below is a safe, surgical fix you can apply right now, plus guardrails so it doesn’t regress.


---

1) Make recent.ts import from server-only entrypoints

Create explicit server-only wrappers and point this route at them.

A) Add server-scoped modules (if you don’t already have them)

/frontend/lib/server/prisma.ts

import 'server-only';
import { PrismaClient } from '@prisma/client';

declare global { var __prisma__: PrismaClient | undefined }
export const prisma = global.__prisma__ ?? new PrismaClient();
if (process.env.NODE_ENV !== 'production') global.__prisma__ = prisma;

/frontend/lib/server/auth.ts

import 'server-only';
// your current authenticateApiRequest logic, but keep this file server-only
export async function authenticateApiRequest(req: any, roles: string[]) {
  // ... existing code ...
  return { orgId: '...', userId: '...', role: '...' };
}

/frontend/lib/server/authz.ts

import 'server-only';
import { prisma } from './prisma';

export async function requireAccess(ctx: { orgId: string; userId: string; role: string },
  resource: string, action: string, _opts?: any) {
  const row = await prisma.authPolicies.findFirst({
    where: { org_id: ctx.orgId, role: ctx.role, resource, action, allowed: true }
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

> Important: keep these files only imported by API routes / server code. They include import 'server-only' on purpose.



B) Update your API route to use server-only imports

Replace the imports in recent.ts with:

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

  const { orgId } = authContext;
  const limitParam = Array.isArray(req.query.limit) ? req.query.limit[0] : req.query.limit;
  const limit = Math.min(Math.max(parseInt(limitParam ?? "10", 10) || 10, 1), 25);

  try {
    const jobs = await listJobs(orgId, undefined, limit);
    return res.status(200).json({ jobs });
  } catch (error) {
    console.error("[BenchBot] Failed to load job ledger", error);
    return res.status(500).json({ error: "Failed to load job ledger" });
  }
}

If this route is in the App Router (app/api/jobs/recent/route.ts), add:

export const runtime = 'nodejs';

to keep it off Edge (which can magnify these module boundary issues).


---

2) Make sure client UI never imports server code

Any React component or file with "use client" must not import from:

@/lib/server/*

your Prisma client

authz/auth server helpers


Client UI should fetch via /api/... or import pure shared types/helpers only.

If you have a component like AdminJobsCard.tsx that accidentally does:

// ❌ DON'T:
import { listJobs } from '@/lib/db/job-ledger';

replace it with an API fetch:

// ✅ DO:
const { data } = useSWR('/api/admin/jobs?limit=50', (u) => fetch(u).then(r => r.json()));


---

3) Add guardrails so this doesn’t regress

A) ESLint rule to forbid importing server code in client files

.eslintrc.cjs

module.exports = {
  rules: {
    'no-restricted-imports': ['error', {
      patterns: ['@/lib/server/*']  // block server-only in any module
    }]
  }
};

If you want to be stricter, detect "use client" files specifically and fail if they import @/lib/server/* (we can share a tiny checker script if you want).

B) Keep server imports out of umbrella barrels

Don’t re-export lib/server/* from lib/index.ts. That makes it too easy for client code to import them accidentally.


---

4) Quick local verification

curl -i http://localhost:3000/api/jobs/recent → expect 200 with JSON list.

Load your Admin page: network request to /api/jobs/recent should return 200, and the “server-only” error should disappear from logs.

In Vercel, confirm route runs in Node runtime (if using App Router).



---

Why this fixes your 500s

The error comes from mixing server-only code into client graphs. By moving Prisma/Auth/AuthZ/DB calls under lib/server/* and pointing API routes there—while making sure no client component imports those modules—we restore a clean boundary. Adding ESLint enforce it going forward.


If you share the imports from @/lib/auth, @/lib/authz, and @/lib/db/job-ledger, I can call out the exact offending line, but the pattern above will resolve the class of issues immediately.