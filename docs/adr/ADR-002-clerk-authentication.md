# ADR-002: Adopt Clerk for Authentication and Multi-Tenancy

**Status**: Accepted
**Date**: 2025-10-15
**Decision Makers**: Tyler Sparks, Claude (AI Assistant)

## Context

BenchBot initially operated as a single-tenant application without authentication. Users could access any report without login. As the product matured, we needed:

1. **User Management**: Support multiple users per organization
2. **Multi-Tenancy**: Isolate data between different organizations
3. **Role-Based Access Control (RBAC)**: Different permission levels (OWNER, ADMIN, ANALYST, VIEWER, CLIENT)
4. **Audit Logging**: Track who accessed what data
5. **OAuth Integration**: Allow Google/Microsoft sign-in for easier onboarding

Building custom authentication would require:
- User registration and password management
- Email verification and password reset flows
- Session management and token refresh
- OAuth provider integration
- Organization and team management UI
- Security hardening (CSRF, XSS, rate limiting)

Estimated effort: 80-120 hours for production-ready implementation.

## Decision

**Adopt Clerk as the authentication and user management platform.**

Clerk provides:
- Pre-built authentication UI (sign-in, sign-up, user profile)
- Multi-organization support with member management
- Built-in RBAC with custom roles and permissions
- OAuth integration (Google, Microsoft, GitHub, etc.)
- Session management with automatic token refresh
- Security best practices (rate limiting, bot detection, MFA)
- Next.js middleware integration for edge authentication

Implementation:
- Use Clerk Organizations as BenchBot tenants (org_id)
- Map Clerk roles to BenchBot permission levels (OWNER → canTransferOwnership)
- Secure all API routes with `requireAuthOrg()` middleware
- Implement policy-based authorization with `auth_policies` table
- Add audit logging for sensitive operations

## Consequences

### Positive

1. **Reduced Development Time**: 0 hours vs 80-120 hours for custom auth
   - No need to build user management UI
   - No need to handle OAuth provider complexity
   - No need to implement security hardening

2. **Enterprise-Ready Security**:
   - Industry-standard authentication (OAuth 2.0, OIDC)
   - Built-in rate limiting and bot detection
   - Automatic session management and token refresh
   - MFA support out of the box

3. **Excellent Developer Experience**:
   - Pre-built React components (`<SignIn />`, `<UserButton />`)
   - Next.js middleware for edge authentication
   - TypeScript SDK with full type safety
   - Comprehensive documentation

4. **Multi-Tenancy Built-In**:
   - Organization creation and management
   - Invitations and member management
   - Role assignment per organization
   - Cross-org access prevention by default

5. **Free Tier Sufficient**:
   - 5,000 monthly active users
   - Unlimited organizations
   - All auth methods (OAuth, email, magic links)

### Negative

1. **Vendor Lock-In**:
   - Migrating away from Clerk would require rebuilding auth system
   - Mitigation: Clerk's user data export API available

2. **Monthly Cost (Beyond Free Tier)**:
   - $25/month for 10,000+ MAU
   - $99/month for 50,000+ MAU
   - Current usage: <100 MAU (well within free tier)

3. **Limited Customization**:
   - UI customization requires CSS overrides (can't fully rebrand)
   - Permission model must fit Clerk's role structure
   - Mitigation: Use `auth_policies` table for custom authorization logic

4. **External Dependency**:
   - Requires internet connectivity to Clerk API
   - Single point of failure (mitigated by 99.99% uptime SLA)
   - Privacy consideration: User email addresses stored on Clerk servers

## Alternatives Considered

### Alternative 1: NextAuth.js (Auth.js)
**Pros**: Open source, no vendor lock-in, full control
**Cons**: Requires database setup, custom UI, OAuth provider setup, session management complexity
**Rejected**: Would require 40-60 hours of development time for production-ready implementation. No built-in org management.

### Alternative 2: Auth0
**Pros**: Enterprise-grade, highly customizable, battle-tested
**Cons**: Expensive ($25-$240/month), complex setup, overkill for our needs
**Rejected**: Cost too high for current scale. UX not as polished as Clerk for developer experience.

### Alternative 3: AWS Cognito
**Pros**: AWS integration, scalable, free tier (50,000 MAU)
**Cons**: Poor developer experience, limited UI components, complex configuration
**Rejected**: DX significantly worse than Clerk. Would require custom UI development.

### Alternative 4: Custom JWT-Based Auth
**Pros**: Full control, no vendor lock-in, no monthly cost
**Cons**: 80-120 hours development, security risks, maintenance burden
**Rejected**: Not worth the time investment when Clerk's free tier covers our needs.

## Implementation Notes

**Phase 1: Basic Authentication** ✅ Complete
- Installed `@clerk/nextjs` package
- Configured middleware for session validation
- Created sign-in and sign-up pages
- Protected API routes with `requireAuthOrg()`

**Phase 2: RBAC & Authorization** ✅ Complete
- Created `auth_policies` table for fine-grained permissions
- Implemented policy caching (5-minute TTL) for performance
- Built role hierarchy (OWNER > ADMIN > ANALYST > VIEWER > CLIENT)
- Added permission functions (`canView`, `canDownload`, `canCreate`, etc.)

**Phase 3: Audit Logging** ✅ Complete
- Created `audit_log` table for tracking sensitive operations
- Implemented fallback logging (console + structured JSON) for 100% reliability
- Added audit logging to report downloads, job retries, policy changes

**Current Status**: All phases complete. Clerk authentication fully integrated with custom RBAC and audit logging.

## Security Considerations

1. **Session Tokens**: Clerk tokens validated on every request via middleware
2. **Org Scoping**: All database queries scoped to `org_id` from Clerk session
3. **Cross-Org Access**: Explicitly denied at multiple layers (middleware, API routes, database queries)
4. **Sensitive Operations**: Logged to audit trail with user context
5. **API Keys**: Separate `VALID_API_KEYS` system for programmatic access (non-user)

## References

- Clerk Documentation: https://clerk.com/docs
- Implementation Guide: `/AUTH_SETUP_GUIDE.md`
- Implementation Checklist: `/AUTH_IMPLEMENTATION_CHECKLIST.md`
- Security Review: `/AUTH_CODE_REVIEW.md`
- Authorization Library: `/frontend/lib/auth.ts` (511 lines)

---

**Last Reviewed**: October 21, 2025
