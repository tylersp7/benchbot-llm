# BenchBot Auth Implementation Checklist (Spec #5)

**Purpose**: Track remaining work to complete full authentication and multi-tenancy implementation.

---

## ✅ Completed (MVP - Phase 1 & 2)

### Core Infrastructure

- [x] Install Clerk dependencies (`@clerk/nextjs`)
- [x] Create auth utilities (`lib/auth.ts`)
  - [x] Type definitions (Role, AuthContext, PERMISSIONS)
  - [x] Server-side auth functions (requireAuthOrg, requireRole)
  - [x] Permission helpers (canView, canDownload, canCreate, etc.)
  - [x] Audit logging framework
  - [x] API request authentication helpers
- [x] Set up ClerkProvider in `_app.tsx`
- [x] Create authentication pages
  - [x] Sign-in page (`pages/sign-in/[[...sign-in]].tsx`)
  - [x] Sign-up page (`pages/sign-up/[[...sign-up]].tsx`)
- [x] Implement middleware for route protection (`middleware.ts`)
  - [x] Public routes configuration
  - [x] Automatic redirects for auth state
  - [x] Org-scoped route protection

### API Route Security

- [x] Update PDF API with auth (`pages/api/generate-pdf-report.ts`)
  - [x] User authentication
  - [x] Role-based authorization
  - [x] Org-scoped validation
  - [x] Audit logging
- [x] Update Excel API with auth (`pages/api/generate-report-xlsx.ts`)
  - [x] User authentication
  - [x] Role-based authorization
  - [x] Org-scoped validation
  - [x] Audit logging

### UI Components

- [x] Create organization switcher component (`components/OrgSwitcher.tsx`)

### Documentation

- [x] Create environment variables template (`.env.example`)
- [x] Write deployment and setup guide (`AUTH_SETUP_GUIDE.md`)
- [x] Create implementation checklist (this document)

---

## ⏳ Phase 3: Database Integration (HIGH PRIORITY)

**Goal**: Persist organizations, memberships, reports, and audit logs to PostgreSQL.

### Database Setup

- [ ] Install Prisma ORM
  ```bash
  npm install prisma @prisma/client
  npx prisma init
  ```
- [ ] Configure database connection in `.env.local`
  ```bash
  DATABASE_URL=postgresql://user:password@localhost:5432/benchbot
  ```

### Schema Definition

- [ ] Create Prisma schema (`prisma/schema.prisma`)
  - [ ] `Organization` model

    ```prisma
    model Organization {
      id        String   @id @default(cuid())
      clerkOrgId String  @unique // Clerk organization ID
      name      String
      slug      String   @unique
      ownerId   String
      createdAt DateTime @default(now())
      updatedAt DateTime @updatedAt

      memberships Membership[]
      reports     Report[]
      auditLogs   AuditLog[]
      apiKeys     ApiKey[]
    }
    ```

  - [ ] `Membership` model

    ```prisma
    model Membership {
      id        String   @id @default(cuid())
      orgId     String
      userId    String   // Clerk user ID
      role      Role     @default(VIEWER)
      joinedAt  DateTime @default(now())

      organization Organization @relation(fields: [orgId], references: [id])

      @@unique([orgId, userId])
      @@index([userId])
    }

    enum Role {
      OWNER
      ADMIN
      ANALYST
      VIEWER
      CLIENT
    }
    ```

  - [ ] `Report` model

    ```prisma
    model Report {
      id          String   @id @default(cuid())
      orgId       String
      clientSlug  String
      data        Json     // Full report data
      createdBy   String   // Clerk user ID
      createdAt   DateTime @default(now())

      organization Organization @relation(fields: [orgId], references: [id])

      @@index([orgId, createdAt])
      @@index([clientSlug])
    }
    ```

  - [ ] `ForecastAccuracy` model

    ```prisma
    model ForecastAccuracy {
      id           String   @id @default(cuid())
      orgId        String
      reportId     String
      clientSlug   String
      forecastDate DateTime
      actualDate   DateTime
      metrics      Json     // Accuracy metrics
      createdAt    DateTime @default(now())

      @@index([orgId, clientSlug])
    }
    ```

  - [ ] `AuditLog` model

    ```prisma
    model AuditLog {
      id        String   @id @default(cuid())
      orgId     String
      userId    String   // Clerk user ID
      action    String   // e.g., "report.download.pdf"
      metadata  Json?    // Additional context
      timestamp DateTime @default(now())

      organization Organization @relation(fields: [orgId], references: [id])

      @@index([orgId, timestamp])
      @@index([userId, timestamp])
    }
    ```

  - [ ] `ApiKey` model

    ```prisma
    model ApiKey {
      id        String    @id @default(cuid())
      orgId     String
      name      String
      keyHash   String    @unique // bcrypt hash
      lastUsed  DateTime?
      createdAt DateTime  @default(now())
      createdBy String    // Clerk user ID

      organization Organization @relation(fields: [orgId], references: [id])

      @@index([orgId])
    }
    ```

