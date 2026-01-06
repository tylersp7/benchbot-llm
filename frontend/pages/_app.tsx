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
import dynamic from "next/dynamic";
import { BrandThemeProvider } from "@/components/BrandThemeProvider";
import { SafeClerkProvider } from "@/components/SafeClerkProvider";
import "@/styles/globals.css";

const TrackJSInitializer = dynamic(
  () => import("@/components/TrackJSInitializer"),
  { ssr: false }
);

const Analytics = dynamic(
  () => import("@vercel/analytics/react").then(mod => mod.Analytics),
  { ssr: false }
);

export default function MyApp({ Component, pageProps }: AppProps) {
  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const supportsScrollRestoration = "scrollRestoration" in window.history;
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
