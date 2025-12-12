import Head from "next/head";
import { useUser, SignInButton } from "@clerk/nextjs";
import { OnboardingForm } from "@/components/OnboardingForm";

export default function OnboardingPage() {
  const { isSignedIn, isLoaded } = useUser();

  // Show loading state while Clerk loads
  if (!isLoaded) {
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
          <title>Sign In Required | FunnelLift</title>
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

  return (
    <>
      <Head>
        <title>Onboarding | FunnelLift</title>
      </Head>
      <main className="mx-auto max-w-5xl px-4 py-10">
        <header className="mb-8">
          <h1 className="text-2xl font-bold text-gray-900">Onboarding</h1>
          <p className="text-sm text-gray-700">
            Capture your business context, connect data sources, and
            auto-generate a dashboard configuration.
          </p>
        </header>
        <OnboardingForm />
      </main>
    </>
  );
}
