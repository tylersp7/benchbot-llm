/**
 * BenchBot Authentication & Authorization (Spec #5)
 *
 * REASONING:
 * Provides server-side authentication and org-based authorization using Clerk.
 * Implements multi-tenancy with role-based access control (RBAC).
 *
 * DESIGN DECISIONS:
 * - Clerk for authentication (OAuth, magic links, org management)
 * - Server-side only checks (never rely on client)
 * - Role hierarchy: OWNER > ADMIN > ANALYST > VIEWER > CLIENT
 * - Every query filtered by orgId for data isolation
 *
 * SECURITY:
 * - All auth checks happen server-side
 * - Org membership validated on every request
 * - Cross-org access explicitly denied
 * - Audit logging for sensitive actions
 */

import { auth, clerkClient } from '@clerk/nextjs/server';
import type { NextApiRequest } from 'next';
import { logAudit } from './authz';

// ============================================================================
// TYPES & CONSTANTS
// ============================================================================

export type Role = 'OWNER' | 'ADMIN' | 'ANALYST' | 'VIEWER' | 'CLIENT';

export type AuthContext = {
  userId: string;
  orgId: string;
  orgSlug?: string;
  orgName?: string;
  role?: Role;
};

/**
 * Role hierarchy for permission checks
 * Higher index = more permissions
 */
const ROLE_HIERARCHY: Role[] = ['CLIENT', 'VIEWER', 'ANALYST', 'ADMIN', 'OWNER'];

/**
 * Permission matrix by role
 */
export const PERMISSIONS = {
  canView: ['CLIENT', 'VIEWER', 'ANALYST', 'ADMIN', 'OWNER'] as Role[],
  canDownload: ['CLIENT', 'VIEWER', 'ANALYST', 'ADMIN', 'OWNER'] as Role[],
  canCreate: ['ANALYST', 'ADMIN', 'OWNER'] as Role[],
  canManageMembers: ['ADMIN', 'OWNER'] as Role[],
  canConfigure: ['ADMIN', 'OWNER'] as Role[],
  canTransferOwnership: ['OWNER'] as Role[],
} as const;

// ============================================================================
// CORE AUTH FUNCTIONS
// ============================================================================

/**
 * Get authenticated user context from Clerk
 *
 * REASONING:
 * Central function to extract auth context from Clerk session.
 * Returns null if not authenticated (for optional auth checks).
 *
 * @returns AuthContext or null if not authenticated
 */
export async function getAuthContext(): Promise<AuthContext | null> {
  try {
    const { userId, orgId } = auth();

    if (!userId) {
      return null;
    }

    // Org is optional in some flows (user profile, org selection)
    if (!orgId) {
      return { userId, orgId: '' };
    }

    // Fetch org details from Clerk
    const org = await clerkClient.organizations.getOrganization({
      organizationId: orgId
    });

    return {
      userId,
      orgId,
      orgSlug: org.slug || undefined,
      orgName: org.name,
    };
  } catch {
    return null;
  }
}

/**
 * Require authenticated user with active organization
 *
 * REASONING:
 * Most protected routes/APIs require both user and org context.
 * Throws appropriate HTTP errors for middleware/API routes.
 *
 * @throws Response with 401 if not authenticated
 * @throws Response with 403 if no active org
 * @returns AuthContext
 */
export async function requireAuthOrg(): Promise<AuthContext> {
  const { userId, orgId } = auth();

  //-- ADDED FOR DEBUGGING --//
  console.log('[auth] requireAuthOrg: auth() result', { userId, orgId });
  //-- END ADDED FOR DEBUGGING --//

  if (!userId) {
    throw new Response('Unauthorized - Please sign in', { status: 401 });
  }

  if (!orgId) {
    throw new Response('Organization required - Please select an organization', {
      status: 403
    });
  }

  try {
    // Fetch org details
    const org = await clerkClient.organizations.getOrganization({
      organizationId: orgId
    });

    return {
      userId,
      orgId,
      orgSlug: org.slug || undefined,
      orgName: org.name,
    };
  } catch {
    throw new Response('Failed to verify organization', { status: 500 });
  }
}

