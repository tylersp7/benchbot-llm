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
    router.replace('/');
  }, [router]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-white to-purple-50 flex items-center justify-center">
      <div className="max-w-md mx-auto text-center p-6">
        <div className="mb-6">
          <div className="h-16 w-16 mx-auto rounded-lg bg-gradient-to-br from-indigo-600 to-purple-600 flex items-center justify-center">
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
        
        <h1 className="text-2xl font-bold text-gray-900 mb-4">
          Redirecting to BenchBot
        </h1>
        
        <p className="text-gray-600 mb-6">
          The upload functionality has been integrated into our new unified homepage. 
          You're being redirected automatically.
        </p>
        
        <p className="text-sm text-gray-500 mb-6">
          If you're not redirected automatically,{" "}
          <Link
            href="/"
            className="text-indigo-600 hover:text-indigo-500 font-medium"
          >
            click here to continue
          </Link>
        </p>

        <div className="flex justify-center">
          <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-indigo-600"></div>
        </div>
      </div>
    </div>
  );
}
