/**
 * Sign In Page (Spec #5: Auth)
 *
 * REASONING:
 * Clerk-managed sign-in with email, OAuth (Google/Microsoft), and magic links.
 * Uses Clerk's pre-built UI for consistency and security.
 *
 * DESIGN DECISIONS:
 * - Catch-all route for Clerk's multi-step flow
 * - Centered layout with BenchBot branding
 * - Redirects to org dashboard after sign-in
 */

import { SignIn } from "@clerk/nextjs";

export default function SignInPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-gray-50 to-gray-100">
      <div className="mb-8 text-center">
        <h1 className="text-4xl font-bold text-gray-900">FunnelLift AI</h1>
        <p className="mt-2 text-gray-600">
          Marketing Intelligence & Forecasting Platform
        </p>
      </div>

      <SignIn
        appearance={{
          elements: {
            rootBox: "mx-auto",
            card: "shadow-xl",
          },
        }}
        routing="path"
        path="/sign-in"
        signUpUrl="/sign-up"
        fallbackRedirectUrl="/"
      />

      <div className="mt-8 text-center text-sm text-gray-500">
        <p>Secure authentication powered by Clerk</p>
      </div>
    </div>
  );
}
