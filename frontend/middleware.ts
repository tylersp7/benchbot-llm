/**
 * Next.js Middleware - Route Protection (Spec #5: Auth)
 *
 * REASONING:
 * Homepage is public for marketing. Authentication required only for
 * uploading and generating reports (handled in API routes).
 *
 * DESIGN DECISIONS:
 * - Uses Clerk v5 middleware for session management
 * - Public routes: /, /sign-in, /sign-up, /health, /api-docs, /user-guide
 * - Protected routes: /org/* (future organization features)
 * - API routes handle their own auth validation internally
 *
 * SECURITY:
 * - Session validation at edge before any route handler
 * - HTTP-only cookies managed by Clerk
 * - No sensitive data in middleware logic
 * - API endpoints validate Clerk session server-side
 */

import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextRequest, NextResponse } from "next/server";

const isE2EBypassEnabled = process.env.NEXT_PUBLIC_E2E_BYPASS_AUTH === "true";

// Define public routes that don't require authentication
const isPublicRoute = createRouteMatcher([
  "/",
  "/sign-in(.*)",
  "/sign-up(.*)",
  "/pricing",
  "/contact",
  "/404",
  "/health",
  "/api/health",
  "/api/health/db",
  "/api-docs",
  "/api-docs-protected",
  "/api/verify-docs-password",
  "/user-guide",
  "/terms", // Public legal page
  "/privacy", // Public legal page
  "/onboarding", // Onboarding page handles its own auth
  "/batch", // Batch page handles its own auth
  "/mappings", // Column mappings page handles its own auth
  "/dashboard", // Dashboard page handles its own auth
  "/api/webhooks/clerk",
  // Cron routes (have their own auth via x-vercel-cron header + CRON_SECRET)
  "/api/cron(.*)",
  // Report generation (handles auth internally)
  "/api/generate-report",
  "/api/generate-report-db",
  "/api/generate-pdf-report",
  "/api/generate-report-csv",
  "/api/generate-report-xlsx",
  "/api/sample-report",
  "/api/sample-report.pdf",
  "/api/sample-report.xlsx",
  "/api/create-sample-pdf", // Public sample PDF download
  "/api/reports/history",
  "/api/jobs/recent",
  "/api/test-minimal",
  "/api/monitoring",
  // Onboarding and data sources (handle auth internally)
  "/api/onboarding(.*)",
  "/api/data-sources(.*)",
  "/api/dashboard(.*)",
  "/api/org/(.*)", // Org settings (handle auth internally)
  "/api/connect/(.*)", // OAuth connect flows (handle auth internally)
  // Sentry tunneling
  "/monitoring(.*)",
  // Static assets
  "/_next/static(.*)",
  "/_next/image(.*)",
  "/favicon.ico",
]);

const isProtectedRoute = createRouteMatcher([
  "/admin(.*)",
  "/org/(.*)",
  "/pro/(.*)",
  "/upload(.*)",
]);

const bypassAuthMiddleware = (_req: NextRequest) => NextResponse.next();

const authMiddleware = clerkMiddleware(async (auth, req) => {
  const { userId } = await auth();
  const pathname = req.nextUrl.pathname;

  // 1. If user is signed in and trying to access sign-in/sign-up, redirect to destination
  if (
    userId &&
    (pathname.startsWith("/sign-in") || pathname.startsWith("/sign-up"))
  ) {
    const redirectUrl = req.nextUrl.searchParams.get("redirect_url");
    if (redirectUrl && redirectUrl.startsWith("/")) {
      return NextResponse.redirect(new URL(redirectUrl, req.url));
    }
    return NextResponse.redirect(new URL("/", req.url));
  }

  // 2. Allow public routes without auth
  if (isPublicRoute(req)) {
    return NextResponse.next();
  }

  // 3. Enforce auth for API routes (unless public)
  if (pathname.startsWith("/api/")) {
    if (userId) {
      return NextResponse.next();
    }
    return NextResponse.json(
      { error: "Unauthorized", message: "Authentication required" },
      { status: 401 }
    );
  }

  // 4. Enforce auth for protected page routes
  if (isProtectedRoute(req) && !userId) {
    const signInUrl = new URL("/sign-in", req.url);
    signInUrl.searchParams.set("redirect_url", pathname);
    return NextResponse.redirect(signInUrl);
  }

  // 5. Allow all other routes (enables public marketing pages + 404s)
  return NextResponse.next();
});

export default isE2EBypassEnabled ? bypassAuthMiddleware : authMiddleware;

export const config = {
  // Match all routes except static files
  matcher: ["/((?!.+\\.[\\w]+$|_next).*)", "/", "/(api|trpc)(.*)"],
};
