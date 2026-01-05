# BenchBot Authentication & Multi-Tenancy Setup Guide

**Spec #5 Implementation Guide** - Authentication, Organizations, and Role-Based Access Control

This guide walks you through setting up Clerk authentication with multi-tenancy for BenchBot.

---

## Table of Contents

1. [Overview](#overview)
2. [Prerequisites](#prerequisites)
3. [Clerk Dashboard Setup](#clerk-dashboard-setup)
4. [Environment Configuration](#environment-configuration)
5. [Local Development Setup](#local-development-setup)
6. [Vercel Deployment](#vercel-deployment)
7. [Testing Authentication](#testing-authentication)
8. [Troubleshooting](#troubleshooting)
9. [Next Steps (Phase 3+)](#next-steps-phase-3)

---

## Overview

### What's Implemented (MVP - Phase 1 & 2)

✅ **Core Authentication**

- Sign-in / Sign-up pages with Clerk UI
- Email + password authentication
- OAuth providers (Google, Microsoft)
- Magic link support
- Session management with HTTP-only cookies

✅ **Multi-Tenancy Foundation**

- Organization-based data isolation
- Org switcher component
- Middleware-level route protection
- Server-side org validation

✅ **Role-Based Access Control (RBAC)**

- 5 role hierarchy: OWNER > ADMIN > ANALYST > VIEWER > CLIENT
- Permission matrix (canView, canDownload, canCreate, etc.)
- Server-side role validation
- Audit logging framework

✅ **Secured API Routes**

- PDF download with auth (`/api/generate-pdf-report`)
- Excel download with auth (`/api/generate-report-xlsx`)
- Org-scoped request validation
- Download audit logging

✅ **Database-Driven Authorization** (NEW)

- DB-driven authorization policies (`auth_policies` table)
- Persistent audit logging (`audit_log` table)
- Feature flag controlled rollout (`AUTH_DB_POLICIES`)
- Inline permission fallback when DB unavailable
- 5-minute policy caching to prevent N+1 queries

### What's NOT Yet Implemented (Phase 3+)

❌ Member management UI
❌ Invite flow implementation
❌ Org settings page
❌ S3 report storage
❌ Rate limiting
❌ SSO/SAML (enterprise)

See [Next Steps](#next-steps-phase-3) for implementation checklist.

---

## Prerequisites

### Required Accounts

1. **Clerk Account** (free tier available)
   - Sign up at: https://clerk.com
   - Create a new application
   - Enable Organizations feature

2. **OpenAI Account** (existing)
   - You should already have an API key
   - Located at: https://platform.openai.com/api-keys

3. **Vercel Account** (for deployment)
   - Sign up at: https://vercel.com
   - Connect your GitHub repository

### Required Software

- Node.js 18+ and npm
- Git
- A code editor (VS Code recommended)

---

## Clerk Dashboard Setup

### Step 1: Create Clerk Application

1. Go to https://dashboard.clerk.com
2. Click "Create Application"
3. Choose application name: `BenchBot` (or your preferred name)
4. Select authentication options:
   - ✅ Email
   - ✅ Google OAuth
   - ✅ Microsoft OAuth
   - ✅ Magic Link (optional)
5. Click "Create Application"

### Step 2: Enable Organizations

1. In your Clerk dashboard, navigate to **"Organizations"** in the left sidebar
2. Toggle **"Enable Organizations"** to ON
3. Configure organization settings:
   - **Organization creation**: Allow users to create organizations
   - **Personal accounts**: Hide personal accounts (set `hidePersonal: true`)
   - **Domains**: Enable verified domains (optional, for enterprise)

### Step 3: Configure OAuth Providers

#### Google OAuth

1. Navigate to **"OAuth"** → **"Google"** in Clerk dashboard
2. Follow Clerk's guide to create Google OAuth credentials
3. Add authorized redirect URIs:
   - `https://your-app.clerk.accounts.dev/v1/oauth_callback`
   - `https://your-domain.com` (for production)

#### Microsoft OAuth

1. Navigate to **"OAuth"** → **"Microsoft"** in Clerk dashboard
2. Follow Clerk's guide to create Microsoft OAuth app
3. Configure redirect URIs similar to Google

### Step 4: Configure Session Settings

1. Navigate to **"Sessions"** in Clerk dashboard
2. Configure session duration:
   - **Max session lifetime**: 7 days (recommended)
   - **Inactive session lifetime**: 1 day (recommended)
3. Enable **"Multi-session handling"**: Allow multiple devices
4. Cookie settings:
   - ✅ HTTP-only cookies
   - ✅ Secure cookies (HTTPS only)
   - ✅ SameSite: Strict

### Step 5: Get API Keys

1. Navigate to **"API Keys"** in Clerk dashboard
2. Copy the following keys:
   - **Publishable Key** (starts with `pk_test_` or `pk_live_`)
   - **Secret Key** (starts with `sk_test_` or `sk_live_`)
3. Keep these keys secure - you'll add them to `.env.local`

---

## Environment Configuration

### Step 1: Copy Environment Template

```bash
cd frontend
cp .env.example .env.local
```

### Step 2: Fill in Required Variables

Edit `.env.local` and add your keys:

```bash
# =============================================================================
# REQUIRED VARIABLES
# =============================================================================

# OpenAI API key (you should already have this)
OPENAI_API_KEY=sk-proj-...

# Clerk API keys (from Clerk dashboard)
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_SECRET_KEY=sk_test_...

# API security keys (generate with: openssl rand -hex 32)
VALID_API_KEYS=abc123def456,xyz789ghi012

# API docs password (choose a strong password)
SWAGGER_UI_PASSWORD=your-secure-password-here

# =============================================================================
# OPTIONAL VARIABLES
# =============================================================================

# Email integration (if using Resend)
# RESEND_API_KEY=re_...
# AGENCY_EMAIL=your-email@example.com

# Stripe payment link (if using payments)
# NEXT_PUBLIC_STRIPE_PAYMENT_LINK=https://buy.stripe.com/...
```

### Step 3: Generate Secure API Keys

Generate random API keys for `VALID_API_KEYS`:

```bash
# Generate first key
openssl rand -hex 32

# Generate second key
openssl rand -hex 32

# Add both to .env.local as comma-separated list
```

### Security Checklist

- ✅ `.env.local` is in `.gitignore` (verify it's not committed)
- ✅ No `NEXT_PUBLIC_` prefix on sensitive keys (OPENAI_API_KEY, CLERK_SECRET_KEY, etc.)
- ✅ Strong password for `SWAGGER_UI_PASSWORD`
- ✅ Random, unique keys for `VALID_API_KEYS`

---

## Local Development Setup

### Step 1: Install Dependencies

```bash
cd frontend
npm install
```

This installs:

- `@clerk/nextjs` - Authentication provider
- All existing dependencies

### Step 2: Build the Application

```bash
npm run build
```

Expected output:

```
✓ Compiled successfully
✓ Linting and checking validity of types
✓ Collecting page data
✓ Generating static pages (X/X)
✓ Finalizing page optimization

Route (pages)                              Size     First Load JS
┌ ○ /                                      XXX kB         XXX kB
├ ○ /sign-in/[[...sign-in]]                XXX kB         XXX kB
├ ○ /sign-up/[[...sign-up]]                XXX kB         XXX kB
└ ○ /api-docs-protected                    XXX kB         XXX kB
```

If you see TypeScript errors, fix them before proceeding.

### Step 3: Start Development Server

```bash
npm run dev
```

Visit: http://localhost:3000

### Step 4: Verify Clerk Integration

1. **Homepage loads without errors**
   - No console errors related to Clerk
   - Page renders correctly

2. **Sign-in page accessible**
   - Visit: http://localhost:3000/sign-in
   - Clerk UI loads
   - Shows email and OAuth options

3. **Middleware protection working**
   - Try visiting a protected route (e.g., `/dashboard`)
   - Should redirect to `/sign-in`

---

## Vercel Deployment

### Step 1: Configure Environment Variables in Vercel

1. Go to your Vercel dashboard
2. Select your BenchBot project
3. Navigate to **Settings** → **Environment Variables**
4. Add the following variables for **Production**, **Preview**, and **Development**:

| Variable Name                       | Value            | Notes                              |
| ----------------------------------- | ---------------- | ---------------------------------- |
| `OPENAI_API_KEY`                    | `sk-proj-...`    | Your OpenAI API key                |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | `pk_live_...`    | Clerk publishable key (production) |
| `CLERK_SECRET_KEY`                  | `sk_live_...`    | Clerk secret key (production)      |
| `VALID_API_KEYS`                    | `key1,key2,key3` | Comma-separated API keys           |
| `SWAGGER_UI_PASSWORD`               | `your-password`  | API docs password                  |

**Important**: Use production keys (`pk_live_`, `sk_live_`) for production environment.

### Step 2: Update Clerk Production URLs

1. In Clerk dashboard, navigate to **"Domains"**
2. Add your production domain:
   - Production: `https://your-app.vercel.app` or custom domain
   - Development: `http://localhost:3000`
3. Configure **Redirect URLs**:
   - Add: `https://your-app.vercel.app/sign-in`
   - Add: `https://your-app.vercel.app/sign-up`
   - Add: `https://your-app.vercel.app/dashboard`

### Step 3: Deploy

```bash
git add .
git commit -m "feat: Implement authentication with Clerk (Spec #5 MVP)"
git push
```

Vercel automatically deploys on push to `main`.

### Step 4: Verify Production Deployment

1. **Build succeeds**
   - Check Vercel deployment logs
   - No build errors

2. **Authentication works**
   - Visit production sign-in page
   - Test OAuth providers
   - Test email + password
   - Test magic link

3. **Protected routes secured**
   - Try accessing `/dashboard` without auth
   - Should redirect to `/sign-in`

4. **API routes secured**
   - Test PDF download endpoint
   - Should require authentication

---

## Testing Authentication

### Test Plan

#### 1. User Registration & Sign-In

**Email + Password**

```
1. Visit /sign-up
2. Enter email + password
3. Verify email (check inbox)
4. Complete registration
5. Redirects to /dashboard
```

**OAuth (Google)**

```
1. Visit /sign-in
2. Click "Continue with Google"
3. Authorize Google account
4. Redirects to /dashboard
```

**Magic Link**

```
1. Visit /sign-in
2. Enter email address
3. Check inbox for magic link
4. Click link
5. Redirects to /dashboard
```

#### 2. Organization Management

**Create Organization**

```
1. Sign in to account
2. Click organization switcher (if implemented in UI)
3. Click "Create Organization"
4. Enter organization name
5. Verify organization created
```

**Switch Organizations**

```
1. Sign in to account with multiple orgs
2. Open organization switcher
3. Select different organization
4. Verify switch successful
5. Verify data is org-scoped
```

#### 3. Role-Based Access Control

**Test Download Permission**

```
1. Sign in as VIEWER role
2. Generate a report
3. Attempt to download PDF
4. Should succeed (VIEWER has canDownload)

5. Sign in as CLIENT role
6. Attempt to download PDF
7. Should succeed (CLIENT has canDownload)
```

**Test Create Permission**

```
1. Sign in as VIEWER role
2. Attempt to create new report
3. Should fail (VIEWER lacks canCreate)

4. Sign in as ANALYST role
5. Attempt to create new report
6. Should succeed (ANALYST has canCreate)
```

#### 4. Security Validation

**Session Management**

```
1. Sign in to account
2. Close browser
3. Reopen browser
4. Should still be signed in (within session duration)

5. Sign out
6. Attempt to access protected route
7. Should redirect to /sign-in
```

**Org-Scoped Data**

```
1. Create Org A, upload report
2. Create Org B, upload different report
3. Switch to Org A
4. Verify only Org A's reports visible
5. Switch to Org B
6. Verify only Org B's reports visible
```

**Audit Logging**

```
1. Sign in as ANALYST
2. Download PDF report
3. Check server logs for audit entry:
   - User ID logged
   - Org ID logged
   - Action: "report.download.pdf"
   - Report ID logged
   - Timestamp logged
```

---

## Database-Driven Authorization

BenchBot supports database-driven authorization policies for fine-grained access control.

### Migration Setup

Run the authorization migration to create the required tables:

```bash
# From postgres directory
psql -d your_database -f postgres/migrations/072_auth_policies_audit_log.sql
```

This creates:

- **`auth_policies`**: Stores role/resource/action permission rules
- **`audit_log`**: Persistent audit trail for compliance

### Feature Flag

Control DB policies with the `AUTH_DB_POLICIES` environment variable:

| Value             | Behavior                                                  |
| ----------------- | --------------------------------------------------------- |
| `false` (default) | Uses inline PERMISSIONS matrix from `lib/shared/types.ts` |
| `true`            | Uses database-driven policies from `auth_policies` table  |

### Migration Strategy

1. Deploy with `AUTH_DB_POLICIES=false` (uses inline permissions)
2. Run migration: `postgres/migrations/072_auth_policies_audit_log.sql`
3. Set `AUTH_DB_POLICIES=true` in staging, run full test suite
4. Enable in production after validation

### Default Policies

The migration seeds 70 default policies for all 5 roles across 6 resources:

| Role    | Report               | Member | Settings | Org  | Dashboard | Model |
| ------- | -------------------- | ------ | -------- | ---- | --------- | ----- |
| OWNER   | Full                 | Full   | Full     | Full | Full      | Full  |
| ADMIN   | Full                 | Full   | Full     | -    | Full      | Full  |
| ANALYST | View/Download/Create | View   | View     | -    | View      | View  |
| VIEWER  | View/Download        | -      | -        | -    | View      | -     |
| CLIENT  | View/Download        | -      | -        | -    | View      | -     |

### Customizing Policies

Override defaults for specific organizations:

```sql
-- Allow ANALYST to delete reports for org_abc
INSERT INTO auth_policies (org_id, role, resource, action, allowed)
VALUES ('org_abc', 'ANALYST', 'report', 'delete', true)
ON CONFLICT (org_id, role, resource, action) DO UPDATE SET allowed = true;
```

### Helper Functions

```sql
-- Check if a role has permission
SELECT check_policy('org_123', 'ANALYST', 'report', 'create');  -- Returns true

-- Copy default policies to a new org
SELECT copy_default_policies_to_org('org_new');  -- Returns count of copied policies
```

### Files

- Migration: `postgres/migrations/072_auth_policies_audit_log.sql`
- Authorization: `lib/server/authz.ts`
- Permission matrix: `lib/shared/types.ts`

---

## Troubleshooting

### Common Issues

#### Issue: "Clerk publishable key not found"

**Symptoms**: Blank page, console error about missing publishable key

**Solution**:

1. Verify `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` is in `.env.local`
2. Restart dev server: `npm run dev`
3. Check environment variable is exposed to client (has `NEXT_PUBLIC_` prefix)

---

#### Issue: "Invalid session"

**Symptoms**: Logged in but API requests fail with 401

**Solution**:

1. Check `CLERK_SECRET_KEY` is set in `.env.local` (server-side)
2. Verify secret key matches your Clerk application
3. Clear cookies and sign in again
4. Check middleware configuration in `middleware.ts`

---

#### Issue: "Organization not found"

**Symptoms**: Signed in but can't access org-scoped routes

**Solution**:

1. Verify Organizations feature is enabled in Clerk dashboard
2. Create an organization via organization switcher
3. Check user is a member of the organization
4. Verify `getAuth(req)` returns `orgId` in API routes (Pages Router)

---

#### Issue: "Organization required - Please create or select an organization" (403)

**Symptoms**: User signed in successfully but gets 403 errors with message about organization requirement. A modal appears prompting organization creation.

**What's Happening**:

- User authenticated successfully (has valid session)
- User has NOT created or selected an active organization
- BenchBot requires organizations for all data operations
- Automatic modal prompt appears to guide org creation

**Solution (Automatic - Recommended)**:

1. **Modal will appear automatically** when you try to upload CSV or access protected features
2. Click through Clerk's organization creation flow in the modal
3. Enter organization name (e.g., "My Agency", "Personal")
4. Page will auto-reload with fresh org context
5. You can now use all BenchBot features ✅

**Solution (Manual - Advanced)**:

1. Sign in to BenchBot
2. Before uploading CSV, use Organization Switcher (if visible in UI)
3. Click "Create Organization"
4. Fill in org details
5. Select the newly created org
6. Try upload again

**Technical Details**:

- Error response: `403 Forbidden` with `code: "NO_ORGANIZATION"`
- Modal component: `OrgRequiredModal` (non-dismissible)
- After org creation, calls `window.location.reload()` for fresh auth
- Server validates org on all protected API endpoints

**Preventing This Issue**:

- **Option 1 (User-Driven)**: Always create org on first sign-in (guided by modal)
- **Option 2 (Admin Config)**: Configure Clerk to auto-create personal orgs on signup:
  1. Clerk Dashboard → Organizations
  2. Enable "Personal Organizations" or "Auto-create organization"
  3. Set default role (OWNER recommended)
  4. Existing users will get org on next login

**Related Files**:

- Modal UI: `components/OrgRequiredModal.tsx`
- Error detection: `pages/index.tsx` (lines 620-628)
- Auth validation: `lib/server/auth.ts` (`requireAuthOrg` function)

---

#### Issue: "CORS errors" or "Cookie not set"

**Symptoms**: Authentication works locally but fails in production

**Solution**:

1. Verify production domain is added to Clerk dashboard
2. Check redirect URIs match production URLs
3. Ensure cookies are set with `Secure` flag in production
4. Verify `SameSite=Strict` is compatible with your setup

---

#### Issue: "Middleware redirect loop"

**Symptoms**: Page keeps redirecting between `/sign-in` and `/dashboard`

**Solution**:

1. Check `publicRoutes` in `middleware.ts` includes sign-in pages
2. Verify `afterAuth` logic doesn't create circular redirects
3. Clear browser cookies and cache
4. Check for conflicting custom middleware logic

---

### Debug Mode

Enable Clerk debug mode for detailed logging:

```typescript
// In _app.tsx or middleware.ts
import { ClerkProvider } from "@clerk/nextjs";

<ClerkProvider debug={true}>
  {/* ... */}
</ClerkProvider>
```

Check browser console and server logs for detailed Clerk debug output.

---

## Next Steps (Phase 3+)

### Implementation Checklist

Below is a comprehensive checklist for completing the full Spec #5 implementation. Use this to track remaining work.

#### Phase 3: Database Integration

- [ ] **Set up PostgreSQL database**
  - Install PostgreSQL locally or use managed service (Supabase, Neon, etc.)
  - Create database: `benchbot_production`

- [ ] **Install Prisma ORM**

  ```bash
  npm install prisma @prisma/client
  npx prisma init
  ```

- [ ] **Create database schema** (`prisma/schema.prisma`)
  - [ ] `Organization` table (orgId PK, name, slug, ownerId, createdAt, updatedAt)
  - [ ] `Membership` table (id PK, orgId FK, userId, role, joinedAt)
  - [ ] `Report` table (id PK, orgId FK, clientSlug, data JSONB, createdBy, createdAt)
  - [ ] `ForecastAccuracy` table (id PK, orgId FK, reportId FK, metrics JSONB)
  - [ ] `AuditLog` table (id PK, orgId FK, userId, action, metadata JSONB, timestamp)
  - [ ] `ApiKey` table (id PK, orgId FK, keyHash, name, lastUsed, createdAt)

- [ ] **Run migrations**

  ```bash
  npx prisma migrate dev --name init
  npx prisma generate
  ```

- [ ] **Update auth utilities** (`lib/auth.ts`)
  - [ ] Replace hardcoded role logic with database queries
  - [ ] Implement `getRoleFromDb(userId, orgId)` function
  - [ ] Update `audit()` to write to AuditLog table

- [ ] **Update API routes**
  - [ ] `generate-report.ts`: Save reports to database
  - [ ] `generate-pdf-report.ts`: Fetch report from database
  - [ ] `generate-report-xlsx.ts`: Fetch report from database
  - [ ] Create `/api/reports/list.ts`: List org's reports
  - [ ] Create `/api/reports/[id].ts`: Get specific report

---

#### Phase 4: Member Management UI

- [ ] **Create org settings page** (`pages/org/[slug]/settings.tsx`)
  - [ ] Display organization name, slug, owner
  - [ ] Show member list with roles
  - [ ] Add "Invite Member" button
  - [ ] Add "Remove Member" action (ADMIN+)
  - [ ] Add "Change Role" action (ADMIN+)
  - [ ] Add "Transfer Ownership" section (OWNER only)

- [ ] **Create member management API routes**
  - [ ] `POST /api/org/[slug]/members/invite`: Send invite email
  - [ ] `DELETE /api/org/[slug]/members/[userId]`: Remove member
  - [ ] `PATCH /api/org/[slug]/members/[userId]/role`: Update role
  - [ ] `POST /api/org/[slug]/transfer-ownership`: Transfer ownership

- [ ] **Implement invite flow**
  - [ ] Create invite email template
  - [ ] Generate unique invite tokens with expiration
  - [ ] Store invite tokens in `Invite` table
  - [ ] Create `/accept-invite/[token]` page
  - [ ] Validate token and add user to organization

- [ ] **Add role management component** (`components/RoleSelector.tsx`)
  - [ ] Dropdown with 5 roles
  - [ ] Permission explanations
  - [ ] Visual role hierarchy indicator

---

#### Phase 5: Enhanced Security & Compliance

- [ ] **Implement rate limiting**
  - Install: `npm install @upstash/ratelimit @upstash/redis`
  - [ ] Rate limit downloads: 50 per hour per user
  - [ ] Rate limit report generation: 20 per hour per org
  - [ ] Rate limit API calls: 1000 per hour per org

- [ ] **S3 report storage integration**
  - Install: `npm install @aws-sdk/client-s3`
  - [ ] Configure S3 bucket with org-scoped prefixes
  - [ ] Update report generation to upload to S3
  - [ ] Update download routes to fetch from S3
  - [ ] Implement signed URLs with expiration
  - [ ] Add cleanup job for old reports (30-day retention)

- [ ] **Org-scoped API keys**
  - [ ] Create API key management UI in org settings
  - [ ] Generate API keys with org scope
  - [ ] Store hashed keys in `ApiKey` table
  - [ ] Update API routes to validate org-scoped keys
  - [ ] Add API key rotation functionality

- [ ] **Audit log viewer** (`pages/org/[slug]/audit-logs.tsx`)
  - [ ] Display audit logs for org (ADMIN+)
  - [ ] Filter by user, action, date range
  - [ ] Export audit logs to CSV
  - [ ] Pagination for large log volumes

- [ ] **Compliance enhancements**
  - [ ] GDPR: Data export functionality
  - [ ] GDPR: Data deletion requests
  - [ ] SOC 2: Enhanced audit logging
  - [ ] SOC 2: Access review reports

---

#### Phase 6: Advanced Features

- [ ] **SSO/SAML integration** (Enterprise)
  - [ ] Configure SAML in Clerk dashboard
  - [ ] Add SSO settings to org settings page
  - [ ] Test with Okta, Azure AD, Google Workspace

- [ ] **Demo mode / Temporary invite links**
  - [ ] Generate time-limited org access links
  - [ ] Create `CLIENT` role users automatically
  - [ ] Auto-expire demo accounts after 7 days
  - [ ] Display "Demo Account" badge in UI

- [ ] **Forecast accuracy tracking**
  - [ ] Create accuracy tracking UI in org dashboard
  - [ ] Store historical forecast data
  - [ ] Compare forecasts to actual outcomes
  - [ ] Display accuracy metrics per client/industry
  - [ ] Generate accuracy reports

- [ ] **Advanced permissions**
  - [ ] Custom role creation (OWNER only)
  - [ ] Granular permission toggles (per-feature)
  - [ ] Report-level access control (share specific reports)
  - [ ] Time-based access (temporary elevated permissions)

---

#### Phase 7: Testing & Quality Assurance

- [ ] **Unit tests for auth utilities**

  ```bash
  npm install --save-dev @testing-library/react @testing-library/jest-dom jest
  ```

  - [ ] Test `requireAuthOrg()` with valid/invalid sessions
  - [ ] Test `requireRole()` with different role hierarchies
  - [ ] Test permission helpers (canView, canDownload, etc.)
  - [ ] Test `validateOrgScopedRequest()` with cross-org attempts

- [ ] **Integration tests for auth flows**
  - [ ] Test sign-up → email verification → dashboard
  - [ ] Test sign-in → org switch → API call
  - [ ] Test invite → accept → org membership
  - [ ] Test role change → permission update

- [ ] **E2E tests with Playwright**

  ```bash
  npm install --save-dev @playwright/test
  ```

  - [ ] Test complete user journey (sign-up to report download)
  - [ ] Test org creation and member invite
  - [ ] Test role-based access restrictions
  - [ ] Test org data isolation

- [ ] **Security audit**
  - [ ] OWASP Top 10 review
  - [ ] SQL injection testing
  - [ ] XSS vulnerability scanning
  - [ ] CSRF protection validation
  - [ ] Session hijacking prevention
  - [ ] Run automated security scan (npm audit, Snyk)

---

### Estimated Implementation Timeline

| Phase                          | Estimated Time | Priority |
| ------------------------------ | -------------- | -------- |
| Phase 3: Database Integration  | 2-3 days       | HIGH     |
| Phase 4: Member Management UI  | 3-4 days       | HIGH     |
| Phase 5: Security & Compliance | 2-3 days       | MEDIUM   |
| Phase 6: Advanced Features     | 4-5 days       | LOW      |
| Phase 7: Testing & QA          | 2-3 days       | MEDIUM   |

**Total**: ~13-18 days of development work

---

## Additional Resources

### Clerk Documentation

- [Clerk Next.js Quickstart](https://clerk.com/docs/quickstarts/nextjs)
- [Organizations Guide](https://clerk.com/docs/organizations/overview)
- [User & Session Management](https://clerk.com/docs/users/overview)
- [OAuth Configuration](https://clerk.com/docs/authentication/social-connections/overview)

### BenchBot Documentation

- `CLAUDE.md` - Development workflow and guidelines
- `ARCHITECTURE.md` - System architecture overview
- `SESSION_SUMMARY.md` - Recent changes and decisions
- `.env.example` - Environment variable template

### Security Best Practices

- [OWASP Top 10](https://owasp.org/www-project-top-ten/)
- [Next.js Security Best Practices](https://nextjs.org/docs/advanced-features/security-headers)
- [Clerk Security Documentation](https://clerk.com/docs/security/overview)

---

## Support & Questions

If you encounter issues not covered in this guide:

1. **Check Clerk Dashboard**: Review logs and configuration
2. **Review Clerk Docs**: https://clerk.com/docs
3. **Check GitHub Issues**: Search existing issues in BenchBot repo
4. **Create New Issue**: Document problem with reproduction steps

---

**Document Version**: 1.0.0 (MVP Implementation)
**Last Updated**: 2025-10-15
**Spec**: BenchBot Authentication & Multi-Tenancy (Spec #5)