### Migration & Generation

- [ ] Run initial migration
  ```bash
  npx prisma migrate dev --name init
  ```
- [ ] Generate Prisma client
  ```bash
  npx prisma generate
  ```

### Update Auth Utilities

- [ ] Update `lib/auth.ts` to query database for roles
  - [ ] Implement `getRoleFromDb(userId: string, orgId: string): Promise<Role | null>`
  - [ ] Update `requireRole()` to use database instead of hardcoded logic
  - [ ] Implement `audit()` to write to `AuditLog` table
  - [ ] Add database transaction support for atomic operations

### Update API Routes

- [ ] Update `pages/api/generate-report.ts`
  - [ ] Save generated reports to `Report` table
  - [ ] Return report ID in response
- [ ] Update `pages/api/generate-pdf-report.ts`
  - [ ] Fetch report from database by ID
  - [ ] Validate org ownership
- [ ] Update `pages/api/generate-report-xlsx.ts`
  - [ ] Fetch report from database by ID
  - [ ] Validate org ownership

### Create New API Routes

- [ ] `GET /api/reports` - List org's reports
  - [ ] Pagination support
  - [ ] Filter by client, date range
  - [ ] Require VIEWER+ role
- [ ] `GET /api/reports/[id]` - Get specific report
  - [ ] Validate org ownership
  - [ ] Require VIEWER+ role
- [ ] `DELETE /api/reports/[id]` - Delete report
  - [ ] Validate org ownership
  - [ ] Require ADMIN+ role
  - [ ] Audit log deletion

---

## ⏳ Phase 4: Member Management UI (HIGH PRIORITY)

**Goal**: Build complete org settings and member management interface.

### Org Settings Page

- [ ] Create `pages/org/[slug]/settings.tsx`
  - [ ] Display organization info (name, slug, owner)
  - [ ] Member list table with columns: Name, Email, Role, Joined Date
  - [ ] "Invite Member" button (ADMIN+)
  - [ ] "Remove Member" action per row (ADMIN+)
  - [ ] "Change Role" dropdown per row (ADMIN+)
  - [ ] "Transfer Ownership" section (OWNER only)

### Member Management API Routes

- [ ] `POST /api/org/[slug]/members/invite`
  - [ ] Validate email format
  - [ ] Check if user already exists
  - [ ] Generate unique invite token
  - [ ] Store invite in database
  - [ ] Send invite email via Resend
  - [ ] Require ADMIN+ role
  - [ ] Audit log invite
- [ ] `DELETE /api/org/[slug]/members/[userId]`
  - [ ] Validate user is member
  - [ ] Prevent self-removal
  - [ ] Prevent removing owner
  - [ ] Require ADMIN+ role
  - [ ] Audit log removal