/**
 * Get user's role in the organization
 *
 * REASONING:
 * Role determines permissions. In MVP, we use Clerk's org roles directly.
 * In future, this can query a Membership table in your DB for custom roles.
 *
 * TODO: Replace with DB lookup when Membership table is implemented
 *
 * @param orgId Organization ID
 * @param userId User ID
 * @returns User's role in the organization
 */
export async function getAppRole(orgId: string, userId: string): Promise<Role> {
  try {
    // Get user's membership in the org from Clerk
    const membership = await clerkClient.organizations.getOrganizationMembership({
      organizationId: orgId,
      userId,
    });

    // Map Clerk roles to app roles
    // Clerk roles: 'org:admin', 'org:member', custom roles
    const clerkRole = membership.role;

    // Simple mapping (customize based on your Clerk org role setup)
    if (clerkRole === 'org:admin') return 'ADMIN';
    if (clerkRole === 'org:owner') return 'OWNER';

    // Default to VIEWER for members
    // TODO: Query DB Membership table for fine-grained roles
    return 'VIEWER';
  } catch {
    // Default to most restrictive role
    return 'CLIENT';
  }
}

/**
 * Require specific role(s) for access
 *
 * REASONING:
 * Enforces RBAC on protected routes and APIs.
 * Checks both authentication and authorization.
 *
 * @param minRoles Array of allowed roles
 * @throws Response with 401/403 if unauthorized
 * @returns AuthContext with role
 */
export async function requireRole(minRoles: Role[] = ['VIEWER']): Promise<AuthContext> {
  const ctx = await requireAuthOrg();
  const role = await getAppRole(ctx.orgId, ctx.userId);
  ctx.role = role;

  // Check if user's role is in allowed roles
  const isAuthorized = minRoles.includes(role) ||
    hasPermission(role, minRoles);

  if (!isAuthorized) {
    throw new Response(
      `Forbidden - Required role: ${minRoles.join(' or ')}`,
      { status: 403 }
    );
  }

  return ctx;
}

/**
 * Check if role has permission based on hierarchy
 *
 * REASONING:
 * Role hierarchy allows higher roles to access lower role permissions.
 * OWNER can do everything ADMIN can do, etc.
 *
 * @param userRole User's current role
 * @param allowedRoles Roles that have permission
 * @returns True if user has permission
 */
export function hasPermission(userRole: Role, allowedRoles: Role[]): boolean {
  const userLevel = ROLE_HIERARCHY.indexOf(userRole);
  const minLevel = Math.min(...allowedRoles.map(r => ROLE_HIERARCHY.indexOf(r)));
  return userLevel >= minLevel;
}

/**
 * Verify org ownership of a resource
 *
 * REASONING:
 * Prevents cross-org data access by validating resource ownership.
 * Critical for multi-tenant security.
 *
 * @param resourceOrgId Organization ID from the resource
 * @param authOrgId Organization ID from auth context
 * @throws Response with 403 if cross-org access attempt
 */
export function requireSameOrg(resourceOrgId: string, authOrgId: string): void {
  if (resourceOrgId !== authOrgId) {
    throw new Response(
      'Forbidden - Cross-organization access denied',
      { status: 403 }
    );
  }
}

// ============================================================================
// API ROUTE HELPERS
// ============================================================================

/**
 * Extract and validate auth context from API request
 *
 * REASONING:
 * Pages Router API routes need helper to extract auth from request.
 * Provides consistent error handling.
 *
 * @param req NextApiRequest
 * @param minRoles Required roles
 * @returns AuthContext with role
 */
export async function authenticateApiRequest(
  _req: NextApiRequest,
  minRoles: Role[] = ['VIEWER']
): Promise<AuthContext> {
  try {
    return await requireRole(minRoles);
  } catch (error) {
    const err = error as { status?: number; message?: string };
    const status = err.status ?? 500;
    const message = err.message ?? 'Authentication failed';
    throw { status, message };
  }
}

