/**
 * Organization Required Modal
 *
 * REASONING:
 * Detects when users haven't created/selected an organization and prompts them
 * to create one or accept a pending invitation. Uses Clerk's CreateOrganization
 * component for a seamless flow.
 *
 * DESIGN DECISIONS:
 * - Modal overlay with dark background
 * - Non-dismissible until org is created/selected (required for app functionality)
 * - Shows pending invitations if user has any
 * - Uses Clerk's CreateOrganization for security and consistency
 * - Auto-closes when org is detected (no page reload needed)
 *
 * SECURITY:
 * - Org creation handled entirely by Clerk
 * - No manual org management or security concerns
 * - Uses Clerk's useOrganization hook to detect org
 */

import React, { useEffect, useState } from "react";
import {
  CreateOrganization,
  useOrganization,
  useOrganizationList,
} from "@clerk/nextjs";

interface OrgRequiredModalProps {
  /**
   * Whether the modal is open
   */
  isOpen: boolean;

  /**
   * Callback when org is successfully created or selected
   */
  onOrgCreated?: () => void;
}

export default function OrgRequiredModal({
  isOpen,
  onOrgCreated,
}: OrgRequiredModalProps) {
  const { organization } = useOrganization();
  const { userInvitations, setActive, isLoaded } = useOrganizationList({
    userInvitations: { status: "pending" },
  });
  const [acceptingInvite, setAcceptingInvite] = useState<string | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);

  // Auto-close modal when organization becomes available
  useEffect(() => {
    if (!isOpen) return;

    // If an organization exists, close the modal
    if (organization) {
      if (onOrgCreated) {
        onOrgCreated();
      }
    }
  }, [isOpen, organization, onOrgCreated]);

  // Determine if user has pending invitations
  const hasPendingInvitations =
    isLoaded && userInvitations && userInvitations.count > 0;

  // Accept an invitation and set it as active
  const handleAcceptInvitation = async (invitationId: string) => {
    if (!setActive) return;
    setAcceptingInvite(invitationId);
    try {
      const invitation = userInvitations?.data?.find(
        inv => inv.id === invitationId
      );
      if (invitation) {
        await invitation.accept();
        // Set the accepted organization as active so getAuth() sees it server-side
        const orgId = invitation.publicOrganizationData?.id;
        if (orgId) {
          await setActive({ organization: orgId });
        }
      }
    } catch (error) {
      console.error("Failed to accept invitation:", error);
    } finally {
      setAcceptingInvite(null);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 backdrop-blur-sm">
      <div className="relative mx-4 max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-lg bg-white p-6 shadow-2xl">
        {/* Header */}
        <div className="mb-6 text-center">
          <div className="mb-3 text-5xl">🏢</div>
          <h2 className="mb-2 text-2xl font-bold text-gray-900">
            {hasPendingInvitations
              ? "Join or Create an Organization"
              : "Create Your Organization"}
          </h2>
          <p className="text-gray-600">
            {hasPendingInvitations
              ? "You have pending invitations! Accept one to join an existing team, or create your own organization."
              : "FunnelLIFT AI requires an organization to manage your reports and data."}
          </p>
        </div>

        {/* Pending Invitations */}
        {hasPendingInvitations && !showCreateForm && (
          <div className="mb-6">
            <h3 className="mb-3 text-sm font-semibold text-gray-700">
              Pending Invitations
            </h3>
            <div className="space-y-2">
              {userInvitations?.data?.map(invitation => (
                <div
                  key={invitation.id}
                  className="flex items-center justify-between rounded-lg border border-gray-200 p-4 hover:bg-gray-50"
                >
                  <div>
                    <p className="font-medium text-gray-900">
                      {invitation.publicOrganizationData?.name ||
                        "Organization"}
                    </p>
                    <p className="text-sm text-gray-500">
                      Invited by{" "}
                      {invitation.publicOrganizationData?.slug || "team admin"}
                    </p>
                  </div>
                  <button
                    onClick={() => handleAcceptInvitation(invitation.id)}
                    disabled={acceptingInvite === invitation.id}
                    className="rounded-lg bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50"
                  >
                    {acceptingInvite === invitation.id
                      ? "Accepting..."
                      : "Accept"}
                  </button>
                </div>
              ))}
            </div>

            <div className="mt-4 text-center">
              <button
                onClick={() => setShowCreateForm(true)}
                className="text-sm text-blue-600 hover:text-blue-800"
              >
                Or create a new organization →
              </button>
            </div>
          </div>
        )}

        {/* Create Organization Form */}
        {(!hasPendingInvitations || showCreateForm) && (
          <>
            {hasPendingInvitations && (
              <button
                onClick={() => setShowCreateForm(false)}
                className="mb-4 text-sm text-gray-600 hover:text-gray-800"
              >
                ← Back to invitations
              </button>
            )}

            {/* Clerk CreateOrganization Component */}
            <div className="flex justify-center">
              <CreateOrganization
                skipInvitationScreen={true}
                afterCreateOrganizationUrl="/"
                appearance={{
                  elements: {
                    rootBox: "w-full",
                    card: "shadow-none border-0",
                    headerTitle: "hidden",
                    headerSubtitle: "hidden",
                  },
                }}
              />
            </div>
          </>
        )}

        {/* Footer */}
        <div className="mt-6 text-center text-sm text-gray-500">
          <p>
            Your organization keeps your data secure and separate from other
            users.
          </p>
          {!hasPendingInvitations && (
            <p className="mt-1">
              You can add team members and manage permissions after creation.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