- [ ] `PATCH /api/org/[slug]/members/[userId]/role`
  - [ ] Validate new role
  - [ ] Prevent demoting owner
  - [ ] Require ADMIN+ role
  - [ ] Audit log role change
- [ ] `POST /api/org/[slug]/transfer-ownership`
  - [ ] Validate new owner is member
  - [ ] Update old owner to ADMIN
  - [ ] Update new user to OWNER
  - [ ] Require OWNER role
  - [ ] Audit log transfer

### Invite Flow

- [ ] Create `Invite` model in Prisma schema

  ```prisma
  model Invite {
    id        String   @id @default(cuid())
    orgId     String
    email     String
    role      Role     @default(VIEWER)
    token     String   @unique
    expiresAt DateTime
    createdBy String   // Clerk user ID
    createdAt DateTime @default(now())

    @@index([orgId])
    @@index([token])
  }
  ```

- [ ] Create invite email template (HTML + plain text)
- [ ] Create `pages/accept-invite/[token].tsx`
  - [ ] Validate invite token
  - [ ] Check token expiration
  - [ ] Display org name and role
  - [ ] Sign in/sign up flow
  - [ ] Add user to organization
  - [ ] Mark invite as accepted
  - [ ] Redirect to org dashboard

### UI Components

- [ ] Create `components/RoleSelector.tsx`
  - [ ] Dropdown with 5 roles
  - [ ] Permission explanation tooltip
  - [ ] Visual role hierarchy indicator
- [ ] Create `components/MemberTable.tsx`
  - [ ] Sortable columns
  - [ ] Role badge styling
  - [ ] Action buttons per row

---

## ⏳ Phase 5: Enhanced Security & Compliance (MEDIUM PRIORITY)

**Goal**: Add rate limiting, S3 storage, org-scoped API keys, and audit log viewer.

### Rate Limiting

- [ ] Install Upstash Redis and rate limiting library
  ```bash
  npm install @upstash/ratelimit @upstash/redis
  ```
- [ ] Set up Upstash Redis instance (free tier available)
- [ ] Create rate limiting middleware (`lib/rate-limit.ts`)
- [ ] Apply rate limits to API routes:
  - [ ] Downloads: 50 per hour per user
  - [ ] Report generation: 20 per hour per org
  - [ ] API calls: 1000 per hour per org
- [ ] Add rate limit headers to responses (X-RateLimit-\*)
- [ ] Create rate limit exceeded error page

### S3 Report Storage

- [ ] Install AWS SDK
  ```bash
  npm install @aws-sdk/client-s3 @aws-sdk/s3-request-presigner
  ```
- [ ] Configure S3 bucket with org-scoped prefixes
  - Bucket structure: `benchbot-reports/{orgId}/{reportId}.json`
- [ ] Update environment variables
  ```bash
  AWS_REGION=us-east-1
  AWS_ACCESS_KEY_ID=...
  AWS_SECRET_ACCESS_KEY=...
  AWS_S3_BUCKET_NAME=benchbot-reports
  ```
- [ ] Create S3 utility functions (`lib/s3.ts`)
  - [ ] `uploadReport(orgId, reportId, data): Promise<void>`
  - [ ] `getReportUrl(orgId, reportId): Promise<string>` (signed URL)
  - [ ] `deleteReport(orgId, reportId): Promise<void>`
- [ ] Update `pages/api/generate-report.ts`
  - [ ] Upload report to S3 after generation
  - [ ] Store S3 key in database
- [ ] Update download routes
  - [ ] Fetch from S3 via signed URL
  - [ ] Validate org ownership before generating URL
- [ ] Create cleanup job
  - [ ] Delete reports older than 30 days
  - [ ] Run via cron job or Vercel cron

### Org-Scoped API Keys

- [ ] Create API key management UI in org settings
  - [ ] List existing API keys
  - [ ] "Create New API Key" button
  - [ ] Show key once on creation
  - [ ] "Revoke" action per key
  - [ ] Display last used timestamp
