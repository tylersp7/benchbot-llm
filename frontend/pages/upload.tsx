import React, { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/router";

/**
 * Upload Page Redirect
 *
 * REASONING:
 * The upload functionality has been merged into the unified homepage.
 * This page now redirects to the main page to maintain backward compatibility
 * for any existing bookmarks or direct links.
 *
 * DESIGN DECISIONS:
 * - Client-side redirect using Next.js router
 * - Fallback UI for users with JavaScript disabled
 * - Clear messaging about the new location
 */

export default function UploadPageRedirect() {
  const router = useRouter();

  useEffect(() => {
    // Redirect to the unified homepage
    router.replace("/");
  }, [router]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-indigo-50 via-white to-purple-50">
      <div className="mx-auto max-w-md p-6 text-center">
        <div className="mb-6">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-600 to-purple-600">
            <svg
              className="h-8 w-8 text-white"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M13 9l3 3m0 0l-3 3m3-3H8m13 0a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
          </div>
        </div>

        <h1 className="mb-4 text-2xl font-bold text-gray-900">
          Redirecting to FunnelLIFT AI
        </h1>

        <p className="mb-6 text-gray-600">
          The upload functionality has been integrated into our new unified
          homepage. You're being redirected automatically.
        </p>

        <p className="mb-6 text-sm text-gray-500">
          If you're not redirected automatically,{" "}
          <Link
            href="/"
            className="font-medium text-indigo-600 hover:text-indigo-500"
          >
            click here to continue
          </Link>
        </p>

        <div className="flex justify-center">
          <div className="h-6 w-6 animate-spin rounded-full border-b-2 border-indigo-600"></div>
        </div>
      </div>
    </div>
  );
}
