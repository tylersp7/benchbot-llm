/**
 * Organization Switcher Component (Spec #5: Auth)
 *
 * REASONING:
 * Provides UI for users to switch between organizations they belong to.
 * Uses Clerk's pre-built OrganizationSwitcher for consistency and security.
 *
 * DESIGN DECISIONS:
 * - Clerk's OrganizationSwitcher component for org management
 * - Dropdown appearance with customizable styling
 * - Includes create organization option
 * - Stays on current page after org switch/creation
 *
 * SECURITY:
 * - All org validation happens server-side via middleware
 * - Clerk manages org membership and permissions
 * - Session cookies updated automatically on org switch
 */

import React from "react";
import { OrganizationSwitcher } from "@clerk/nextjs";

interface OrgSwitcherProps {
  /**
   * Additional CSS classes to apply to the root element
   */
  className?: string;

  /**
   * Whether to show the organization creation option
   * @default true
   */
  hidePersonal?: boolean;

  /**
   * URL to redirect to after switching organizations
   * @default "/"
   */
  afterSwitchOrganizationUrl?: string;
}

export default function OrgSwitcher({
  className = "",
  hidePersonal = false,
  afterSwitchOrganizationUrl = "/",
}: OrgSwitcherProps) {
  return (
    <div className={`org-switcher ${className}`}>
      <OrganizationSwitcher
        hidePersonal={hidePersonal}
        afterCreateOrganizationUrl="/"
        afterSelectOrganizationUrl={afterSwitchOrganizationUrl}
        appearance={{
          elements: {
            rootBox: "flex items-center",
            organizationSwitcherTrigger:
              "px-4 py-2 bg-white border border-gray-300 rounded-md shadow-sm hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500",
            organizationSwitcherTriggerIcon: "text-gray-400",
            organizationPreview: "flex items-center gap-2",
            organizationPreviewAvatarBox: "h-8 w-8",
            organizationPreviewTextContainer: "flex flex-col items-start",
            organizationPreviewMainIdentifier:
              "text-sm font-medium text-gray-900",
            organizationPreviewSecondaryIdentifier: "text-xs text-gray-500",
            organizationSwitcherPopoverCard:
              "mt-2 shadow-lg border border-gray-200 rounded-md",
            organizationSwitcherPopoverActions:
              "border-t border-gray-200 pt-2",
          },
        }}
      />
    </div>
  );
}
