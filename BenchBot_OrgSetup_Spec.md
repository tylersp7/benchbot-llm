Perfect timing — here’s a **detailed implementation spec** for your new upload form upgrade to support **multi-organization tracking and data separation**, while staying secure and scalable with Clerk \+ Postgres/Supabase.

---

## **🧩 Feature: Multi-Organization Upload & Tracking**

### **Goal**

Allow users to:

1. Choose which **organization** they’re uploading CSV/report data for.  
2. Create a **new organization** inline (without leaving the page).  
3. Ensure uploaded data is linked via proper **foreign keys** for future analytics, forecasting, and segmentation.

---

## **🏗️ Architecture Overview**

### **1\. Database Additions**

#### **`organizations`**

| Column | Type | Notes |
| ----- | ----- | ----- |
| `id` | `uuid` | Primary key |
| `name` | `text` | Unique name |
| `created_at` | `timestamp` | Default `now()` |
| `owner_id` | `uuid` | Clerk user\_id of creator |
| `slug` | `text` | URL-safe name, unique |

#### **`organization_members`**

| Column | Type | Notes |
| ----- | ----- | ----- |
| `id` | `uuid` | PK |
| `organization_id` | `uuid` | FK → `organizations.id` |
| `user_id` | `uuid` | FK → Clerk `user.id` |
| `role` | `text` | ENUM: `ADMIN`, `MEMBER`, `VIEWER` |
| `joined_at` | `timestamp` | Default `now()` |

#### **Modify `reports` / `uploads`**

| Column | Type | Notes |
| ----- | ----- | ----- |
| `organization_id` | `uuid` | FK → `organizations.id` |
| `uploaded_by` | `uuid` | FK → Clerk `user.id` |

---

## **🧠 Logic & Flow**

### **1\. Fetch Available Orgs**

On page load:

