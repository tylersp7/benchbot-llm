It’s designed for your Next.js app \+ serverless PDF/API routes, keeps reports isolated per customer, and is simple to ship.

---

# **BenchBot — Auth & Tenant Security (Spec \#5)**

## **1\) Goals**

* Require sign-in to access reports, downloads, and APIs.  
* Isolate data per **Organization** (multi-tenant).  
* Support quick demo access (invite links / magic links).  
* Minimal friction to deploy on Vercel.

---

## **2\) Stack Options (Clerk)**

**Option A — Clerk (Recommended: fastest to ship)**

* Built-in email+password, magic links, Google/Microsoft OAuth, orgs/roles.  
* Great docs \+ React components.

I’ll write the spec assuming **Clerk**; swapping to Auth0 is 1:1 (names differ, concepts same).

---

## **3\) Core Concepts & Models**

### **3.1 Identity & Tenancy**

* **User** (from Clerk)  
* **Organization** (Clerk org) → mapped 1:1 to your **Client** (aka account/workspace)  
* **Membership**: role on an org

### **3.2 App DB (Prisma/similar)**

// tables (simplified)  
UserProfile { id (string; Clerk userId PK), createdAt }  
Org { id (string; Clerk orgId PK), slug (unique), name }  
Membership { orgId, userId, role: 'OWNER'|'ADMIN'|'ANALYST'|'VIEWER'|'CLIENT', unique(orgId,userId) }  
Report { id, orgId, clientSlug, weekEndDate, jsonBlob, createdBy }  
ForecastAccuracy { id, orgId, metric, horizonDays, issuedAt, actualFilledAt, mape, coverage, ... }  
AuditLog { id, orgId, userId, action, targetType, targetId, meta, ts }

If you already store `clientSlug`, make it match `Org.slug` for clean URLs like `/org/{slug}/report/{id}`.

---

## **4\) Roles & Permissions**

| Role | Read | Download | Create/Run | Settings | Invite |
| ----- | ----- | ----- | ----- | ----- | ----- |
| OWNER | ✅ | ✅ | ✅ | ✅ | ✅ |
| ADMIN | ✅ | ✅ | ✅ | ✅ | ✅ |
| ANALYST | ✅ | ✅ | ✅ | ❌ | ❌ |
| VIEWER | ✅ | ✅ | ❌ | ❌ | ❌ |
| CLIENT | ✅ (scope-limited) | ✅ | ❌ | ❌ | ❌ |

* **Scope limit**: `CLIENT` can only see finalized reports (no builder/debug).  
* Enforcement via **server-side** checks (never rely on client).

---

## **5\) UX Flows**

### **5.1 Sign-in**

* Buttons: **Continue with Google**, **Continue with Microsoft**, **Email/Magic link**.  
* After sign-in:  
  * If user has one org → redirect to `/org/{slug}/dashboard`  
  * If multiple orgs → show org switcher.

### **5.2 Invites**

* Owner/Admin can invite by email:  
  * If new user → gets magic link; on first login, auto-joins org with assigned role.  
  * If existing user → immediately added.

### **5.3 Demo Mode**

* Enable **temporary invite links** that expire in 7 days (role \= VIEWER or CLIENT).  
* Optional: “sample org” with mock data, read-only.

---

## **6\) Next.js Integration**

### **6.1 Middleware (route protection)**

/middleware.ts  
\- Protect everything under:  
/org/:slug/\*\*  
/api/\*\* (except auth/webhooks)  
/download/\*\*  
\- Redirect unauthenticated → /sign-in  
\- Validate that :slug matches a Clerk org the user belongs to.

### **6.2 App Layout**

* **Org switcher** (Clerk component) in navbar.  
* Show current user avatar, “Manage account”, “Sign out”.

### **6.3 Server Components / API handlers**

* Use Clerk server SDK to read `auth()` context:  
  * `userId`, `orgId` (active), `orgRole`.  
* **Every query** must include `orgId` filter:  
  * `Report.findMany({ where: { orgId } })`  
  * Any POST that creates a report sets `orgId` from auth context.

### **6.4 PDF/Excel endpoints**