/**
 * Validate API request payload includes required orgId
 *
 * REASONING:
 * All report operations should be org-scoped for security.
 * Validates payload and checks org ownership.
 *
 * @param payload Request payload
 * @param authContext Auth context from session
 * @throws Error if validation fails
 */
export function validateOrgScopedRequest(
  payload: Record<string, unknown> | null | undefined,
  authContext: AuthContext
): void {
  if (!payload) {
    throw { status: 400, message: 'Missing request payload' };
  }

  // If payload includes orgId, it must match auth context
  if (payload.orgId && payload.orgId !== authContext.orgId) {
    throw { status: 403, message: 'Cross-organization access denied' };
  }

  // If payload includes report with orgId, validate it
  if (payload.report?.orgId && payload.report.orgId !== authContext.orgId) {
    throw { status: 403, message: 'Cross-organization access denied' };
  }
}

// ============================================================================
// PERMISSION CHECK HELPERS
// ============================================================================

/**
 * Check if user can perform an action
 *
 * @param role User's role
 * @param action Permission action
 * @returns True if user has permission
 */
export function can(role: Role, action: keyof typeof PERMISSIONS): boolean {
  return PERMISSIONS[action].includes(role);
}

/**
 * Check if user can view reports
 */
export function canView(role: Role): boolean {
  return can(role, 'canView');
}

/**
 * Check if user can download reports
 */
export function canDownload(role: Role): boolean {
  return can(role, 'canDownload');
}

/**
 * Check if user can create/run reports
 */
export function canCreate(role: Role): boolean {
  return can(role, 'canCreate');
}

/**
 * Check if user can manage organization members
 */
export function canManageMembers(role: Role): boolean {
  return can(role, 'canManageMembers');
}

/**
 * Check if user can configure organization settings
 */
export function canConfigure(role: Role): boolean {
  return can(role, 'canConfigure');
}

// ============================================================================
// AUDIT LOGGING
// ============================================================================

export type AuditAction =
  | 'report.view'
  | 'report.download'
  | 'report.generate'
  | 'report.delete'
  | 'member.invite'
  | 'member.remove'
  | 'member.role_change'
  | 'settings.update'
  | 'org.create'
  | 'org.delete';

export interface AuditLogEntry {
  orgId: string;
  userId: string;
  action: AuditAction;
  targetType?: string;
  targetId?: string;
  metadata?: Record<string, unknown>;
  timestamp: Date;
}

/**
 * Log audit event
 *
 * REASONING:
 * Track sensitive actions for security and compliance.
 * In MVP, logs to console. In production, write to DB.
 *
 * TODO: Implement database persistence
 *
 * @param entry Audit log entry
 */
export async function audit(entry: AuditLogEntry): Promise<void> {
  const payload = {
    ...entry,
    timestamp: entry.timestamp.toISOString(),
  };

  await logAudit({
    orgId: entry.orgId,
    userId: entry.userId,
    action: entry.action,
    resource: entry.targetType,
    refId: entry.targetId,
    meta: entry.metadata,
  });

  if (process.env.NODE_ENV !== 'production') {
    // eslint-disable-next-line no-console
    console.info('[AUDIT]', JSON.stringify(payload));
  }
}

/**
 * Audit helper for report downloads
 */
export async function auditReportDownload(
  ctx: AuthContext,
  reportId: string,
  format: 'pdf' | 'xlsx' | 'csv'
): Promise<void> {
  await audit({
    orgId: ctx.orgId,
    userId: ctx.userId,
    action: 'report.download',
    targetType: 'report',
    targetId: reportId,
    metadata: { format },
    timestamp: new Date(),
  });
}

/**
 * Audit helper for report generation
 */
export async function auditReportGeneration(
  ctx: AuthContext,
  reportData: { clientSlug?: string; currentWeekEnd?: string }
): Promise<void> {
  await audit({
    orgId: ctx.orgId,
    userId: ctx.userId,
    action: 'report.generate',
    targetType: 'report',
    metadata: {
      clientSlug: reportData.clientSlug,
      weekEnd: reportData.currentWeekEnd,
    },
    timestamp: new Date(),
  });
}