- [ ] Create API key routes
  - [ ] `POST /api/org/[slug]/api-keys/create`
    - Generate random key
    - Hash with bcrypt
    - Store in `ApiKey` table
    - Require ADMIN+ role
  - [ ] `DELETE /api/org/[slug]/api-keys/[id]`
    - Require ADMIN+ role
- [ ] Update API authentication
  - [ ] Support API key auth in addition to session auth
  - [ ] Validate API key against database
  - [ ] Update last used timestamp
  - [ ] Enforce org scope

### Audit Log Viewer

- [ ] Create `pages/org/[slug]/audit-logs.tsx`
  - [ ] Table with columns: Timestamp, User, Action, Details
  - [ ] Filters: User, Action Type, Date Range
  - [ ] Pagination (50 logs per page)
  - [ ] "Export to CSV" button
  - [ ] Require ADMIN+ role
- [ ] Create `GET /api/org/[slug]/audit-logs`
  - [ ] Query with filters
  - [ ] Pagination support
  - [ ] Sort by timestamp desc
  - [ ] Require ADMIN+ role
- [ ] Create `GET /api/org/[slug]/audit-logs/export`
  - [ ] Generate CSV of filtered logs
  - [ ] Include all metadata
  - [ ] Require ADMIN+ role

### Compliance Features

- [ ] GDPR: Data export
  - [ ] Create `POST /api/user/export-data`
  - [ ] Generate ZIP with all user data
  - [ ] Include reports, audit logs, profile
- [ ] GDPR: Data deletion
  - [ ] Create `DELETE /api/user/delete-account`
  - [ ] Anonymize audit logs
  - [ ] Delete user data
  - [ ] Require password confirmation
- [ ] SOC 2: Access review
  - [ ] Create `GET /api/org/[slug]/access-review`
  - [ ] List all members with last activity
  - [ ] Flag inactive accounts
  - [ ] Require OWNER role

---

## ⏳ Phase 6: Advanced Features (LOW PRIORITY)

**Goal**: Add SSO, demo mode, forecast accuracy tracking, and custom permissions.

### SSO/SAML Integration

- [ ] Enable SAML in Clerk dashboard (Enterprise plan required)
- [ ] Add SSO settings to org settings page
  - [ ] Configure SAML metadata URL
  - [ ] Test SSO connection
  - [ ] Require OWNER role
- [ ] Test with identity providers
  - [ ] Okta
  - [ ] Azure AD
  - [ ] Google Workspace

### Demo Mode / Temporary Invite Links

- [ ] Create demo invite generator
  - [ ] Generate time-limited invite links (7-day expiration)
  - [ ] Automatically create CLIENT role users
  - [ ] Display "Demo Account" badge in UI
- [ ] Create demo cleanup job
  - [ ] Delete expired demo accounts
  - [ ] Run daily via cron

### Forecast Accuracy Tracking

- [ ] Create accuracy tracking UI
  - [ ] Display in org dashboard
  - [ ] Chart: Forecast vs Actual over time
  - [ ] Table: Per-client accuracy metrics
- [ ] Create accuracy API routes
  - [ ] `POST /api/org/[slug]/accuracy/record`
    - Record actual outcome for past forecast
    - Calculate accuracy metrics
    - Store in `ForecastAccuracy` table
  - [ ] `GET /api/org/[slug]/accuracy/report`
    - Aggregate accuracy by client, industry, time period
    - Return as JSON for charts
- [ ] Generate accuracy reports
  - [ ] Monthly accuracy summary email
  - [ ] Downloadable accuracy report (PDF/Excel)

### Advanced Permissions

- [ ] Custom role creation (OWNER only)
  - [ ] Create `CustomRole` model
  - [ ] UI for defining granular permissions
  - [ ] Apply custom roles to members
- [ ] Report-level access control
  - [ ] Share specific reports with external users
  - [ ] Generate public report links (password-protected)