const { userId } \= useAuth();  
const { data: orgs } \= useSWR(\`/api/orgs?user=${userId}\`, fetcher);

* Returns `{ id, name, role }[]`  
* Filters orgs where user is `ADMIN` or `MEMBER`.

### **2\. UI: Organization Selector**

#### **New Upload Form (React)**

\<Select value={selectedOrg} onValueChange={setSelectedOrg}\>  
  {orgs.map(org \=\> (  
    \<SelectItem key={org.id} value={org.id}\>  
      {org.name} ({org.role})  
    \</SelectItem\>  
  ))}  
  \<SelectItem value="new"\>➕ Add New Organization\</SelectItem\>  
\</Select\>

{selectedOrg \=== "new" && (  
  \<div className="flex gap-2 mt-2"\>  
    \<Input placeholder="New organization name" value={newOrg} onChange={e=\>setNewOrg(e.target.value)} /\>  
    \<Button onClick={createOrg}\>Create\</Button\>  
  \</div\>  
)}

#### **Create Org API**

`/api/orgs/create.ts`

export default async function handler(req,res){  
  const { name } \= req.body;  
  const user \= await authenticateApiRequest(req, \["ADMIN","OWNER"\]);  
  const org \= await prisma.organizations.create({  
    data: {  
      name,  
      slug: slugify(name),  
      owner\_id: user.userId,  
      members: { create: { user\_id: user.userId, role: "ADMIN" }}  
    }  
  });  
  res.status(200).json(org);  
}

### **3\. Upload Action**

When uploading CSV:

* Require selected `org_id`  
* Store `organization_id` with the upload record  
* Use `user.userId` as `uploaded_by`  
* Forecasts, analytics, and reports all use this `organization_id` to isolate data

### **4\. Authorization**

Use middleware / `requireAccess()` to verify:

await requireAccess({ userId, orgId }, "upload", "create");

Only members of that org can upload.

---

## **🧱 Backend Routes to Add**

| Route | Purpose | Method |
| ----- | ----- | ----- |
| `/api/orgs` | List orgs for user | `GET` |
| `/api/orgs/create` | Add org | `POST` |
| `/api/orgs/[id]/members` | List members | `GET` |
| `/api/orgs/[id]/uploads` | List org’s uploads | `GET` |

---

## **🔒 Security & Data Separation**

* Every upload is **scoped by `organization_id`**.  
* Forecasts and reports join data via this FK.  
* Org admins can invite or remove members via the `organization_members` table (future spec).  
* When fetching data, all queries include `WHERE organization_id = ?`.

---

## **📊 UX Notes**

* Dropdown dynamically updates after adding new org.  
* Store `selectedOrg` in local storage for smoother UX (“last used org”).  
* Disabled upload button until an org is selected.  
* Show org name and logo on final report pages for clarity.

---

## **🧩 Future Enhancements**

* Invite system (via Clerk Organizations API or custom invite table).  
* Role management UI (ADMIN, MEMBER).  
* Shared analytics dashboard filtered by org.  
* Export filters by org and date range.

---

Would you like me to follow this with the **database migration spec** (SQL / Prisma schema changes) next, so you can plug it right into Supabase?

Awesome—here’s a plug-and-play migration \+ schema \+ API spec to add **multi-organization** support for uploads/reports using Supabase/Postgres (with Prisma) and Clerk. It includes: SQL migrations, Prisma models, RLS (if you’re using Supabase), backfill steps, API contracts, and a short QA checklist.

---

# **0\) Assumptions (adjust names if yours differ)**

* Existing tables: `uploads`, `reports` (and possibly `facts_*` you join to reports).  
* User IDs are Clerk ids (string).  
* You want strict org scoping for all data.

---

# **1\) SQL Migrations (Supabase/Postgres)**

## **1.1 Core org tables**

\-- 001\_orgs.sql  
create table if not exists organizations (  
  id uuid primary key default gen\_random\_uuid(),  
  name text not null unique,  
  slug text not null unique,  
  owner\_id text not null,                \-- Clerk user id  
  created\_at timestamptz not null default now()  
);

create table if not exists organization\_members (  
  id uuid primary key default gen\_random\_uuid(),  
  organization\_id uuid not null references organizations(id) on delete cascade,  
  user\_id text not null,                 \-- Clerk user id  
  role text not null check (role in ('OWNER','ADMIN','MEMBER','VIEWER')),  
  joined\_at timestamptz not null default now(),  
  unique (organization\_id, user\_id)  
);

create index if not exists idx\_org\_members\_org on organization\_members(organization\_id);  
create index if not exists idx\_org\_members\_user on organization\_members(user\_id);

## **1.2 Add org linkage to your data**

\-- 002\_org\_fk.sql  
alter table if exists uploads  
  add column if not exists organization\_id uuid,  
  add column if not exists uploaded\_by text;

alter table if exists reports  
  add column if not exists organization\_id uuid;

\-- add FKs (nullable until backfill done)  
alter table uploads  
  add constraint uploads\_org\_fk foreign key (organization\_id) references organizations(id) on delete cascade;

alter table reports  
  add constraint reports\_org\_fk foreign key (organization\_id) references organizations(id) on delete cascade;

create index if not exists idx\_uploads\_org on uploads(organization\_id);  
create index if not exists idx\_reports\_org on reports(organization\_id);

## **1.3 Optional: ensure future tables are org-scoped**

Add `organization_id uuid not null references organizations(id)` to any table that must be partitioned by org (e.g., `facts_daily`, `forecast_runs`, `ext_signals`, etc.). Create matching indexes.

---

# **2\) Prisma Schema (models & relations)**

Update `schema.prisma` and run `prisma migrate dev` (local) then `prisma migrate deploy` (prod).

model Organization {  
  id        String   @id @default(uuid())  
  name      String   @unique  
  slug      String   @unique  
  ownerId   String  
  createdAt DateTime @default(now())

  members   OrganizationMember\[\]  
  uploads   Upload\[\]  
  reports   Report\[\]  
}

model OrganizationMember {  
  id             String       @id @default(uuid())  
  organizationId String  
  userId         String  
  role           OrgRole  
  joinedAt       DateTime     @default(now())

  organization   Organization @relation(fields: \[organizationId\], references: \[id\], onDelete: Cascade)

  @@unique(\[organizationId, userId\])  
  @@index(\[organizationId\])  
  @@index(\[userId\])  
}

enum OrgRole {  
  OWNER  
  ADMIN  
  MEMBER  
  VIEWER  
}

model Upload {  
  id              String        @id @default(uuid())  
  filename        String  
  bytes           Int  
  rows            Int?  
  createdAt       DateTime      @default(now())  
  // NEW:  
  organizationId  String?  
  uploadedBy      String?       // Clerk user id

  organization    Organization? @relation(fields: \[organizationId\], references: \[id\], onDelete: Cascade)  
}

model Report {  
  id              String        @id @default(uuid())  
  title           String?  
  createdAt       DateTime      @default(now())  
  // existing fields...  
  // NEW:  
  organizationId  String?

  organization    Organization? @relation(fields: \[organizationId\], references: \[id\], onDelete: Cascade)  
}

Repeat the `organizationId` pattern on any other domain tables you want strictly scoped.

---

# **3\) Supabase RLS (Row-Level Security) — optional but recommended**

Enable RLS and add policies that allow:

* Org members to read/write rows for their org.  
* Owners/Admins to manage org/membership.

\-- 003\_rls.sql  
alter table organizations enable row level security;  
alter table organization\_members enable row level security;  
alter table uploads enable row level security;  
alter table reports enable row level security;

\-- Helper: assumes you inject 'x-user-id' and 'x-org-id' in JWT or pg settings  
create or replace function is\_org\_member(org uuid, uid text) returns boolean language sql stable as $$  
  select exists (  
    select 1 from organization\_members  
    where organization\_id \= org and user\_id \= uid  
  );  
$$;

\-- Organizations: members can select; owner can update  
create policy org\_select on organizations  
  for select using (is\_org\_member(id, current\_setting('request.jwt.claims', true)::json-\>\>'sub'));

create policy org\_insert on organizations  
  for insert with check (true); \-- allow create; app logic sets owner

create policy org\_update on organizations  
  for update using (  
    owner\_id \= current\_setting('request.jwt.claims', true)::json-\>\>'sub'  
  );

\-- Organization members table (read only to members; write restricted by app)  
create policy org\_members\_select on organization\_members  
  for select using (is\_org\_member(organization\_id, current\_setting('request.jwt.claims', true)::json-\>\>'sub'));

\-- Uploads policy: org members can select/insert their org  
create policy uploads\_rw on uploads  
  for all using (  
    organization\_id is not null  
    and is\_org\_member(organization\_id, current\_setting('request.jwt.claims', true)::json-\>\>'sub')  
  )  
  with check (  
    organization\_id is not null  
    and is\_org\_member(organization\_id, current\_setting('request.jwt.claims', true)::json-\>\>'sub')  
  );

\-- Reports policy: same  
create policy reports\_rw on reports  
  for all using (  
    organization\_id is not null  
    and is\_org\_member(organization\_id, current\_setting('request.jwt.claims', true)::json-\>\>'sub')  
  )  
  with check (  
    organization\_id is not null  
    and is\_org\_member(organization\_id, current\_setting('request.jwt.claims', true)::json-\>\>'sub')  
  );

If you don’t use JWT claims to pass user/org, you can set them per request in the API layer via `SET LOCAL`.

---

# **4\) Backfill plan (no downtime)**

1. **Create a “Personal Org”** for each existing uploader (or a single default org for your team).

\-- 004\_backfill.sql  
\-- Example: single default org first (adjust if per-user)  
insert into organizations (id, name, slug, owner\_id)  
values (gen\_random\_uuid(), 'Default Org', 'default-org', 'system')  
on conflict do nothing;

\-- Add your team as members (OWNER/ADMIN)  
\-- insert into organization\_members ...

\-- Temporarily set all NULL org rows to the default  
update uploads set organization\_id \= (select id from organizations where slug='default-org')  
where organization\_id is null;

update reports set organization\_id \= (select id from organizations where slug='default-org')  
where organization\_id is null;

2. **Flip NOT NULL** (when ready and backfilled).

alter table uploads alter column organization\_id set not null;  
alter table reports alter column organization\_id set not null;

---

# **5\) API contracts (minimal)**

## **5.1 List user orgs**

`GET /api/orgs`

200 {  
  "orgs": \[  
    { "id": "uuid", "name": "Acme", "slug": "acme", "role": "ADMIN" }  
  \]  
}

## **5.2 Create org**

`POST /api/orgs`

body: { "name": "New Co" }  
200 { "id":"uuid", "name":"New Co", "slug":"new-co" }

## **5.3 Use `organization_id` on upload**

`POST /api/uploads`

* form data: `organization_id` \+ file  
* server ensures the user is a member:

await requireAccess(ctx, 'upload', 'create', { orgId });

---

# **6\) Server code sketches**

## **6.1 AuthZ helpers (server-only)**

// lib/server/authz.ts  
import 'server-only';  
import { prisma } from './prisma';

export async function assertOrgMember(orgId: string, userId: string) {  
  const ok \= await prisma.organizationMember.findFirst({ where: { organizationId: orgId, userId }});  
  if (\!ok) throw new Error('Forbidden');  
}

export async function createOrg({ name, ownerId }:{ name:string; ownerId:string }) {  
  const slug \= name.trim().toLowerCase().replace(/\[^a-z0-9\]+/g,'-').replace(/(^-|-$)/g,'');  
  const org \= await prisma.organization.create({  
    data: {  
      name, slug, ownerId,  
      members: { create: { userId: ownerId, role: 'OWNER' } }  
    },  
    include: { members: true }  
  });  
  return org;  
}

## **6.2 API handlers (Pages Router example)**

// pages/api/orgs/index.ts  
import { authenticateApiRequest } from '@/lib/server/auth';  
import { prisma } from '@/lib/server/prisma';

export default async function handler(req, res) {  
  const { userId } \= await authenticateApiRequest(req, \['VIEWER','MEMBER','ADMIN','OWNER'\]);  
  if (req.method \=== 'GET') {  
    const rows \= await prisma.organizationMember.findMany({  
      where: { userId },  
      include: { organization: true }  
    });  
    const orgs \= rows.map(r \=\> ({ id: r.organizationId, name: r.organization.name, slug: r.organization.slug, role: r.role }));  
    return res.status(200).json({ orgs });  
  }  
  if (req.method \=== 'POST') {  
    const { name } \= req.body ?? {};  
    if (\!name?.trim()) return res.status(400).json({ error: 'name required' });  
    const org \= await prisma.organization.create({  
      data: {  
        name,  
        slug: name.trim().toLowerCase().replace(/\[^a-z0-9\]+/g,'-').replace(/(^-|-$)/g,''),  
        ownerId: userId,  
        members: { create: { userId, role: 'OWNER' } }  
      }  
    });  
    return res.status(200).json(org);  
  }  
  res.setHeader('Allow','GET,POST'); res.status(405).end();  
}

---

# **7\) Frontend (selector \+ create-inline)**

* Replace free-text “Organization Name” with:  
  * **Select** of user’s orgs.  
  * **Add new** inline row (POST `/api/orgs`), then set the returned id as selected.  
* Disable **Upload** button until `organization_id` chosen.  
* Persist last selected org in localStorage for convenience.

---

# **8\) Tests & QA checklist**

* **Unit (server):**

  * `createOrg()` slugs correctly; owner gets `OWNER` membership.  
  * `assertOrgMember()` denies non-members.  
* **Integration:**

  * `GET /api/orgs` returns only orgs the user belongs to.  
  * `POST /api/orgs` creates org \+ OWNER membership.  
  * `POST /api/uploads` with a non-member `organization_id` ⇒ 403\.  
* **RLS (if Supabase):**

  * With JWT for user A in org X, `select * from uploads where organization_id = X` succeeds; for org Y fails.  
* **Backfill:**

  * After running backfill, `uploads.organization_id` and `reports.organization_id` are non-null; queries by org return expected rows.  
* **UI smoke:**

  * Dropdown lists orgs; create new → appears immediately; upload enforces selection.

---

# **9\) Rollout plan**

1. Deploy migrations to staging.  
2. Run backfill script (temporary default org or per-user personal orgs).  
3. Flip **NOT NULL** when backfill complete.  
4. Release UI change (selector \+ inline create).  
5. Add an admin page to manage org members later (optional).

---

If you want, I can tailor the SQL/Prisma to exactly match your table/column names (e.g., your current `uploads`/`reports` schemas) and include a tiny **data migration script** that creates “Personal Org” entries per existing `uploaded_by` automatically.

