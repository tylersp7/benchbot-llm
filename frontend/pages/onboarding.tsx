import { useState, useEffect, useCallback } from "react";
import Head from "next/head";
import { useRouter } from "next/router";
import dynamic from "next/dynamic";
import {
  useUser,
  useOrganization,
  useOrganizationList,
  SignInButton,
} from "@clerk/nextjs";
import type { OnboardingResponse } from "@/components/simplified/EssentialsOnboarding";
import OrgRequiredModal from "@/components/OrgRequiredModal";

type OnboardingMode = "essentials" | "pro" | null;

const OnboardingForm = dynamic(
  () => import("@/components/OnboardingForm").then(mod => mod.OnboardingForm),
  {
    loading: () => <div className="h-64 animate-pulse rounded bg-gray-100" />,
  }
);
const EssentialsOnboarding = dynamic(
  () =>
    import("@/components/simplified/EssentialsOnboarding").then(
      mod => mod.EssentialsOnboarding
    ),
  {
    loading: () => <div className="h-64 animate-pulse rounded bg-gray-100" />,
  }
);

export default function OnboardingPage() {
  const router = useRouter();
  const stepParam = router.query.step;
  const modeParam = router.query.mode as string | undefined;
  const initialStep =
    typeof stepParam === "string" ? parseInt(stepParam, 10) : 1;
  const { isSignedIn, isLoaded: userLoaded } = useUser();
  const { organization, isLoaded: orgLoaded } = useOrganization();
  const {
    userInvitations,
    userMemberships,
    setActive,
    isLoaded: invitationsLoaded,
  } = useOrganizationList({
    userInvitations: { status: "pending" },
    userMemberships: { infinite: true },
  });

  const [showOrgModal, setShowOrgModal] = useState(false);
  const [onboardingMode, setOnboardingMode] = useState<OnboardingMode>(null);
  const [modeLoading, setModeLoading] = useState(true);

  // Determine onboarding mode from query param or org settings
  useEffect(() => {
    if (!orgLoaded) return;

    // Check query param first (allows direct linking)
    if (modeParam === "essentials" || modeParam === "pro") {
      setOnboardingMode(modeParam);
      setModeLoading(false);
      return;
    }

    // If org exists, check their plan tier
    if (organization) {
      const checkOrgMode = async () => {
        try {
          const res = await fetch("/api/org/profile");
          if (res.ok) {
            const data = await res.json();
            // Use planTier or default to essentials for new users
            setOnboardingMode(data.planTier === "pro" ? "pro" : "essentials");
          } else {
            // New org - default to essentials (simpler experience)
            setOnboardingMode("essentials");
          }
        } catch {
          setOnboardingMode("essentials");
        } finally {
          setModeLoading(false);
        }
      };
      checkOrgMode();
    } else {
      // No org yet - default to essentials
      setOnboardingMode("essentials");
      setModeLoading(false);
    }
  }, [orgLoaded, organization, modeParam]);

  // Handle essentials onboarding completion
  const handleEssentialsComplete = useCallback(
    (_response: OnboardingResponse) => {
      // Navigate to dashboard after completion
      router.push("/dashboard");
    },
    [router]
  );

  // Ensure organization is set as active in the session
  // This fixes the case where org shows in UI but getAuth() doesn't see it server-side
  useEffect(() => {
    if (!userLoaded || !orgLoaded || !invitationsLoaded || !setActive) return;
    if (!isSignedIn) return;

    // If user has memberships but no active org, set the first one as active
    if (
      !organization &&
      userMemberships &&
      userMemberships.count &&
      userMemberships.count > 0
    ) {
      const firstMembership = userMemberships.data?.[0];
      if (firstMembership?.organization?.id) {
        setActive({ organization: firstMembership.organization.id });
      }
    }
  }, [
    userLoaded,
    orgLoaded,
    invitationsLoaded,
    isSignedIn,
    organization,
    userMemberships,
    setActive,
  ]);

  // Check if user needs to create/select an organization
  useEffect(() => {
    if (!userLoaded || !orgLoaded || !invitationsLoaded) return;

    // If signed in but no org selected and no memberships, show the modal
    const hasMemberships =
      userMemberships && userMemberships.count && userMemberships.count > 0;
    if (isSignedIn && !organization && !hasMemberships) {
      setShowOrgModal(true);
    } else {
      setShowOrgModal(false);
    }
  }, [
    userLoaded,
    orgLoaded,
    invitationsLoaded,
    isSignedIn,
    organization,
    userMemberships,
  ]);

  // Show loading state while Clerk loads or mode is being determined
  if (!userLoaded || !orgLoaded || modeLoading) {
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
            <h1 className="mb-4 text-3xl font-bold text-gray-900">
              Sign In Required
            </h1>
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
  const hasPendingInvitations =
    userInvitations && (userInvitations.count ?? 0) > 0;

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
        <div className="border-b border-blue-200 bg-blue-50 px-4 py-3">
          <div className="mx-auto flex max-w-5xl items-center justify-between">
            <div>
              <p className="text-sm text-blue-800">
                <strong>You have pending invitations!</strong> Accept an
                invitation to join an existing organization.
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
        {onboardingMode === "essentials" ? (
          <>
            <header className="mb-8 text-center">
              <h1 className="text-2xl font-bold text-gray-900">
                Let's Get Started
              </h1>
              <p className="mt-2 text-sm text-gray-600">
                We'll set up your personalized dashboard in about 60 seconds.
              </p>
              {organization && (
                <p className="mt-2 text-xs text-gray-500">
                  Organization:{" "}
                  <span className="font-medium">{organization.name}</span>
                </p>
              )}
            </header>
            <div className="flex justify-center">
              <EssentialsOnboarding
                onComplete={handleEssentialsComplete}
                showWelcome={false}
              />
            </div>
            {/* Mode switcher for users who want more control */}
            <div className="mt-8 text-center">
              <button
                onClick={() => setOnboardingMode("pro")}
                className="text-sm text-gray-500 underline hover:text-indigo-600"
              >
                Need more control? Switch to Advanced Setup
              </button>
            </div>
          </>
        ) : (
          <>
            <header className="mb-8">
              <h1 className="text-2xl font-bold text-gray-900">Onboarding</h1>
              <p className="text-sm text-gray-700">
                Capture your business context, connect data sources, and
                auto-generate a dashboard configuration.
              </p>
              {organization && (
                <p className="mt-2 text-xs text-gray-500">
                  Organization:{" "}
                  <span className="font-medium">{organization.name}</span>
                </p>
              )}
            </header>
            <OnboardingForm initialStep={initialStep || 1} />
            {/* Mode switcher for users who want simplicity */}
            <div className="mt-8 text-center">
              <button
                onClick={() => setOnboardingMode("essentials")}
                className="text-sm text-gray-500 underline hover:text-indigo-600"
              >
                Want a simpler experience? Try Quick Setup
              </button>
            </div>
          </>
        )}
      </main>
    </>
  );
}
