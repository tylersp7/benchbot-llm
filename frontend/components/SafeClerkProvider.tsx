/**
 * SafeClerkProvider - Clerk Authentication Wrapper with Availability Check
 *
 * REASONING:
 * Wraps ClerkProvider while exposing whether Clerk has valid API keys.
 * This allows components to conditionally render features that depend on
 * Clerk hooks (useUser, useOrganization, etc.) without crashing.
 *
 * NOTE: The CI build step that caused issues with placeholder keys has been
 * removed from pre-deploy.yml. Vercel runs the actual build with real keys.
 *
 * DESIGN DECISIONS:
 * - Always renders ClerkProvider (required for Clerk hooks)
 * - Exposes useClerkAvailable() for components that need to check key validity
 * - Production always has valid keys from Vercel env vars
 */

import React, { createContext, useContext } from "react";
import { ClerkProvider } from "@clerk/nextjs";

// Context to expose whether Clerk has valid keys
const ClerkAvailabilityContext = createContext<boolean>(true);

/**
 * Hook to check if Clerk has valid API keys configured.
 * Use this to conditionally render features that depend on Clerk functionality.
 */
export function useClerkAvailable(): boolean {
  return useContext(ClerkAvailabilityContext);
}

interface SafeClerkProviderProps {
  children: React.ReactNode;
  [key: string]: unknown;
}

/**
 * Check if we have a properly configured Clerk key
 */
function hasValidClerkConfig(): boolean {
  const key = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  if (!key) return false;
  // Reject obvious placeholder/test values
  if (key.includes("placeholder") || key.includes("ci-build")) return false;
  // Valid keys match pattern: pk_test_xxx or pk_live_xxx
  return /^pk_(test|live)_[A-Za-z0-9]{20,}$/.test(key);
}

const clerkAvailable = hasValidClerkConfig();

export function SafeClerkProvider({ children, ...props }: SafeClerkProviderProps) {
  return (
    <ClerkAvailabilityContext.Provider value={clerkAvailable}>
      <ClerkProvider {...props}>
        {children}
      </ClerkProvider>
    </ClerkAvailabilityContext.Provider>
  );
}
