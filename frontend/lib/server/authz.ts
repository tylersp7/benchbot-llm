// TEMP FIX: Disabled server-only causing Vercel runtime errors
// import 'server-only';
import { withPgClient } from "./db";
import type { Role } from "../shared/types"; // Import Role from shared types
import {
  AccessContext,
  AccessOptions,
  AuditLogInput,
  PERMISSIONS,
} from "../shared/types"; // Import types from shared types

type PolicyRow = {
  allowed: boolean;
  resource: string;
  action: string;
};

const DEFAULT_FALLBACK_ROLES: Role[] = ["OWNER", "ADMIN"];

/**
 * Feature flag for database-driven authorization policies
 *
 * MIGRATION STRATEGY:
 * 1. Deploy with AUTH_DB_POLICIES=false (uses inline PERMISSIONS matrix)
 * 2. Run migration: postgres/migrations/072_auth_policies_audit_log.sql
 * 3. Set AUTH_DB_POLICIES=true in staging, run full test suite
 * 4. Enable in production after validation
 *
 * When disabled, falls back to the inline PERMISSIONS matrix from lib/shared/types.ts
 */
function dbPoliciesEnabled(): boolean {
  return process.env.AUTH_DB_POLICIES === "true";
}

/**
 * Inline permission check using the PERMISSIONS matrix
 * Used when AUTH_DB_POLICIES is disabled or database is unavailable
 */
function checkInlinePermission(
  role: Role | undefined,
  resource: string,
  action: string
): boolean {
  if (!role) {
    return false;
  }

  // Map resource/action combinations to PERMISSIONS matrix
  const permissionMap: Record<string, Role[]> = {
    // Report permissions
    "report:view": PERMISSIONS.canView,
    "report:download": PERMISSIONS.canDownload,
    "report:create": PERMISSIONS.canCreate,
    "report:delete": ["ADMIN", "OWNER"] as Role[],

    // Member permissions
    "member:view": PERMISSIONS.canView,
    "member:manage": PERMISSIONS.canManageMembers,

    // Settings permissions
    "settings:view": PERMISSIONS.canConfigure,
    "settings:update": PERMISSIONS.canConfigure,

    // Organization permissions
    "org:manage": ["OWNER"] as Role[],
    "org:delete": ["OWNER"] as Role[],

    // Dashboard permissions
    "dashboard:view": PERMISSIONS.canView,
    "dashboard:update": PERMISSIONS.canConfigure,

    // Model permissions
    "model:view": PERMISSIONS.canConfigure,
    "model:manage": ["OWNER"] as Role[],
  };

  const key = `${resource}:${action}`;
  const allowedRoles = permissionMap[key];

  if (!allowedRoles) {
    // Unknown permission - fall back to OWNER/ADMIN only
    return DEFAULT_FALLBACK_ROLES.includes(role);
  }

  return allowedRoles.includes(role);
}

/**
 * Custom error classes for better type safety
 * (Code Review Recommendation: Error Type Safety)
 */
export class ForbiddenError extends Error {
  status = 403;
  constructor(message = "Forbidden") {
    super(message);
    this.name = "ForbiddenError";
  }
}

export class BadRequestError extends Error {
  status = 400;
  constructor(message = "Bad Request") {
    super(message);
    this.name = "BadRequestError";
  }
}

const accessDenied = (): never => {
  throw new ForbiddenError();
};

/**
 * Policy cache for preventing N+1 queries
 * (Code Review Recommendation: Policy Caching)
 *
 * REASONING:
 * - Prevents multiple database queries for same policy checks
 * - TTL of 5 minutes balances freshness with performance
 * - Org-scoped keys prevent cross-org data leakage
 */
interface PolicyCacheEntry {
  allowed: boolean;
  expiresAt: number;
}

const policyCache = new Map<string, PolicyCacheEntry>();
const POLICY_CACHE_TTL = 5 * 60 * 1000; // 5 minutes

function getCachedPolicy(
  orgId: string,
  role: Role | undefined,
  resource: string,
  action: string
): boolean | null {
  const key = `${orgId}:${role || "null"}:${resource}:${action}`;
  const cached = policyCache.get(key);

  if (!cached) {
    return null;
  }

  if (Date.now() > cached.expiresAt) {
    policyCache.delete(key);
    return null;
  }

  return cached.allowed;
}

function setCachedPolicy(
  orgId: string,
  role: Role | undefined,
  resource: string,
  action: string,
  allowed: boolean
): void {
  const key = `${orgId}:${role || "null"}:${resource}:${action}`;
  policyCache.set(key, {
    allowed,
    expiresAt: Date.now() + POLICY_CACHE_TTL,
  });
}

/**
 * Clear policy cache for an organization
 * Call this when policies are updated
 */
export function clearPolicyCache(orgId?: string): void {
  if (orgId) {
    // Clear only policies for specific org
    for (const key of policyCache.keys()) {
      if (key.startsWith(`${orgId}:`)) {
        policyCache.delete(key);
      }
    }
  } else {
    // Clear all policies
    policyCache.clear();
  }
}

const resolveFallback = (
  role: Role | undefined,
  options?: AccessOptions
): boolean => {
  if (!role) {
    return false;
  }

  const allowedRoles = options?.fallbackRoles ?? DEFAULT_FALLBACK_ROLES;
  return allowedRoles.includes(role);
};

