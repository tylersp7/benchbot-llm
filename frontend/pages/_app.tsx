/**
 * FunnelLIFT AI App Root (Spec #5: Auth Integration)
 *
 * REASONING:
 * Wraps entire app with ClerkProvider for authentication.
 * Maintains existing scroll behavior while adding auth layer.
 *
 * DESIGN DECISIONS:
 * - SafeClerkProvider for CI-compatible auth (handles placeholder keys)
 * - Preserves existing scroll restoration behavior
 * - No layout shifts during auth state changes
 */

import { useEffect } from "react";
import Router from "next/router";
import type { AppProps } from "next/app";
import { useUser } from "@clerk/nextjs";
import { Analytics } from "@vercel/analytics/react";
import { ensureTrackJS, syncTrackJSUser } from "@/lib/trackjs";
import { BrandThemeProvider } from "@/components/BrandThemeProvider";
import { SafeClerkProvider, useClerkAvailable } from "@/components/SafeClerkProvider";
import "@/styles/globals.css";

/**
 * TrackJS user sync component - only runs when Clerk is available
 */
const TrackJSWithClerk = () => {
  const { user } = useUser();

  useEffect(() => {
    syncTrackJSUser({
      id: user?.id ?? null,
      email: user?.primaryEmailAddress?.emailAddress ?? null,
    });

    return () => {
      syncTrackJSUser(undefined);
    };
  }, [user?.id, user?.primaryEmailAddress?.emailAddress]);

  return null;
};

/**
 * TrackJS initializer that's safe for CI builds without Clerk
 */
const TrackJSInitializer = () => {
  const clerkAvailable = useClerkAvailable();

  useEffect(() => {
    ensureTrackJS();
  }, []);

  // Only sync user when Clerk is available
  if (clerkAvailable) {
    return <TrackJSWithClerk />;
  }

  return null;
};

export default function MyApp({ Component, pageProps }: AppProps) {
  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const supportsScrollRestoration =
      "scrollRestoration" in window.history;
    const previousRestoration = supportsScrollRestoration
      ? window.history.scrollRestoration
      : undefined;

    if (supportsScrollRestoration) {
      window.history.scrollRestoration = "manual";
    }

    const scrollToTop = () => {
      if (typeof window === "undefined") return;

      const { location } = window;
      if (location.hash) {
        window.history.replaceState(
          null,
          "",
          `${location.pathname}${location.search}`
        );
      }

      requestAnimationFrame(() =>
        window.scrollTo({ top: 0, left: 0, behavior: "auto" })
      );
    };

    Router.events.on("routeChangeComplete", scrollToTop);
    scrollToTop();

    return () => {
      Router.events.off("routeChangeComplete", scrollToTop);
      if (supportsScrollRestoration && previousRestoration) {
        window.history.scrollRestoration = previousRestoration;
      } else if (supportsScrollRestoration) {
        window.history.scrollRestoration = "auto";
      }
    };
  }, []);

  return (
    <SafeClerkProvider {...pageProps}>
      <BrandThemeProvider>
        <TrackJSInitializer />
        <Component {...pageProps} />
        <Analytics />
      </BrandThemeProvider>
    </SafeClerkProvider>
  );
}
