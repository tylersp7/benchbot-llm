// TEMP FIX: Disabled server-only causing Vercel runtime errors
// import 'server-only';
import { getAuth, clerkClient } from "@clerk/nextjs/server";
import type { NextApiRequest } from "next";
import { logAudit } from "./authz";
import { createLogger } from "../logger";
import {
  Role,
  AuthContext,
  ROLE_HIERARCHY,
  PERMISSIONS,
  AuditLogEntry,
  AuditLogInput,
} from "../shared/types"; // Import from shared types

export type { Role, AuthContext };

const createAuthLogger = () => {
  const logger = createLogger();
  logger.setContext("module", "server/auth");
  return logger;
};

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
 * @param req NextApiRequest (required for Pages Router)
 * @returns AuthContext or null if not authenticated
 */
export async function getAuthContext(
  req: NextApiRequest
): Promise<AuthContext | null> {
  try {
    const { userId, orgId } = getAuth(req);

    if (!userId) {
      return null;
    }

    // Org is optional in some flows (user profile, org selection)
    if (!orgId) {
      return { userId, orgId: "", orgSlug: "", orgName: "" };
    }

    // Fetch org details from Clerk (clerkClient is a function in Clerk v5)
    const client = await clerkClient();
    const org = await client.organizations.getOrganization({
      organizationId: orgId,
    });

    const orgSlug = org.slug ?? "";
    const orgName = org.name ?? "";

    return {
      userId,
      orgId,
      orgSlug,
      orgName,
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
 * @param req NextApiRequest (required for Pages Router)
 * @throws Response with 401 if not authenticated
 * @throws Response with 403 if no active org
 * @returns AuthContext
 */
export async function requireAuthOrg(
  req: NextApiRequest
): Promise<AuthContext> {
  const { userId, orgId } = getAuth(req);

  const logger = createAuthLogger();
  logger.debug("requireAuthOrg context", {
    context: { userId, orgId },
    tags: ["auth", "requireAuthOrg"],
  });

  if (!userId) {
    throw {
      status: 401,
      message: "Unauthorized - Please sign in to access this resource",
    };
  }

  if (!orgId) {
    throw {
      status: 403,
      message:
        "Organization required - Please create or select an organization to continue",
      code: "NO_ORGANIZATION",
    };
  }

  try {
    // Fetch org details (clerkClient is a function in Clerk v5)
    const client = await clerkClient();
    const org = await client.organizations.getOrganization({
      organizationId: orgId,
    });

    const orgSlug = org.slug ?? "";
    const orgName = org.name ?? "";

    return {
      userId,
      orgId,
      orgSlug,
      orgName,
    };
  } catch {
    throw new Response("Failed to verify organization", { status: 500 });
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
  const logger = createAuthLogger();
  try {
    // Get user's membership in the org from Clerk (clerkClient is a function in Clerk v5)
    const client = await clerkClient();

    // Clerk v5 uses getOrganizationMembershipList (not getOrganizationMembership)
    // Returns { data: OrganizationMembership[], totalCount: number }
    const response = await client.organizations.getOrganizationMembershipList({
      organizationId: orgId,
      userId: [userId], // userId parameter accepts an array
    });

    // Check if user has membership in this org
    const membership = (response.data ?? []).find(
      member => Boolean(member) && typeof member.role === "string"
    );

    if (!membership || !membership.role) {
      logger.error("User not a member of organization", undefined, {
        context: { userId, orgId },
        tags: ["auth", "getAppRole", "membership-missing"],
      });
      return "CLIENT"; // No membership = most restrictive role
    }

    // DEBUG: Log the full membership object to see what Clerk returns
    logger.debug("Clerk membership fetched", {
      context: {
        userId,
        orgId,
        role: membership.role,
        permissions: membership.permissions,
        publicMetadata: membership.publicMetadata,
        createdAt: membership.createdAt,
      },
      tags: ["auth", "getAppRole", "membership"],
    });

    // Map Clerk roles to app roles
    // Clerk standard roles: 'admin' (creator), 'basic_member' (invited users)
    const clerkRole = membership.role ?? "";

    // Map based on actual Clerk role strings
    // Note: The org creator gets 'admin' role by default in Clerk
    if (clerkRole === "admin") return "OWNER"; // Org creator/admin should be OWNER
    if (clerkRole === "org:admin") return "OWNER"; // Also check prefixed version
    if (clerkRole === "basic_member") return "ANALYST"; // Members can analyze data
    if (clerkRole === "org:member") return "ANALYST"; // Also check prefixed version

    // Default to VIEWER for unknown roles
    logger.warn("Unknown Clerk role", {
      context: { clerkRole, userId, orgId },
      tags: ["auth", "getAppRole", "unknown-role"],
    });
    return "VIEWER";
  } catch (error) {
    logger.error(
      "Failed to determine application role",
      error instanceof Error ? error : undefined,
      {
        context: { userId, orgId },
        tags: ["auth", "getAppRole", "error"],
      }
    );
    // Default to most restrictive role
    return "CLIENT";
  }
}

/**
 * Require specific role(s) for access
 *
 * REASONING:
 * Enforces RBAC on protected routes and APIs.
 * Checks both authentication and authorization.
 *
 * @param req NextApiRequest (required for Pages Router)
 * @param minRoles Array of allowed roles
 * @throws Response with 401/403 if unauthorized
 * @returns AuthContext with role
 */
export async function requireRole(
  req: NextApiRequest,
  minRoles: Role[] = ["VIEWER"]
): Promise<AuthContext> {
  const ctx = await requireAuthOrg(req);
  const role = await getAppRole(ctx.orgId, ctx.userId);
  ctx.role = role;

  // Check if user's role is in allowed roles
  const isAuthorized = minRoles.includes(role) || hasPermission(role, minRoles);

  if (!isAuthorized) {
    throw {
      status: 403,
      message: `Forbidden - Required role: ${minRoles.join(" or ")}, you have: ${role}`,
    };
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
  const minLevel = Math.min(
    ...allowedRoles.map(r => ROLE_HIERARCHY.indexOf(r))
  );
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
    throw new Response("Forbidden - Cross-organization access denied", {
      status: 403,
    });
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
  req: NextApiRequest,
  minRoles: Role[] = ["VIEWER"]
): Promise<AuthContext> {
  try {
    const useDbPolicies = process.env.AUTH_DB_POLICIES === "true";
    const effectiveRoles = useDbPolicies
      ? (["CLIENT", "VIEWER", "ANALYST", "ADMIN", "OWNER"] as Role[])
      : minRoles;

    return await requireRole(req, effectiveRoles);
  } catch (error) {
    const err = error as { status?: number; message?: string };
    const status = err.status ?? 500;
    const message = err.message ?? "Authentication failed";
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
    throw { status: 400, message: "Missing request payload" };
  }

  // If payload includes orgId, it must match auth context
  const payloadOrgId = typeof payload.orgId === "string" ? payload.orgId : null;

  if (payloadOrgId && payloadOrgId !== authContext.orgId) {
    throw { status: 403, message: "Cross-organization access denied" };
  }

  // If payload includes report with orgId, validate it
  const reportOrgId =
    typeof payload.report === "object" &&
    payload.report !== null &&
    "orgId" in payload.report &&
    typeof (payload.report as { orgId?: unknown }).orgId === "string"
      ? (payload.report as { orgId: string }).orgId
      : null;

  if (reportOrgId && reportOrgId !== authContext.orgId) {
    throw { status: 403, message: "Cross-organization access denied" };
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
  return can(role, "canView");
}

/**
 * Check if user can download reports
 */
export function canDownload(role: Role): boolean {
  return can(role, "canDownload");
}

/**
 * Check if user can create/run reports
 */
export function canCreate(role: Role): boolean {
  return can(role, "canCreate");
}

/**
 * Check if user can manage organization members
 */
export function canManageMembers(role: Role): boolean {
  return can(role, "canManageMembers");
}

/**
 * Check if user can configure organization settings
 */
export function canConfigure(role: Role): boolean {
  return can(role, "canConfigure");
}

// ============================================================================
// AUDIT LOGGING
// ============================================================================

/**
 * Log audit event
 *
 * REASONING:
 * Track sensitive actions for security and compliance.
 * Logs to database via logAudit, with console fallback for development.
 *
 * @param entry Audit log entry
 */
export async function audit(entry: AuditLogEntry): Promise<void> {
  const payload = {
    ...entry,
    timestamp: entry.timestamp.toISOString(),
  };

  const resource = entry.targetType ?? "unknown";
  const refId = entry.targetId ?? "untracked";
  const logPayload: AuditLogInput = {
    orgId: entry.orgId,
    userId: entry.userId,
    action: entry.action,
    resource,
    refId,
  };

  if (entry.metadata) {
    logPayload.meta = entry.metadata;
  }

  // This will need to be updated to point to the new authz location
  await logAudit(logPayload);

  if (process.env.NODE_ENV !== "production") {
    const logger = createAuthLogger();
    logger.info("Audit event", {
      context: payload,
      tags: ["auth", "audit"],
    });
  }
}

/**
 * Audit helper for report downloads
 */
export async function auditReportDownload(
  ctx: AuthContext,
  reportId: string,
  format: "pdf" | "xlsx" | "csv"
): Promise<void> {
  await audit({
    orgId: ctx.orgId,
    userId: ctx.userId,
    action: "report.download",
    targetType: "report",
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
    action: "report.generate",
    targetType: "report",
    metadata: {
      clientSlug: reportData.clientSlug,
      weekEnd: reportData.currentWeekEnd,
    },
    timestamp: new Date(),
  });
}

/**
 * Check if role can manage global models (train, activate, delete)
 *
 * REASONING: Model management is admin-only functionality
 */
export function canManageModels(role: Role): boolean {
  return ["OWNER", "ADMIN"].includes(role);
}

/**
 * Check if role can view global models (list, inspect)
 *
 * REASONING: Analysts and above can view model information for forecasting insights
 */
export function canViewModels(role: Role): boolean {
  return ["OWNER", "ADMIN", "ANALYST"].includes(role);
}
