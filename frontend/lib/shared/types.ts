export type Role = "OWNER" | "ADMIN" | "ANALYST" | "VIEWER" | "CLIENT";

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
export const ROLE_HIERARCHY: Role[] = [
  "CLIENT",
  "VIEWER",
  "ANALYST",
  "ADMIN",
  "OWNER",
];

/**
 * Permission matrix by role
 */
export const PERMISSIONS = {
  canView: ["CLIENT", "VIEWER", "ANALYST", "ADMIN", "OWNER"] as Role[],
  canDownload: ["CLIENT", "VIEWER", "ANALYST", "ADMIN", "OWNER"] as Role[],
  canCreate: ["ANALYST", "ADMIN", "OWNER"] as Role[],
  canManageMembers: ["ADMIN", "OWNER"] as Role[],
  canConfigure: ["ADMIN", "OWNER"] as Role[],
  canTransferOwnership: ["OWNER"] as Role[],
} as const;

// Also need to move AuditAction and AuditLogEntry types here
export type AuditAction =
  | "report.view"
  | "report.download"
  | "report.generate"
  | "report.delete"
  | "member.invite"
  | "member.remove"
  | "member.role_change"
  | "settings.update"
  | "org.create"
  | "org.delete";

export interface AuditLogEntry {
  orgId: string;
  userId: string;
  action: AuditAction;
  targetType?: string;
  targetId?: string;
  metadata?: Record<string, unknown>;
  timestamp: Date;
}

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
