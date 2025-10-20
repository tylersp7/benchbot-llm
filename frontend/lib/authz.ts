import { withPgClient } from "./db/client";
import type { Role } from "./auth";

export interface AccessContext {
  orgId: string;
  userId: string;
  role?: Role;
}

export interface AccessOptions {
  /**
   * Roles allowed to proceed when no explicit policy row exists.
   * Defaults to OWNER and ADMIN.
   */
  fallbackRoles?: Role[];
}

export interface AuditLogInput {
  orgId: string;
  userId?: string | null;
  action: string;
  resource?: string;
  refId?: string;
  meta?: Record<string, unknown>;
}

type PolicyRow = {
  allowed: boolean;
};

const DEFAULT_FALLBACK_ROLES: Role[] = ["OWNER", "ADMIN"];

const accessDenied = (): never => {
  throw { status: 403, message: "Forbidden" };
};

const resolveFallback = (role: Role | undefined, options?: AccessOptions): boolean => {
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
    throw { status: 400, message: "Organization context is required" };
  }

  const role = context.role;

  const policy = await withPgClient(async client => {
    const result = await client.query<PolicyRow>(
      `SELECT allowed
       FROM auth_policies
       WHERE org_id = $1 AND role = $2 AND resource = $3 AND action = $4
       LIMIT 1`,
      [context.orgId, role ?? null, resource, action]
    );

    return result.rowCount > 0 ? result.rows[0] : null;
  });

  if (policy) {
    if (policy.allowed) {
      return;
    }

    accessDenied();
  }

  if (resolveFallback(role, options)) {
    return;
  }

  accessDenied();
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
    if (process.env.NODE_ENV !== "production") {
      // eslint-disable-next-line no-console
      console.warn("[BenchBot][audit]", "Failed to persist audit log", error);
    }
  }
}
