Absolutely — here’s a tight, action-oriented Investigation & Fix Spec to eliminate the server-only leak and prevent it from coming back. It’s broken into phases you can run in order, with concrete commands, code, and acceptance checks.


---

Phase 0 — Reproduce & Scope (15–20 min)

Goal: confirm where the error fires and capture module traces.

1. Reproduce locally with build logs



# from the frontend app
NEXT_RUNTIME_LOG=1 NODE_OPTIONS="--trace-uncaught" \
npm run build

Open the first stacktrace referencing node_modules/server-only/index.js.

In Next build output, look for “Module trace” (Next prints a chain of imports). Copy that path chain.


2. Runtime confirm on dev



npm run dev
curl -i http://localhost:3000/api/jobs/recent

If it errors, the route’s import graph still pulls a client bundle (or a “clientified” shared file).


Deliverable: a short note of the exact import chain leading to server-only.


---

Phase 1 — Static Hunt: find offenders (20–30 min)

Goal: list all places where client code can reach server-only or Node-only modules, including transitive via barrels.

1) Quick greps

# All 'server-only' sentinels
git grep -n "import 'server-only'"

# Any file marked client
git grep -n "^['\"]use client['\"]" -- '**/*.{ts,tsx}' > /tmp/client_files.txt

# Client files importing server-side packages directly (common sources)
git grep -n "from '@clerk/nextjs/server'" -- '**/*.{ts,tsx}'
git grep -n "from 'next/headers'"         -- '**/*.{ts,tsx}'
git grep -n "from 'fs'"                    -- '**/*.{ts,tsx}'
git grep -n "from 'path'"                  -- '**/*.{ts,tsx}'
git grep -n "from '@prisma/client'"        -- '**/*.{ts,tsx}'
git grep -n "from '@/lib/server/"          -- '**/*.{ts,tsx}'

2) Detect transitive leaks from barrels

# Any “index.ts” exporting server code from shared paths
git grep -n "export .* from '@/lib/server/" -- '**/index.ts'
git grep -n "export .* from './server/"     -- '**/index.ts'

3) One-off detector: client files importing server modules

Create tools/check-client-server-imports.mjs:

import fs from 'node:fs'; import path from 'node:path';
const ROOT = process.cwd();
const files = [];
function walk(d){ for (const e of fs.readdirSync(d,{withFileTypes:true})) {
  const p = path.join(d, e.name);
  if (e.isDirectory()) walk(p); else if (/\.(ts|tsx)$/.test(p)) files.push(p);
}}
walk(path.join(ROOT, 'frontend')); // adjust if needed