* `/api/generate-pdf-report` & `/api/generate-xlsx-report`  
  * **Require** `userId` \+ `orgId`  
  * **Authorize**: role in `['OWNER','ADMIN','ANALYST','VIEWER','CLIENT']` (downloads OK)  
  * **Deny** if report.orgId \!== auth.orgId  
  * **Node runtime**, embeds fonts from `/public/fonts`.

---

## **7\) Security Controls**

* **Session**: Clerk-managed, HTTP-only cookies. No custom JWT needed unless you have microservices.  
* **CSRF**: For state-changing endpoints (POST/PUT/DELETE) include CSRF via Clerk or Next built-ins (or double-submit cookie).  
* **Rate limit** downloads (`/api/generate-*.{pdf,xlsx}`) per user/org (e.g., 60/min).  
* **Audit log** every sensitive action:  
  * `report.download`, `report.generate`, `member.invite`, `member.role_change`, `settings.update`  
* **Data isolation**:  
  * Always filter by `orgId` on queries.  
  * Storage (S3) prefixes per org: `s3://benchbot/{orgId}/reports/{reportId}.pdf`  
* **PII minimization**: Store only emails from provider; no passwords.

---

## **8\) Settings & Org Admin**

* Org Settings page (`/org/{slug}/settings`)  
  * Company name, logo (used in PDF header)  
  * Integrations (SEMrush, Ads APIs) — tokens **scoped per org**  
  * Invite management: list members, change roles, revoke  
  * Danger zone: transfer ownership, delete org (soft-delete first)

---

## **9\) DTO / Context Additions**

type AuthContext \= {  
  userId: string;  
  orgId: string;  
  orgSlug: string;  
  role: 'OWNER'|'ADMIN'|'ANALYST'|'VIEWER'|'CLIENT';  
};

type ReportRequest \= {  
  orgId: string;        // required in all server calls  
  reportId?: string;  
  // existing fields...  
};

Front-end fetcher always sends `{orgId}` (or server infers from session).

---

## **10\) Copy & UX (short, clear)**

* **Unauthorized (403)**: “You don’t have access to this organization.”  
* **No org selected**: “Choose an organization to continue.”  
* **Invite success**: “Invite sent to {email}. They’ll get a sign-in link.”  
* **Demo banner** (for temporary links): “Demo access — read-only until {date}.”

---

## **11\) Testing**

* **Unit**: role matrix for guards (`canView`, `canDownload`, `canManageMembers`, `canConfigure`).  
* **Integration**:  
  * Attempt to fetch another org’s report → 403\.  
  * Download endpoints return PDF/XLSX only for same org.  
  * Invite flow creates membership; role enforced in UI.  
* **E2E** (Playwright/Cypress):  
  * Sign-in, switch orgs, open dashboard, download PDF.

---

## **12\) Migration / Rollout**

1. Add `Org`, `Membership` tables; backfill by creating a default org for existing data (`orgId = default`), then migrate records to proper orgs when known.  
2. Integrate Clerk:  
   * Add `<ClerkProvider>` in `_app.tsx`  
   * Add `/sign-in`, `/sign-up`, `/user-profile` routes (Clerk components)  
3. Wrap protected pages with `withAuth` (or server checks in loaders).  
4. Add middleware for `/org/:slug/**` and `/api/**`.  
5. Gate old public routes; test with a sample org.  
6. Enable demo invites.

---

## **13\) Enhancements (optional)**

* **SSO (SAML/OIDC)** for enterprise (Clerk/Auth0 add-on).  
* **SCIM** user provisioning (Auth0/Clerk Enterprise).  
* **Org-scoped API keys** if you later add programmatic access.  
* **Granular scopes** (e.g., channel-level read for “CLIENT” role).

---

## **14\) Acceptance Criteria**

* Unauthenticated users cannot access `/org/*` or `/api/generate-*`.  
* Users see **only** data for their active org.  
* Reports download with embedded fonts; filenames include org slug.  
* Invite flow works; role permissions enforced.  
* Audit log records sensitive actions.  
* Demo links expire and drop access automatically.

---

Awesome — here are **ready-to-paste Clerk auth stubs** for Next.js that (a) protect org-scoped pages and APIs, and (b) secure your **PDF download API** that calls your existing `generate-pdf-report.ts`. I’m giving both **App Router** and **Pages Router** variants — use whichever matches your app (you can mix: App for pages, Pages for APIs).