- [ ] Time-based access
  - [ ] Grant temporary elevated permissions
  - [ ] Auto-expire after time period

---

## ⏳ Phase 7: Testing & Quality Assurance (MEDIUM PRIORITY)

**Goal**: Comprehensive test coverage for auth flows and security.

### Unit Tests

- [ ] Install testing libraries
  ```bash
  npm install --save-dev @testing-library/react @testing-library/jest-dom jest
  ```
- [ ] Configure Jest for Next.js
- [ ] Write tests for `lib/auth.ts`
  - [ ] `requireAuthOrg()` with valid/invalid sessions
  - [ ] `requireRole()` with different role hierarchies
  - [ ] Permission helpers (canView, canDownload, etc.)
  - [ ] `validateOrgScopedRequest()` with cross-org attempts
  - [ ] Audit logging functions
- [ ] Write tests for auth components
  - [ ] OrgSwitcher renders correctly
  - [ ] RoleSelector shows correct options
  - [ ] MemberTable displays members

### Integration Tests

- [ ] Install Supertest for API testing
  ```bash
  npm install --save-dev supertest
  ```
- [ ] Test auth API routes
  - [ ] Sign-up → email verification → dashboard
  - [ ] Sign-in → org switch → API call
  - [ ] Invite → accept → org membership
  - [ ] Role change → permission update
- [ ] Test protected API routes
  - [ ] Unauthenticated requests return 401
  - [ ] Insufficient permissions return 403
  - [ ] Cross-org access attempts return 403
  - [ ] Audit logs created correctly

### E2E Tests

- [ ] Install Playwright
  ```bash
  npm install --save-dev @playwright/test
  ```
- [ ] Write E2E test scenarios
  - [ ] Complete user journey (sign-up to report download)
  - [ ] Org creation and member invite
  - [ ] Role-based access restrictions
  - [ ] Org data isolation
  - [ ] OAuth sign-in flows

### Security Audit

- [ ] Run automated security scans
  ```bash
  npm audit
  npx snyk test
  ```
- [ ] Manual security review
  - [ ] OWASP Top 10 checklist
  - [ ] SQL injection testing
  - [ ] XSS vulnerability scanning
  - [ ] CSRF protection validation
  - [ ] Session hijacking prevention
  - [ ] Rate limit bypass attempts
- [ ] Penetration testing (optional)
  - [ ] Hire security firm for professional audit
  - [ ] Address findings

---

## 📊 Progress Summary

| Phase              | Status            | Priority | Est. Time |
| ------------------ | ----------------- | -------- | --------- |
| Phase 1-2: MVP ✅  | **100% Complete** | HIGH     | 2-3 days  |
| Phase 3: Database  | 0% Complete       | HIGH     | 2-3 days  |
| Phase 4: Member UI | 0% Complete       | HIGH     | 3-4 days  |
| Phase 5: Security  | 0% Complete       | MEDIUM   | 2-3 days  |
| Phase 6: Advanced  | 0% Complete       | LOW      | 4-5 days  |
| Phase 7: Testing   | 0% Complete       | MEDIUM   | 2-3 days  |

**Total Remaining**: ~13-18 days of development work

---

## 🚀 Next Steps

**Recommended Order**:

1. **Phase 3: Database Integration** (HIGH)
   - Essential for persisting org data and reports
   - Blocking for member management

2. **Phase 4: Member Management UI** (HIGH)
   - Critical for org admin functionality
   - High user value

3. **Phase 7: Testing** (MEDIUM)
   - Ensure existing functionality is stable
   - Catch regressions early

4. **Phase 5: Enhanced Security** (MEDIUM)
   - Rate limiting prevents abuse
   - S3 storage improves scalability
   - Audit logs aid compliance

5. **Phase 6: Advanced Features** (LOW)
   - Nice-to-have features
   - Can be deferred to later releases

---

**Last Updated**: 2025-10-15
**Status**: MVP Complete, Ready for Phase 3