const clientFiles = files.filter(f=>{
  const s = fs.readFileSync(f,'utf8');
  return /(^|\n)['"]use client['"]/.test(s);
});
const offenders = [];
for (const f of clientFiles) {
  const s = fs.readFileSync(f,'utf8');
  if (/from ['"]@\/lib\/server\//.test(s) ||
      /from ['"]@clerk\/nextjs\/server['"]/.test(s) ||
      /from ['"]@prisma\/client['"]/.test(s) ||
      /from ['"]fs['"]/.test(s) || /from ['"]path['"]/.test(s)) {
    offenders.push(f);
  }
}
if (offenders.length) {
  console.error('Client files importing server code:\n' + offenders.join('\n'));
  process.exit(1);
}

Run:

node tools/check-client-server-imports.mjs

Deliverable: list of exact files to fix (direct or transitive).


---

Phase 2 — Boundary Refactor (server vs shared) (60–90 min)

Goal: enforce a hard boundary: server code lives under @/lib/server/*, client uses APIs or props, and shared types live under @/lib/shared/*.

1) Create explicit server entrypoints (if not already):

/lib/server/prisma.ts

import 'server-only';
import { PrismaClient } from '@prisma/client';
declare global { var __prisma__: PrismaClient | undefined }
export const prisma = global.__prisma__ ?? new PrismaClient();
if (process.env.NODE_ENV !== 'production') global.__prisma__ = prisma;

/lib/server/auth.ts (move Clerk server imports here only)

import 'server-only';
import { auth, currentUser } from '@clerk/nextjs/server';
// your authenticateApiRequest(...) implementation here

/lib/server/authz.ts

import 'server-only';
import { prisma } from './prisma';
export async function requireAccess(ctx:{orgId:string; role?:string}, resource:string, action:string) { /*…*/ }

/lib/server/job-ledger.ts

import 'server-only';
import { prisma } from './prisma';
export async function listJobs(orgId:string, kind?:string, limit=10){ /*…*/ }

2) Shared types/helpers only:

/lib/shared/types.ts

export type Role = 'OWNER'|'ADMIN'|'ANALYST'|'VIEWER'|'CLIENT';
export type JobRow = { id:string; kind:string; status:string; ref_id?:string|null; error_message?:string|null; created_at:string|Date; updated_at:string|Date; payload?:unknown };

3) API routes: import server modules only

Pages Router: pages/api/jobs/recent.ts

App Router: app/api/jobs/recent/route.ts + export const runtime = 'nodejs';


import { authenticateApiRequest } from '@/lib/server/auth';
import { requireAccess } from '@/lib/server/authz';
import { listJobs } from '@/lib/server/job-ledger';

4) Client components: never import server code

Replace any import { listJobs } from '@/lib/server/job-ledger' with fetch('/api/...') or SWR.

Ensure no component (file with 'use client') imports @clerk/nextjs/server, @/lib/server/*, @prisma/client, fs, path, next/headers, etc.


5) Kill transitive leaks

Remove any export * from '@/lib/server/*' in shared index.ts barrels.

If you need convenient imports, create two barrels:

lib/server/index.ts (server-only)

lib/shared/index.ts (client-safe)

Never re-export server modules from shared.



Deliverable: API handlers compile; client code compiles without server imports.


---

Phase 3 — Runtime Mode & Edge (10 min)

Goal: keep serverful code off the Edge runtime.

For App Router endpoints that use Prisma/Clerk server APIs: add


export const runtime = 'nodejs';

Verify no middleware.ts or edge functions import server modules.


Deliverable: curl to server routes succeeds locally and in preview.


---

Phase 4 — Guardrails (CI) (20–30 min)

Goal: prevent regressions.

1) ESLint rule

.eslintrc.cjs

module.exports = {
  rules: {
    'no-restricted-imports': ['error', {
      patterns: ['@/lib/server/*', '@clerk/nextjs/server', '@prisma/client', 'fs', 'path', 'next/headers']
    }]
  }
};

Then allow these only in:

pages/api/**

app/api/**

lib/server/**

workers/**


Use ESLint overrides if needed:

overrides: [
  {
    files: ['lib/server/**','pages/api/**','app/api/**','workers/**'],
    rules: { 'no-restricted-imports': 'off' }
  }
]

2) Add the detector to CI

# .github/workflows/verify.yml
- run: node tools/check-client-server-imports.mjs

Deliverable: CI fails if a client file imports server code.


---

Phase 5 — Verification & Rollout (15–20 min)

Local

npm run build
npm run start
curl -i http://localhost:3000/api/jobs/recent   # expect 200 + JSON

Preview/Prod

Deploy to preview.

Open Vercel logs for /api/jobs/recent.

✅ No “server-only” stacktrace.


Visit any UI page that previously errored; confirm network calls return 200.

If using App Router, confirm route page has runtime=nodejs property in Next logs.



---

Optional Deep Debug (if it persists)

Pinpoint offender via tree-shaking:

Temporarily remove all imports in the route; add them back one by one until the error reappears.


Webpack trace: run NEXT_DEBUG_FUNCTION_SIZE=1 npm run build (or next build --debug) to see module traces.

Search transitive barrels: any shared index.ts that re-exports server code will “clientify” it—remove those re-exports.



---

Acceptance Criteria

/api/jobs/recent returns 200 in prod; no server-only error lines in logs.

ESLint + CI detector prevent client→server imports.

Client components fetch from API or receive props; they do not import @/lib/server/* or Node-only libs.

App Router server routes that use Prisma/Clerk declare runtime='nodejs'.



---

If you paste the first 10 lines of imports for pages/app components that render your admin dashboard (and any barrels they import), I’ll call out the exact lines to change.


Yes — each of those forums contains valuable clarifications and recommendations that align closely with your issue, helping both diagnose and fix it. Here’s a breakdown of what each adds and how we can use the insights to improve your investigation and fix plan:


---

1) Next.js Issue #65652

From the GitHub issue “allow importing server-only modules in next.config.js. 
Key take-aways:

The error arises when a module with import "server-only" is pulled into a context that is treated as a Client Component (or otherwise bundled for the client).

Even in unexpected locations (like next.config.js or shared modules), if the module resolution path ends up in a client-bundle context, the guard triggers.

One comment says:

> “Error: This module cannot be imported from a Client Component module. It should only be used from a Server Component.” 



The issue is locked and the Next.js team indicates this is intentional by design: you must strictly isolate server-only modules.


How this helps you:

Confirms the root cause: server-only code (“@/lib/server/*” or modules that import server-only) must not be imported by anything in a client context.

Validates our refactor strategy: creating a lib/server/ folder, marking server-only modules there, and ensuring client code never touches them.

Highlights that even unexpected shared imports or config files could trigger the error — so we must scan all imports thoroughly.



---

2) StackOverflow question “Next.js 13 Server and Client Components Confusion” 

Key insights:

The explanation from the accepted answer includes:

> “You can use server-side stuff in server-sided components only … You can use client-side stuff in client-sided components only.” 
“Child components inherit the ‘side’ of execution … Once a component became client-sided, it’s no way to make any of its children server-only again.” 



Also clarifies that when a module marked for server execution ends up under a client parent (implicitly or via import), you’ll see errors.


How this helps you:

Reinforces the “component boundary” metaphor: server modules must live in server context; client modules in client context.

Helps you spot areas where you may have accidentally caused a server module to “leak” into a client context via import chaining.

Suggests verifying that components with "use client" or implicitly client-side are not importing server modules (even via shared barrels).



---

3) Jest Issue #13967: “This module cannot be imported from a Client Component module…” 

Though oriented toward tests rather than runtime, it confirms the same pattern:

The error surfaces when import "server-only" is present, and Jest (or client code) tries to import it in a context treated as client-side.

This shows that even test code triggers the same boundary rules.


How this helps you:

Confirms your testing suite might also be importing server-only modules and could fail — worth checking.

Suggests that you treat test imports the same as runtime imports: enforce that client-side tests don’t import server modules.



---

✅ Summary & Recommendations from these sources

Yes, these forums support the diagnostic—they point to the same structural rule you’re violating: server-only modules must not be imported from or touched by client components or anything client-side.

Use them to validate your plan:

Create a clear lib/server/ folder where modules import server-only and only server routes import them.

Create a lib/shared/ folder for pure types/utilities safe for both sides.

Ensure no component with "use client" or implicitly client context imports from lib/server/.

Use ESLint or CI guard to detect improper imports.


Also scan your test files and build config (e.g., next.config.js, any barrels) since the issue mention in the GitHub issue included modules like next.config.js.



---

If you like, I can pull direct quotes from each of those links and attach to your bug tracker or PR explanation so your team or Codex have nicely annotated references. Would that be helpful?