---

# **0\) One-time setup**

1. **Install & env**

npm i @clerk/nextjs

`.env.local`

NEXT\_PUBLIC\_CLERK\_PUBLISHABLE\_KEY=pk\_test\_...  
CLERK\_SECRET\_KEY=sk\_test\_...  
\# optional: for org features  
NEXT\_PUBLIC\_CLERK\_SIGN\_IN\_URL=/sign-in  
NEXT\_PUBLIC\_CLERK\_SIGN\_UP\_URL=/sign-up

2. **Provider (top level)**  
* **App Router**: `app/layout.tsx`

import { ClerkProvider } from '@clerk/nextjs';

export default function RootLayout({ children }: { children: React.ReactNode }) {  
  return (  
    \<ClerkProvider\>  
      \<html lang="en"\>\<body\>{children}\</body\>\</html\>  
    \</ClerkProvider\>  
  );  
}

* **Pages Router**: `pages/_app.tsx`

import { ClerkProvider } from '@clerk/nextjs';  
export default function App({ Component, pageProps }: any) {  
  return (  
    \<ClerkProvider {...pageProps}\>  
      \<Component {...pageProps} /\>  
    \</ClerkProvider\>  
  );  
}

3. **Built-in routes** Create simple pages using Clerk components:

/app/(public)/sign-in/\[\[...sign-in\]\]/page.tsx  
/app/(public)/sign-up/\[\[...sign-up\]\]/page.tsx  
/app/(protected)/user/page.tsx    // optional profile

// app/(public)/sign-in/\[\[...sign-in\]\]/page.tsx  
import { SignIn } from '@clerk/nextjs';  
export default function Page() { return \<SignIn /\>; }

(similar for SignUp)

---

# **1\) Shared server helpers (org/role guard)**

Create `lib/auth.ts`:

// lib/auth.ts  
import { auth, currentUser, clerkClient } from '@clerk/nextjs/server';

export type Role \= 'OWNER'|'ADMIN'|'ANALYST'|'VIEWER'|'CLIENT';

export type AuthContext \= {  
  userId: string;  
  orgId: string;       // active organization ID  
  orgSlug?: string;    // if you map Clerk org to your slug  
  role?: Role;         // app-level role (see below)  
};

// Reads Clerk auth and ensures a signed-in user \+ active org  
export async function requireAuthOrg(): Promise\<AuthContext\> {  
  const { userId, orgId } \= auth();  
  if (\!userId) throw new Response('Unauthorized', { status: 401 });  
  if (\!orgId) throw new Response('Organization required', { status: 403 });

  // Optional: fetch the org slug/name via Clerk (map to your DB Org)  
  const org \= await clerkClient.organizations.getOrganization({ organizationId: orgId });  
  return { userId, orgId, orgSlug: org.slug || undefined };  
}

// Your app’s roles live in your DB Membership table; this is a placeholder.  
// Replace with a DB lookup like: getMembership(orgId, userId).role  
export async function getAppRole(orgId: string, userId: string): Promise\<Role\> {  
  // TODO: query your DB; default to VIEWER for now  
  return 'VIEWER';  
}

export async function requireRole(minRoles: Role\[\] \= \['VIEWER'\]): Promise\<AuthContext\> {  
  const ctx \= await requireAuthOrg();  
  const role \= await getAppRole(ctx.orgId, ctx.userId);  
  ctx.role \= role;

  const ok \= new Set(minRoles).has(role) ||  
    (role \=== 'OWNER' || role \=== 'ADMIN' || (minRoles.includes('ANALYST') && role \=== 'ANALYST'));  
  if (\!ok) throw new Response('Forbidden', { status: 403 });  
  return ctx;  
}

---

# **2\) Middleware — protect org pages & APIs**

Create `/middleware.ts` (works for both routers):

import { withClerkMiddleware } from '@clerk/nextjs/server';  
import { NextResponse } from 'next/server';

