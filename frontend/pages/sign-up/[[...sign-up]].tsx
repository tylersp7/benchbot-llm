/**
 * Sign Up Page (Spec #5: Auth)
 *
 * REASONING:
 * Clerk-managed registration with email verification.
 * Supports OAuth and magic link sign-up.
 *
 * DESIGN DECISIONS:
 * - Consistent styling with sign-in page
 * - Redirects to org creation after sign-up
 */

import { SignUp } from "@clerk/nextjs";

export default function SignUpPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-gray-50 to-gray-100">
      <div className="mb-8 text-center">
        <h1 className="text-4xl font-bold text-gray-900">FunnelLIFT AI</h1>
        <p className="mt-2 text-gray-600">
          Get started with intelligent marketing insights
        </p>
      </div>

      <SignUp
        appearance={{
          elements: {
            rootBox: "mx-auto",
            card: "shadow-xl",
          },
        }}
        routing="path"
        path="/sign-up"
        signInUrl="/sign-in"
        fallbackRedirectUrl="/"
      />

      <div className="mt-8 text-center text-sm text-gray-500">
        <p>
          By signing up, you agree to our Terms of Service and Privacy Policy
        </p>
      </div>
    </div>
  );
}
