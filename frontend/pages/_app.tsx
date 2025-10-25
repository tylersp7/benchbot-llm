/**
 * BenchBot App Root (Spec #5: Auth Integration)
 *
 * REASONING:
 * Wraps entire app with ClerkProvider for authentication.
 * Maintains existing scroll behavior while adding auth layer.
 *
 * DESIGN DECISIONS:
 * - ClerkProvider at root level for global auth context
 * - Preserves existing scroll restoration behavior
 * - No layout shifts during auth state changes
 */

import { useEffect } from "react";
import Router from "next/router";
import type { AppProps } from "next/app";
import { ClerkProvider } from "@clerk/nextjs";
// useUser temporarily removed (only used by TrackJS component)
import { Analytics } from "@vercel/analytics/react";
// TrackJS temporarily disabled to fix server-only import issues
// import { ensureTrackJS, syncTrackJSUser } from "@/lib/trackjs";
import "@/styles/globals.css";


// TrackJS temporarily disabled to fix server-only import issues
/*
const TrackJSInitializer = () => {
  const { user } = useUser();

  useEffect(() => {
    ensureTrackJS();
  }, []);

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
*/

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
    <ClerkProvider {...pageProps}>
      {/* TrackJS temporarily disabled to fix server-only import issues */}
      {/* <TrackJSInitializer /> */}
      <Component {...pageProps} />
      <Analytics />
    </ClerkProvider>
  );
}