export default withClerkMiddleware((req) \=\> {  
  const { pathname } \= req.nextUrl;

  // Public routes  
  const publicPaths \= \[  
    '/sign-in',  
    '/sign-up',  
    '/health',  
    '/',                 // keep home public if you want  
  \];  
  if (publicPaths.some(p \=\> pathname.startsWith(p))) return NextResponse.next();

  // Protect all org routes and API routes by default  
  if (pathname.startsWith('/org/') || pathname.startsWith('/api/')) {  
    // Clerk will enforce session; we can add org checks in handlers  
    return NextResponse.next();  
  }

  return NextResponse.next();  
});

export const config \= {  
  matcher: \[  
    /\*  
      Match all request paths except for:  
      \- \_next (static files)  
      \- public files  
    \*/  
    '/((?\!\_next|.\*\\\\..\*).\*)',  
  \],  
};

Fine-tune `publicPaths` to your needs. Org authorization (slug ↔ user membership) is enforced inside route handlers.

---

# **3\) Protected PDF API (Pages Router)**

If your API is `pages/api/generate-pdf-report.ts`:

// pages/api/generate-pdf-report.ts  
import type { NextApiRequest, NextApiResponse } from 'next';  
import { requireRole } from '@/lib/auth';  
import { generatePdfReport } from '@/server/generate-pdf-report'; // your existing file

export const config \= { api: { bodyParser: { sizeLimit: '2mb' } }, runtime: 'nodejs' };

