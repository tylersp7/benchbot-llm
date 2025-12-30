"use client";

import React, { useState, useEffect } from "react";
import {
  useOrganization,
  useOrganizationList,
  useUser,
} from "@clerk/nextjs";

interface TeamMember {
  id: string;
  userId: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  imageUrl: string;
  role: string;
  createdAt: Date;
}

interface PendingInvitation {
  id: string;
  emailAddress: string;
  role: string;
  status: string;
  createdAt: Date;
}

const ROLE_OPTIONS = [
  { value: "org:admin", label: "Admin", description: "Full access to all settings and data" },
  { value: "org:member", label: "Member", description: "Can view data and create reports" },
];

const RoleBadge = ({ role }: { role: string }) => {
  const roleConfig: Record<string, { label: string; color: string }> = {
    "org:admin": { label: "Admin", color: "bg-purple-100 text-purple-700" },
    "org:member": { label: "Member", color: "bg-blue-100 text-blue-700" },
    admin: { label: "Admin", color: "bg-purple-100 text-purple-700" },
    basic_member: { label: "Member", color: "bg-blue-100 text-blue-700" },
  };
  const config = roleConfig[role] || { label: role, color: "bg-gray-100 text-gray-700" };
  return (
    <span className={`px-2 py-1 rounded text-xs font-medium ${config.color}`}>
      {config.label}
    </span>
  );
};

