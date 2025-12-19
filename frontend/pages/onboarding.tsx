import { useState, useEffect } from "react";
import Head from "next/head";
import { useRouter } from "next/router";
import { useUser, useOrganization, useOrganizationList, SignInButton } from "@clerk/nextjs";
import { OnboardingForm } from "@/components/OnboardingForm";
import OrgRequiredModal from "@/components/OrgRequiredModal";

export default function OnboardingPage() {
  const router = useRouter();
  const stepParam = router.query.step;
  const initialStep = typeof stepParam === "string" ? parseInt(stepParam, 10) : 1;
  const { isSignedIn, isLoaded: userLoaded } = useUser();
  const { organization, isLoaded: orgLoaded } = useOrganization();
  const { userInvitations, userMemberships, setActive, isLoaded: invitationsLoaded } = useOrganizationList({
    userInvitations: { status: "pending" },
    userMemberships: { infinite: true },
  });

  const [showOrgModal, setShowOrgModal] = useState(false);

  // Ensure organization is set as active in the session
  // This fixes the case where org shows in UI but getAuth() doesn't see it server-side
  useEffect(() => {
    if (!userLoaded || !orgLoaded || !invitationsLoaded || !setActive) return;
    if (!isSignedIn) return;

    // If user has memberships but no active org, set the first one as active
    if (!organization && userMemberships && userMemberships.count && userMemberships.count > 0) {
      const firstMembership = userMemberships.data?.[0];
      if (firstMembership?.organization?.id) {
        setActive({ organization: firstMembership.organization.id });
      }
    }
  }, [userLoaded, orgLoaded, invitationsLoaded, isSignedIn, organization, userMemberships, setActive]);

  // Check if user needs to create/select an organization
  useEffect(() => {
    if (!userLoaded || !orgLoaded || !invitationsLoaded) return;

    // If signed in but no org selected and no memberships, show the modal
    const hasMemberships = userMemberships && userMemberships.count && userMemberships.count > 0;
    if (isSignedIn && !organization && !hasMemberships) {
      setShowOrgModal(true);
    } else {
      setShowOrgModal(false);
    }
  }, [userLoaded, orgLoaded, invitationsLoaded, isSignedIn, organization, userMemberships]);

  // Show loading state while Clerk loads
  if (!userLoaded || !orgLoaded) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent"></div>
      </div>
    );
  }

  // Show sign-in prompt if not authenticated
  if (!isSignedIn) {
    return (
      <>
        <Head>
          <title>Sign In Required | FunnelLIFT</title>
        </Head>
        <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-gray-50 to-gray-100 px-4">
          <div className="text-center">
            <h1 className="mb-4 text-3xl font-bold text-gray-900">Sign In Required</h1>
            <p className="mb-6 text-gray-600">
              Please sign in to access the onboarding flow.
            </p>
            <SignInButton mode="modal">
              <button className="rounded-lg bg-indigo-600 px-6 py-3 font-semibold text-white hover:bg-indigo-700">
                Sign In to Continue
              </button>
            </SignInButton>
          </div>
        </div>
      </>
    );
  }

  // Show pending invitations if user has them
  const hasPendingInvitations = userInvitations && userInvitations.count > 0;

  return (
    <>
      <Head>
        <title>Onboarding | FunnelLIFT</title>
      </Head>

      {/* Organization Required Modal */}
      <OrgRequiredModal
        isOpen={showOrgModal}
        onOrgCreated={() => setShowOrgModal(false)}
      />

      {/* Show pending invitations banner */}
      {hasPendingInvitations && !organization && (
        <div className="bg-blue-50 border-b border-blue-200 px-4 py-3">
          <div className="mx-auto max-w-5xl flex items-center justify-between">
            <div>
              <p className="text-sm text-blue-800">
                <strong>You have pending invitations!</strong> Accept an invitation to join an existing organization.
              </p>
            </div>
            <a
              href="/user"
              className="text-sm font-medium text-blue-600 hover:text-blue-800"
            >
              View Invitations →
            </a>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-5xl px-4 py-10">
        <header className="mb-8">
          <h1 className="text-2xl font-bold text-gray-900">Onboarding</h1>
          <p className="text-sm text-gray-700">
            Capture your business context, connect data sources, and
            auto-generate a dashboard configuration.
          </p>
          {organization && (
            <p className="mt-2 text-xs text-gray-500">
              Organization: <span className="font-medium">{organization.name}</span>
            </p>
          )}
        </header>
        <OnboardingForm initialStep={initialStep || 1} />
      </main>
    </>
  );
}
