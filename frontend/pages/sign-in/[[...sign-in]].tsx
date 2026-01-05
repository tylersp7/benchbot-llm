/**
 * Sign In Page (Spec #5: Auth)
 *
 * REASONING:
 * Clerk-managed sign-in with email, OAuth (Google/Microsoft), and magic links.
 * Uses Clerk's pre-built UI for consistency and security.
 *
 * DESIGN DECISIONS:
 * - Catch-all route for Clerk's multi-step flow
 * - Centered layout with FunnelLIFT AI branding
 * - Redirects to redirect_url param after sign-in, or falls back to /
 */

import { SignIn } from "@clerk/nextjs";
import { useRouter } from "next/router";

export default function SignInPage() {
  const router = useRouter();
  const redirectUrl =
    typeof router.query.redirect_url === "string"
      ? router.query.redirect_url
      : "/";

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-gray-50 to-gray-100">
      <div className="mb-8 text-center">
        <h1 className="text-4xl font-bold text-gray-900">FunnelLIFT AI</h1>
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
        forceRedirectUrl={redirectUrl}
        fallbackRedirectUrl="/"
      />

      <div className="mt-8 text-center text-sm text-gray-500">
        <p>Secure authentication powered by Clerk</p>
      </div>
    </div>
  );
}
