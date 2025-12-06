import Head from "next/head";
import { OnboardingForm } from "@/components/OnboardingForm";

export default function OnboardingPage() {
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
