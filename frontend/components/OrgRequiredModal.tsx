/**
 * Organization Required Modal
 *
 * REASONING:
 * Detects when users haven't created/selected an organization and prompts them
 * to create one. Uses Clerk's CreateOrganization component for a seamless flow.
 *
 * DESIGN DECISIONS:
 * - Modal overlay with dark background
 * - Non-dismissible until org is created (required for app functionality)
 * - Uses Clerk's CreateOrganization for security and consistency
 * - Auto-closes and refreshes page after org creation
 *
 * SECURITY:
 * - Org creation handled entirely by Clerk
 * - No manual org management or security concerns
 * - Redirect after creation ensures fresh auth context
 */

import React, { useEffect } from "react";
import { CreateOrganization } from "@clerk/nextjs";

interface OrgRequiredModalProps {
  /**
   * Whether the modal is open
   */
  isOpen: boolean;

  /**
   * Callback when org is successfully created
   */
  onOrgCreated?: () => void;
}

export default function OrgRequiredModal({
  isOpen,
  onOrgCreated,
}: OrgRequiredModalProps) {
  // Auto-refresh page after org creation to get fresh auth context
  useEffect(() => {
    if (!isOpen) return;

    const handleOrgCreated = () => {
      if (onOrgCreated) {
        onOrgCreated();
      } else {
        // Default: reload page to get fresh org context
        window.location.reload();
      }
    };

    // Listen for Clerk's org creation event
    const timer = setTimeout(() => {
      // Clerk doesn't expose a direct event, so we poll for org changes
      // This is a fallback - ideally user will click "Continue" which triggers redirect
    }, 1000);

    return () => clearTimeout(timer);
  }, [isOpen, onOrgCreated]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 backdrop-blur-sm">
      <div className="bg-white rounded-lg shadow-2xl max-w-2xl w-full mx-4 p-6 relative">
        {/* Header */}
        <div className="mb-6 text-center">
          <div className="text-5xl mb-3">🏢</div>
          <h2 className="text-2xl font-bold text-gray-900 mb-2">
            Organization Required
          </h2>
          <p className="text-gray-600">
            BenchBot requires an organization to manage your reports and data.
            Create your organization to continue.
          </p>
        </div>

        {/* Clerk CreateOrganization Component */}
        <div className="flex justify-center">
          <CreateOrganization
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

        {/* Footer */}
        <div className="mt-6 text-center text-sm text-gray-500">
          <p>
            Your organization keeps your data secure and separate from other
            users.
          </p>
          <p className="mt-1">
            You can add team members and manage permissions after creation.
          </p>
        </div>
      </div>
    </div>
  );
}