export async function requireAccess(
  context: AccessContext,
  resource: string,
  action: string,
  options?: AccessOptions
): Promise<void> {
  if (!context.orgId) {
    throw new BadRequestError("Organization context is required");
  }

  const role = context.role;

  // Feature flag: Use inline permissions when DB policies are disabled
  if (!dbPoliciesEnabled()) {
    const allowed = checkInlinePermission(role, resource, action);
    if (allowed) {
      return;
    }
    accessDenied();
  }

  // Check cache first (Code Review Recommendation: Policy Caching)
  const cachedResult = getCachedPolicy(context.orgId, role, resource, action);
  if (cachedResult !== null) {
    if (cachedResult) {
      return; // Access allowed (from cache)
    }
    accessDenied(); // Access denied (from cache)
  }

  // Cache miss - query database
  let policy: PolicyRow | null = null;
  let useInlineFallback = false;

  try {
    const fetchedPolicy = await withPgClient(async client => {
      // Try org-specific policy first, then fall back to global default
      const result = await client.query<PolicyRow>(
        `SELECT allowed, resource, action
         FROM auth_policies
         WHERE (org_id = $1 OR org_id = '*') AND role = $2 AND resource = $3 AND action = $4
         ORDER BY CASE WHEN org_id = $1 THEN 0 ELSE 1 END
         LIMIT 1`,
        [context.orgId, role ?? null, resource, action]
      );

      return (result.rowCount ?? 0) > 0 ? result.rows[0] : null;
    });
    policy = fetchedPolicy ?? null;
  } catch (error) {
    // Graceful degradation if auth_policies table doesn't exist yet
    // This allows the app to function while migrations are pending
    if (
      error instanceof Error &&
      error.message.includes('relation "auth_policies" does not exist')
    ) {
      console.warn(
        "[authz] auth_policies table not found - falling back to inline permissions. Run migrations: postgres/migrations/072_auth_policies_audit_log.sql"
      );
      useInlineFallback = true;
    } else {
      // Re-throw unexpected errors
      throw error;
    }
  }

  // Fallback to inline permissions if DB unavailable
  if (useInlineFallback) {
    const allowed = checkInlinePermission(role, resource, action);
    if (allowed) {
      return;
    }
    accessDenied();
  }

  if (policy) {
    // Cache the policy result
    setCachedPolicy(context.orgId, role, resource, action, policy.allowed);

    if (policy.allowed) {
      return;
    }

    accessDenied();
  }

  // No explicit policy - check fallback roles
  const fallbackAllowed = resolveFallback(role, options);

  // Cache the fallback decision
  setCachedPolicy(context.orgId, role, resource, action, fallbackAllowed);

  if (fallbackAllowed) {
    return;
  }

  accessDenied();
}

/**
 * Fallback audit logging mechanism
 * (Code Review Recommendation: Audit Log Fallback)
 *
 * REASONING:
 * - Ensures audit trail is never lost, even if database is unavailable
 * - Structured JSON logging to stderr for log aggregation services
 * - Can be ingested by external logging services (CloudWatch, DataDog, etc.)
 *
 * DESIGN DECISIONS:
 * - Uses structured JSON for easy parsing by log aggregators
 * - Includes timestamp, severity, and all audit data
 * - Falls back to console.error (stderr) which is captured by most log drains
 */
function logAuditFallback(entry: AuditLogInput, error: unknown): void {
  const fallbackEntry = {
    timestamp: new Date().toISOString(),
    severity: "ERROR",
    message: "Audit log database write failed - fallback to structured logging",
    audit: {
      orgId: entry.orgId,
      userId: entry.userId || null,
      action: entry.action,
      resource: entry.resource || null,
      refId: entry.refId || null,
      meta: entry.meta || {},
    },
    error:
      error instanceof Error
        ? {
            name: error.name,
            message: error.message,
            // Don't log full stack trace in production
            ...(process.env.NODE_ENV !== "production" && {
              stack: error.stack,
            }),
          }
        : String(error),
    source: "authz.logAudit",
  };

  // Log to stderr as structured JSON (captured by log drains)
  console.error(JSON.stringify(fallbackEntry));

  // Optional: Send to external logging service
  // Example: await sendToDataDog(fallbackEntry);
  // Example: await sendToCloudWatch(fallbackEntry);
}

export async function logAudit(entry: AuditLogInput): Promise<void> {
  if (!entry.orgId) {
    return;
  }

  try {
    await withPgClient(async client => {
      await client.query(
        `INSERT INTO audit_log (org_id, user_id, action, resource, ref_id, meta)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          entry.orgId,
          entry.userId ?? null,
          entry.action,
          entry.resource ?? null,
          entry.refId ?? null,
          entry.meta ?? {},
        ]
      );
    });
  } catch (error) {
    // Check if audit_log table doesn't exist yet
    if (
      error instanceof Error &&
      error.message.includes('relation "audit_log" does not exist')
    ) {
      console.warn(
        "[authz] audit_log table not found - using fallback logging. Run migrations: postgres/migrations/072_auth_policies_audit_log.sql"
      );
    }

    // Use fallback logging mechanism (Code Review Recommendation)
    logAuditFallback(entry, error);

    // Additional development logging
    if (process.env.NODE_ENV !== "production") {
      // eslint-disable-next-line no-console
      console.warn(
        "[BenchBot][audit]",
        "Failed to persist audit log to database - using fallback",
        error
      );
    }
  }
}