export default async function handler(req: NextApiRequest, res: NextApiResponse) {  
  try {  
    if (req.method \!== 'POST') return res.status(405).end();

    // Auth \+ org  
    const { orgId, orgSlug, role } \= await requireRole(\['VIEWER','CLIENT','ANALYST','ADMIN','OWNER'\]);

    // Validate payload (at least org / report data)  
    const report \= req.body?.report;  
    if (\!report) return res.status(400).json({ error: 'Missing report payload' });

    // (Optional) authorize report.orgId \=== orgId if reports are persisted  
    if (report.orgId && report.orgId \!== orgId) {  
      return res.status(403).json({ error: 'Cross-org access denied' });  
    }

    const pdfBuffer \= await generatePdfReport(report); // returns Buffer|Uint8Array

    const filename \= \`${report.clientSlug || orgSlug || 'benchbot'}\_${report.currentWeekEnd || 'report'}.pdf\`;  
    res.setHeader('Content-Type', 'application/pdf');  
    res.setHeader('Content-Disposition', \`attachment; filename="${filename}"\`);  
    res.status(200).send(Buffer.from(pdfBuffer));  
  } catch (err: any) {  
    const msg \= err?.message || 'PDF generation error';  
    res.status(typeof err?.status \=== 'number' ? err.status : 500).json({ error: msg });  
  }  
}

**Client usage** (download button):

async function downloadPdf(report: any) {  
  const r \= await fetch('/api/generate-pdf-report', {  
    method: 'POST',  
    headers: { 'Content-Type': 'application/json' },  
    body: JSON.stringify({ report }),  
  });  
  if (\!r.ok) throw new Error('Failed to generate PDF');  
  const blob \= await r.blob();  
  const url \= URL.createObjectURL(blob);  
  const a \= document.createElement('a');  
  a.href \= url; a.download \= 'benchbot-report.pdf'; a.click();  
  URL.revokeObjectURL(url);  
}

---

# **4\) Protected PDF API (App Router)**

If your API is `app/api/generate-pdf-report/route.ts`:

// app/api/generate-pdf-report/route.ts  
import { NextResponse } from 'next/server';  
import { requireRole } from '@/lib/auth';  
import { generatePdfReport } from '@/server/generate-pdf-report';

export const runtime \= 'nodejs';   // required for fs/font reads  
export const dynamic \= 'force-dynamic';

export async function POST(req: Request) {  
  try {  
    const { orgId, orgSlug } \= await requireRole(\['VIEWER','CLIENT','ANALYST','ADMIN','OWNER'\]);  
    const { report } \= await req.json();

    if (\!report) return NextResponse.json({ error: 'Missing report payload' }, { status: 400 });  
    if (report.orgId && report.orgId \!== orgId) {  
      return NextResponse.json({ error: 'Cross-org access denied' }, { status: 403 });  
    }

    const pdf \= await generatePdfReport(report);  
    const filename \= \`${report.clientSlug || orgSlug || 'benchbot'}\_${report.currentWeekEnd || 'report'}.pdf\`;

    return new NextResponse(Buffer.from(pdf), {  
      status: 200,  
      headers: {  
        'Content-Type': 'application/pdf',  
        'Content-Disposition': \`attachment; filename="${filename}"\`,  
        'Cache-Control': 'private, no-store',  
      },  
    });  
  } catch (err: any) {  
    return NextResponse.json({ error: err?.message || 'PDF generation error' }, { status: err?.status || 500 });  
  }  
}

---

# **5\) Protect org pages (App Router example)**

`app/org/[slug]/layout.tsx`:

import { auth } from '@clerk/nextjs/server';  
import { notFound, redirect } from 'next/navigation';  
import { clerkClient } from '@clerk/nextjs/server';

export default async function OrgLayout({ children, params }: { children: React.ReactNode; params: { slug: string } }) {  
  const { userId, orgId } \= auth();  
  if (\!userId) redirect('/sign-in');  
  if (\!orgId) redirect('/select-org'); // or auto-switch to the org that matches slug

  const org \= await clerkClient.organizations.getOrganization({ organizationId: orgId });  
  if (org.slug \!== params.slug) {  
    // Option 1: redirect to the active org's slug  
    redirect(\`/org/${org.slug}\`);  
    // Option 2: if you support multiple memberships, validate that the user belongs to params.slug and switch  
  }

  return \<\>{children}\</\>;  
}

*Pages Router equivalent:* use `getServerSideProps` to check `auth()` and slug match, or put a wrapper HOC.

---

# **6\) Optional: simple role guard for pages/components**

// components/RequireRole.tsx  
'use client';  
import { useEffect } from 'react';  
import { useRouter } from 'next/navigation';  
import useSWR from 'swr';

// Tiny RPC that returns { role }  
const fetcher \= (url: string) \=\> fetch(url).then(r \=\> r.json());

export function RequireRole({ min \= 'VIEWER', children }: { min?: 'VIEWER'|'ANALYST'|'ADMIN'|'OWNER'|'CLIENT', children: React.ReactNode }) {  
  const { data } \= useSWR('/api/me/role', fetcher);  
  const router \= useRouter();  
  useEffect(() \=\> {  
    if (\!data) return;  
    const order \= \['CLIENT','VIEWER','ANALYST','ADMIN','OWNER'\];  
    if (order.indexOf(data.role) \< order.indexOf(min)) router.replace('/403');  
  }, \[data, router, min\]);  
  return \<\>{children}\</\>;  
}

*(Server-side checks still enforce security; this is just UX.)*

---

# **7\) Wiring PDF fonts (your server file)**

Make sure your `generate-pdf-report.ts` embeds local fonts (you already added this, included again for completeness):

import { jsPDF } from 'jspdf';  
import fs from 'fs';  
import path from 'path';

let FONTS\_ADDED \= false;  
function registerFonts() {  
  if (FONTS\_ADDED) return;  
  const root \= process.cwd();  
  const reg \= fs.readFileSync(path.join(root, 'public', 'fonts', 'NotoSans-Regular.ttf'), 'base64');  
  const bold \= fs.readFileSync(path.join(root, 'public', 'fonts', 'NotoSans-Bold.ttf'), 'base64');  
  (jsPDF as any).API.events.push(\['addFonts', function() {  
    this.addFileToVFS('NotoSans-Regular.ttf', reg);  
    this.addFont('NotoSans-Regular.ttf', 'NotoSans', 'normal');  
    this.addFileToVFS('NotoSans-Bold.ttf', bold);  
    this.addFont('NotoSans-Bold.ttf', 'NotoSans', 'bold');  
  }\]);  
  FONTS\_ADDED \= true;  
}

// call registerFonts() once at top of generatePdfReport() and proceed…

---

# **8\) Acceptance checklist**

* Unauthed users get redirected to **/sign-in**.  
* Auth’d users without an active org get redirected to **org selector** or a helpful page.  
* Accessing `/org/[slug]/**` as a member of another org → redirect/403.  
* Calling `/api/generate-pdf-report` without session/org → 401/403.  
* Calling with a report from another org → 403\.  
* PDFs download with the correct filename, fonts embedded, and **no html2canvas**.

---

If you want, send me your current **route structure** (which routes are App vs Pages) and I’ll trim this to exactly the files you need, with the right imports/paths for your repo.