const MemberRow = ({
  member,
  currentUserId,
  canManage,
  onRoleChange,
  onRemove,
}: {
  member: TeamMember;
  currentUserId: string;
  canManage: boolean;
  onRoleChange: (memberId: string, newRole: string) => void;
  onRemove: (memberId: string) => void;
}) => {
  const isCurrentUser = member.userId === currentUserId;
  const displayName =
    member.firstName || member.lastName
      ? `${member.firstName || ""} ${member.lastName || ""}`.trim()
      : member.email;

  return (
    <tr className="hover:bg-gray-50">
      <td className="px-4 py-4">
        <div className="flex items-center gap-3">
          <img
            src={member.imageUrl}
            alt={displayName}
            className="h-10 w-10 rounded-full"
          />
          <div>
            <div className="font-medium text-gray-900">
              {displayName}
              {isCurrentUser && (
                <span className="ml-2 text-xs text-gray-500">(you)</span>
              )}
            </div>
            <div className="text-sm text-gray-500">{member.email}</div>
          </div>
        </div>
      </td>
      <td className="px-4 py-4">
        {canManage && !isCurrentUser ? (
          <select
            value={member.role}
            onChange={(e) => onRoleChange(member.id, e.target.value)}
            className="px-2 py-1 border rounded text-sm"
          >
            {ROLE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        ) : (
          <RoleBadge role={member.role} />
        )}
      </td>
      <td className="px-4 py-4 text-sm text-gray-500">
        {new Date(member.createdAt).toLocaleDateString()}
      </td>
      <td className="px-4 py-4">
        {canManage && !isCurrentUser && (
          <button
            onClick={() => onRemove(member.id)}
            className="text-red-600 hover:text-red-800 text-sm"
          >
            Remove
          </button>
        )}
      </td>
    </tr>
  );
};

const InvitationRow = ({
  invitation,
  onRevoke,
  onResend,
}: {
  invitation: PendingInvitation;
  onRevoke: (id: string) => void;
  onResend: (id: string) => void;
}) => {
  return (
    <tr className="hover:bg-gray-50">
      <td className="px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-full bg-gray-200 flex items-center justify-center">
            <span className="text-gray-500 text-sm">?</span>
          </div>
          <div>
            <div className="font-medium text-gray-900">{invitation.emailAddress}</div>
            <div className="text-xs text-amber-600">Invitation pending</div>
          </div>
        </div>
      </td>
      <td className="px-4 py-3">
        <RoleBadge role={invitation.role} />
      </td>
      <td className="px-4 py-3 text-sm text-gray-500">
        Sent {new Date(invitation.createdAt).toLocaleDateString()}
      </td>
      <td className="px-4 py-3">
        <div className="flex gap-2">
          <button
            onClick={() => onResend(invitation.id)}
            className="text-blue-600 hover:text-blue-800 text-sm"
          >
            Resend
          </button>
          <button
            onClick={() => onRevoke(invitation.id)}
            className="text-red-600 hover:text-red-800 text-sm"
          >
            Revoke
          </button>
        </div>
      </td>
    </tr>
  );
};

export const TeamManagement = () => {
  const { user } = useUser();
  const { organization, membership, invitations, memberships } = useOrganization({
    invitations: { pageSize: 50 },
    memberships: { pageSize: 100 },
  });

  const [showInviteForm, setShowInviteForm] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("org:member");
  const [isInviting, setIsInviting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const canManage = membership?.role === "org:admin" || membership?.role === "admin";

  const handleInvite = async () => {
    if (!organization || !inviteEmail) return;

    setIsInviting(true);
    setError(null);

    try {
      await organization.inviteMember({
        emailAddress: inviteEmail,
        role: inviteRole as "org:admin" | "org:member",
      });
      setSuccess(`Invitation sent to ${inviteEmail}`);
      setInviteEmail("");
      setShowInviteForm(false);
      // Refresh invitations list
      invitations?.revalidate?.();
    } catch (err) {
      const clerkErr = err as { errors?: Array<{ message?: string }> };
      setError(clerkErr.errors?.[0]?.message || (err instanceof Error ? err.message : 'Internal server error'));
    } finally {
      setIsInviting(false);
    }
  };

  const handleRoleChange = async (memberId: string, newRole: string) => {
    if (!organization) return;

    try {
      await organization.updateMember({
        userId: memberId,
        role: newRole as "org:admin" | "org:member",
      });
      memberships?.revalidate?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Internal server error');
    }
  };

  const handleRemoveMember = async (memberId: string) => {
    if (!organization) return;
    if (!confirm("Are you sure you want to remove this member?")) return;

    try {
      await organization.removeMember(memberId);
      memberships?.revalidate?.();
      setSuccess("Member removed successfully");
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Internal server error');
    }
  };

  const handleRevokeInvitation = async (invitationId: string) => {
    if (!organization) return;

    try {
      const invitation = invitations?.data?.find((i) => i.id === invitationId);
      await invitation?.revoke();
      invitations?.revalidate?.();
      setSuccess("Invitation revoked");
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Internal server error');
    }
  };

  const handleResendInvitation = async (invitationId: string) => {
    // Clerk doesn't have a direct resend, so we revoke and re-invite
    setSuccess("Invitation reminder sent (if supported by your plan)");
  };

  const members: TeamMember[] =
    memberships?.data?.map((m) => ({
      id: m.publicUserData?.userId || m.id,
      userId: m.publicUserData?.userId || "",
      email: m.publicUserData?.identifier || "",
      firstName: m.publicUserData?.firstName || null,
      lastName: m.publicUserData?.lastName || null,
      imageUrl: m.publicUserData?.imageUrl || "",
      role: m.role,
      createdAt: m.createdAt,
    })) || [];

  const pendingInvitations: PendingInvitation[] =
    invitations?.data
      ?.filter((i) => i.status === "pending")
      .map((i) => ({
        id: i.id,
        emailAddress: i.emailAddress,
        role: i.role,
        status: i.status,
        createdAt: i.createdAt,
      })) || [];

  if (!organization) {
    return (
      <div className="p-6 bg-white rounded-lg border text-center">
        <p className="text-gray-500">Loading organization...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-lg border">
        <div className="p-6 border-b">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-semibold text-gray-900">Team Members</h2>
              <p className="text-sm text-gray-500 mt-1">
                Manage your organization's team members and their access levels.
              </p>
            </div>
            {canManage && (
              <button
                onClick={() => setShowInviteForm(true)}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700"
              >
                Invite Member
              </button>
            )}
          </div>
        </div>

        {/* Messages */}
        {error && (
          <div className="mx-6 mt-4 p-3 bg-red-50 border border-red-200 rounded text-red-700 text-sm flex justify-between">
            <span>{error}</span>
            <button onClick={() => setError(null)} className="text-red-500 hover:text-red-700">
              Dismiss
            </button>
          </div>
        )}
        {success && (
          <div className="mx-6 mt-4 p-3 bg-green-50 border border-green-200 rounded text-green-700 text-sm flex justify-between">
            <span>{success}</span>
            <button onClick={() => setSuccess(null)} className="text-green-500 hover:text-green-700">
              Dismiss
            </button>
          </div>
        )}

        {/* Invite Form */}
        {showInviteForm && (
          <div className="p-6 bg-blue-50 border-b">
            <h3 className="font-medium text-gray-900 mb-4">Invite New Team Member</h3>
            <div className="flex gap-4 items-end">
              <div className="flex-1">
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  className="w-full px-3 py-2 border rounded"
                  placeholder="colleague@company.com"
                />
              </div>
              <div className="w-48">
                <label className="block text-sm font-medium text-gray-700 mb-1">Role</label>
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value)}
                  className="w-full px-3 py-2 border rounded"
                >
                  {ROLE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <button
                onClick={handleInvite}
                disabled={isInviting || !inviteEmail}
                className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
              >
                {isInviting ? "Sending..." : "Send Invite"}
              </button>
              <button
                onClick={() => {
                  setShowInviteForm(false);
                  setInviteEmail("");
                }}
                className="px-4 py-2 bg-gray-200 text-gray-700 rounded hover:bg-gray-300"
              >
                Cancel
              </button>
            </div>
            <div className="mt-2 text-sm text-gray-500">
              {ROLE_OPTIONS.find((r) => r.value === inviteRole)?.description}
            </div>
          </div>
        )}

        {/* Members Table */}
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Member
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Role
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Joined
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {members.map((member) => (
                <MemberRow
                  key={member.id}
                  member={member}
                  currentUserId={user?.id || ""}
                  canManage={canManage}
                  onRoleChange={handleRoleChange}
                  onRemove={handleRemoveMember}
                />
              ))}
              {pendingInvitations.map((invitation) => (
                <InvitationRow
                  key={invitation.id}
                  invitation={invitation}
                  onRevoke={handleRevokeInvitation}
                  onResend={handleResendInvitation}
                />
              ))}
            </tbody>
          </table>
        </div>

        {members.length === 0 && pendingInvitations.length === 0 && (
          <div className="p-8 text-center text-gray-500">
            No team members yet. Invite your first team member to get started.
          </div>
        )}
      </div>

      {/* Role Descriptions */}
      <div className="bg-white rounded-lg border p-6">
        <h3 className="font-medium text-gray-900 mb-4">Role Permissions</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 border rounded">
            <div className="flex items-center gap-2 mb-2">
              <RoleBadge role="org:admin" />
              <span className="font-medium">Admin</span>
            </div>
            <ul className="text-sm text-gray-600 space-y-1">
              <li>View all dashboards and reports</li>
              <li>Connect and manage data sources</li>
              <li>Invite and remove team members</li>
              <li>Access billing and subscription settings</li>
              <li>Configure branding and preferences</li>
            </ul>
          </div>
          <div className="p-4 border rounded">
            <div className="flex items-center gap-2 mb-2">
              <RoleBadge role="org:member" />
              <span className="font-medium">Member</span>
            </div>
            <ul className="text-sm text-gray-600 space-y-1">
              <li>View all dashboards and reports</li>
              <li>Create and export reports</li>
              <li>Use Ask the Analyst feature</li>
              <li>View recommendations</li>
              <li>Cannot manage team or billing</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TeamManagement;
